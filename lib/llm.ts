import { costOf } from "./lots"
import { msrpFor } from "./msrp"
import { followsMarket, valueOn } from "./pricing"
import { portfolioPath } from "./collection"
import type { Collection, Item, ItemKind } from "./types"

// A plain export of the collection for an LLM (Claude, Grok, …) to read and reason over, for
// questions like "what should I sell?". Every number is spelled out with its unit, and every
// derived figure says how it was worked out, so the model doesn't have to guess.

export const REPORT_SECTIONS = ["singles", "graded", "sealed"] as const
export type ReportSection = (typeof REPORT_SECTIONS)[number]

const SECTION_OF: Record<ItemKind, ReportSection> = { card: "singles", graded: "graded", sealed: "sealed" }
const KIND_NAME: Record<ItemKind, string> = { card: "raw single", graded: "graded slab", sealed: "sealed product" }

export type ReportRow = {
  id: string
  section: ReportSection
  kind: string
  name: string
  set: string
  number: string
  language: string
  // Condition for a raw card, grader and grade for a slab, product type for sealed.
  grade: string
  location: string
  quantity: number
  paidEach: number | null
  costTotal: number | null
  marketEach: number | null
  valueTotal: number
  gain: number | null
  gainPercent: number | null
  multiple: number | null
  shareOfCollectionPercent: number
  priceSource: "tcgplayer market (live)" | "entered by hand"
  priceUpdated: string | null
  tcgplayer: { low: number | null; mid: number | null; high: number | null; url: string } | null
  // Change in market price per copy, in percent, over each window. Null without the history.
  change7dPercent: number | null
  change30dPercent: number | null
  change90dPercent: number | null
  firstBought: string | null
  lastBought: string | null
  daysHeld: number | null
  msrp: { type: string; price: number; marketVsMsrp: number | null } | null
  notes: string
}

export type SectionTotals = {
  section: ReportSection | "all"
  holdings: number
  copies: number
  value: number
  cost: number
  gain: number
  returnPercent: number | null
}

export type Report = {
  generatedAt: string
  pricesRefreshedAt: string | null
  currency: "USD"
  totals: SectionTotals[]
  items: ReportRow[]
}

const round = (value: number) => Math.round(value * 100) / 100
const percent = (part: number, whole: number) => (whole ? round((part / whole) * 100) : null)

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)
}

function shiftDays(day: string, days: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10)
}

function changeOver(item: Item, days: number, today: string) {
  const history = item.priceHistory
  if (!followsMarket(item) || history.length < 2) return null
  const cutoff = shiftDays(today, days)
  // Only a window the history actually reaches back to.
  if (history[0].date > cutoff) return null
  const then = valueOn(history, cutoff)
  const now = history.at(-1)!.market
  return then ? round(((now - then) / then) * 100) : null
}

function gradeOf(item: Item) {
  if (item.kind === "graded") return [item.grader, item.grade].filter(Boolean).join(" ")
  if (item.kind === "sealed") return item.sealedType
  return item.condition
}

function rowOf(collection: Collection, item: Item, total: number, today: string): ReportRow {
  const priced = item.purchases.some((purchase) => purchase.price !== null)
  const marketEach = item.marketValue
  const valueTotal = round((marketEach ?? item.purchasePrice ?? 0) * item.quantity)
  const costTotal = priced ? costOf(item) : null
  const gain = costTotal === null ? null : round(valueTotal - costTotal)
  const dated = item.purchases.map((purchase) => purchase.date).filter(Boolean).sort()
  const msrp = item.kind === "sealed" ? msrpFor(item.name, item.sealedType, collection.settings) : null
  const live = followsMarket(item)
  return {
    id: item.id,
    section: SECTION_OF[item.kind],
    kind: KIND_NAME[item.kind],
    name: item.name,
    set: item.set,
    number: item.number,
    language: item.language || "English",
    grade: gradeOf(item),
    location: portfolioPath(collection, item.portfolioId),
    quantity: item.quantity,
    paidEach: item.purchasePrice,
    costTotal,
    marketEach,
    valueTotal,
    gain,
    gainPercent: gain === null || !costTotal ? null : percent(gain, costTotal),
    multiple: costTotal ? round(valueTotal / costTotal) : null,
    shareOfCollectionPercent: percent(valueTotal, total) ?? 0,
    priceSource: live ? "tcgplayer market (live)" : "entered by hand",
    priceUpdated: live ? (item.market?.updatedAt ?? item.priceHistory.at(-1)?.date ?? null) : null,
    tcgplayer: item.market ? { low: item.market.low, mid: item.market.mid, high: item.market.high, url: item.market.url } : null,
    change7dPercent: changeOver(item, 7, today),
    change30dPercent: changeOver(item, 30, today),
    change90dPercent: changeOver(item, 90, today),
    firstBought: dated[0] ?? null,
    lastBought: dated.at(-1) ?? null,
    daysHeld: dated[0] ? daysBetween(dated[0], today) : null,
    msrp: msrp ? { ...msrp, marketVsMsrp: marketEach !== null && msrp.price ? round(marketEach / msrp.price) : null } : null,
    notes: item.notes,
  }
}

function totalsOf(section: SectionTotals["section"], rows: ReportRow[]): SectionTotals {
  const value = round(rows.reduce((sum, row) => sum + row.valueTotal, 0))
  const cost = round(rows.reduce((sum, row) => sum + (row.costTotal ?? 0), 0))
  const pricedValue = rows.filter((row) => row.costTotal !== null).reduce((sum, row) => sum + row.valueTotal, 0)
  const gain = round(pricedValue - cost)
  return {
    section,
    holdings: rows.length,
    copies: rows.reduce((sum, row) => sum + row.quantity, 0),
    value,
    cost,
    gain,
    returnPercent: percent(gain, cost),
  }
}

export function buildReport(collection: Collection, today: string, generatedAt: string, only?: ReportSection): Report {
  const total = collection.items.reduce((sum, item) => sum + (item.marketValue ?? item.purchasePrice ?? 0) * item.quantity, 0)
  const all = collection.items
    .filter((item) => item.quantity > 0)
    .map((item) => rowOf(collection, item, total, today))
    .sort((a, b) => b.valueTotal - a.valueTotal)
  const items = only ? all.filter((row) => row.section === only) : all
  return {
    generatedAt,
    pricesRefreshedAt: collection.pricesRefreshedAt,
    currency: "USD",
    totals: [
      totalsOf("all", all),
      ...REPORT_SECTIONS.map((section) => totalsOf(section, all.filter((row) => row.section === section))),
    ],
    items,
  }
}

// --- Markdown -------------------------------------------------------------------------------------

const usd = (value: number | null) =>
  value === null ? "—" : `${value < 0 ? "-" : ""}$${Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const pct = (value: number | null) => (value === null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(1)}%`)
const times = (value: number | null) => (value === null ? "—" : `${value.toFixed(2)}×`)
// Pipes and line breaks would break a Markdown table.
const cell = (value: string) => value.replace(/\|/g, "/").replace(/\s+/g, " ").trim() || "—"

const SECTION_TITLE: Record<ReportSection, string> = {
  singles: "Raw singles",
  graded: "Graded slabs",
  sealed: "Sealed product",
}

function signals(report: Report) {
  const lines: string[] = []
  const rows = report.items
  for (const row of rows.filter((entry) => entry.shareOfCollectionPercent >= 5).slice(0, 10)) {
    lines.push(`- **Concentration:** ${row.name} (${row.id}) is ${row.shareOfCollectionPercent.toFixed(1)}% of the whole collection's value.`)
  }
  for (const row of rows.filter((entry) => entry.multiple !== null && entry.multiple >= 3).slice(0, 10)) {
    lines.push(`- **Large gain:** ${row.name} (${row.id}) is worth ${times(row.multiple)} what was paid (${pct(row.gainPercent)}, ${usd(row.gain)}).`)
  }
  for (const row of rows.filter((entry) => entry.change30dPercent !== null && entry.change30dPercent <= -10).slice(0, 10)) {
    lines.push(`- **Falling:** ${row.name} (${row.id}) is ${pct(row.change30dPercent)} over 30 days.`)
  }
  for (const row of rows.filter((entry) => entry.gain !== null && entry.gain < 0).slice(0, 10)) {
    lines.push(`- **Below cost:** ${row.name} (${row.id}) is worth ${usd(Math.abs(row.gain!))} less than was paid (${pct(row.gainPercent)}).`)
  }
  // The same product can sit in several places, or as several rows; count its copies together.
  const products = new Map<string, { name: string; grade: string; sealed: boolean; copies: number; value: number; ids: string[] }>()
  for (const row of rows) {
    const key = [row.kind, row.name, row.set, row.number, row.grade, row.language].join("|").toLowerCase()
    const product = products.get(key) ?? { name: row.name, grade: row.grade, sealed: row.section === "sealed", copies: 0, value: 0, ids: [] as string[] }
    product.copies += row.quantity
    product.value += row.valueTotal
    product.ids.push(row.id)
    products.set(key, product)
  }
  const stacked = [...products.values()].filter((product) => product.copies >= 3).sort((a, b) => b.value - a.value)
  for (const product of stacked.slice(0, 12)) {
    const where = product.ids.length > 1 ? ` across ${product.ids.length} holdings` : ""
    lines.push(`- **Several copies:** ${product.copies}× ${product.name}${product.grade && !product.sealed ? ` (${product.grade})` : ""}${where}, ${usd(round(product.value))} in all.`)
  }
  const byHand = rows.filter((entry) => entry.priceSource === "entered by hand")
  if (byHand.length > 0) {
    const named = byHand.slice(0, 5).map((row) => `${row.name} (${row.id})`).join(", ")
    lines.push(`- **Hand-entered prices:** ${byHand.length} holding${byHand.length === 1 ? " has" : "s have"} no live price, so their values may be out of date; the largest are ${named}.`)
  }
  return lines
}

export function reportMarkdown(report: Report, origin: string) {
  const out: string[] = []
  out.push("# Pokémon TCG collection: holdings report")
  out.push("")
  out.push(
    `Generated ${report.generatedAt}. Prices last refreshed ${report.pricesRefreshedAt ?? "never"}. All money is in US dollars. ` +
      `This is a factual export for analysis (for example: which items to sell). JSON with the same data: ${origin}/api/collection`,
  )
  out.push("")
  out.push("## How to read it")
  out.push("")
  out.push("- Each row is one holding: the same product in the same place. `qty` is how many copies.")
  out.push("- `market each` is the TCGplayer market price per copy where the price is live, or a value entered by hand otherwise (see `price`).")
  out.push("- `value` = market each × qty. `cost` = what was paid in total for the copies held. `gain` = value − cost. `×` = value ÷ cost.")
  out.push("- `share` is the holding's percent of the whole collection's value. `7d`, `30d`, `90d` are the change in market price per copy over that window, from daily price samples; — means not enough history.")
  out.push("- `held` is days since the first purchase. A — in cost or gain means no purchase price was recorded.")
  out.push("- `tcg low` and `tcg mid` are TCGplayer's lowest and middle listing prices per copy, where known: a guide to what a listing could ask.")
  out.push("- Sealed rows show `vs MSRP`: market price ÷ the retail price for that product type.")
  out.push("- Graded slabs and some items have prices entered by hand and no live feed, so treat their values as estimates.")
  out.push("- In the totals, `gain` and `return` count only holdings with a recorded purchase price; `value` counts everything.")
  out.push("")
  out.push("## Totals")
  out.push("")
  out.push("| section | holdings | copies | value | cost | gain | return |")
  out.push("| --- | ---: | ---: | ---: | ---: | ---: | ---: |")
  for (const total of report.totals) {
    out.push(`| ${total.section} | ${total.holdings} | ${total.copies} | ${usd(total.value)} | ${usd(total.cost)} | ${usd(total.gain)} | ${pct(total.returnPercent)} |`)
  }
  const flags = signals(report)
  if (flags.length > 0) {
    out.push("")
    out.push("## Signals")
    out.push("")
    out.push("Facts worth weighing, worked out from the data below. They aren't recommendations.")
    out.push("")
    out.push(...flags)
  }
  for (const section of REPORT_SECTIONS) {
    const rows = report.items.filter((row) => row.section === section)
    if (rows.length === 0) continue
    out.push("")
    out.push(`## ${SECTION_TITLE[section]} (${rows.length})`)
    out.push("")
    const sealed = section === "sealed"
    out.push(
      `| id | name | set | # | ${section === "graded" ? "grade" : section === "sealed" ? "type" : "condition"} | qty | paid each | market each | tcg low | tcg mid | value | cost | gain | gain % | × | share | 7d | 30d | 90d | held | ${sealed ? "vs MSRP | " : ""}price | where |`,
    )
    out.push(`| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ${sealed ? "---: | " : ""}--- | --- |`)
    for (const row of rows) {
      const price = row.priceSource === "entered by hand" ? "by hand" : `live${row.priceUpdated ? ` ${row.priceUpdated}` : ""}`
      out.push(
        `| ${cell(row.id)} | ${cell(row.name)} | ${cell(row.set)} | ${cell(row.number)} | ${cell(row.grade)} | ${row.quantity} | ${usd(row.paidEach)} | ${usd(row.marketEach)} | ${usd(row.tcgplayer?.low ?? null)} | ${usd(row.tcgplayer?.mid ?? null)} | ${usd(row.valueTotal)} | ${usd(row.costTotal)} | ${usd(row.gain)} | ${pct(row.gainPercent)} | ${times(row.multiple)} | ${row.shareOfCollectionPercent.toFixed(1)}% | ${pct(row.change7dPercent)} | ${pct(row.change30dPercent)} | ${pct(row.change90dPercent)} | ${row.daysHeld === null ? "—" : `${row.daysHeld}d`} | ${sealed ? `${times(row.msrp?.marketVsMsrp ?? null)} | ` : ""}${price} | ${cell(row.location)} |`,
      )
    }
  }
  out.push("")
  return out.join("\n")
}

export function llmsTxt(origin: string) {
  return [
    "# vault",
    "",
    "> A personal Pokémon TCG collection tracker: raw singles, graded slabs and sealed product, with what was paid, TCGplayer market prices and price history.",
    "",
    "The pages of this site are an interactive app. For reading or analysing the collection, use the exports below instead: they hold every holding with its cost, market value, gain and price trend.",
    "",
    "## Data",
    "",
    `- [Holdings report (Markdown)](${origin}/collection.md): totals, signals, and a table per section (raw singles, graded, sealed). Add ?section=singles, graded or sealed for one section.`,
    `- [Holdings data (JSON)](${origin}/api/collection): the same data, one object per holding, with field-by-field units.`,
    "",
    "## Asking about it",
    "",
    "A good question to ask with the report: \"Read this collection report. Which holdings would you sell, and why? Weigh each one's gain and multiple, its share of the collection, its 30 and 90 day price trend, sealed product against MSRP, and duplicate copies. Point out values that were entered by hand.\"",
    "",
  ].join("\n")
}
