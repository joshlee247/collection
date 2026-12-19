import { compactMoney, formatMoney, unitValue } from "./format"
import { costOf } from "./lots"
import type { PerformancePoint } from "./performance"
import type { Item } from "./types"

export const VIEWS = ["overview", "vault", "grid", "binders", "sets", "collections"] as const
export type ViewId = (typeof VIEWS)[number]

export const VIEW_LABELS: Record<ViewId, string> = {
  overview: "Overview",
  vault: "Table",
  grid: "Grid",
  binders: "Binders",
  sets: "Sets",
  collections: "Places",
}

const VIEW_ALIASES: Record<string, ViewId> = {
  table: "vault",
  gallery: "grid",
  bookshelf: "binders",
  portfolios: "collections",
  places: "collections",
}

export function viewFrom(value: string | undefined, fallback: ViewId): ViewId {
  const named = value ? (VIEW_ALIASES[value] ?? value) : value
  return (VIEWS as readonly string[]).includes(named ?? "") ? (named as ViewId) : fallback
}

export function viewQuery(view: ViewId) {
  if (view === "overview") return null
  if (view === "vault") return "table"
  return view
}

export type Figures = {
  value: number
  cost: number | null
  gain: number | null
  percent: number | null
  multiple: number | null
}

export function figuresOf(item: Pick<Item, "marketValue" | "purchasePrice" | "quantity" | "purchases">): Figures {
  const value = unitValue(item as Item) * item.quantity
  const cost = item.purchasePrice === null ? null : costOf(item as Item)
  const gain = cost === null ? null : Math.round((value - cost) * 100) / 100
  const percent = cost ? (gain! / cost) * 100 : null
  const multiple = cost ? value / cost : null
  return { value: Math.round(value * 100) / 100, cost, gain, percent, multiple }
}

export type Pace = "mooning" | "dipping" | "rising" | "steady"

export function paceOf(percent: number | null): Pace {
  if (percent === null) return "steady"
  if (percent > 300) return "mooning"
  if (percent < 0) return "dipping"
  if (percent >= 5) return "rising"
  return "steady"
}

export function paceColor(pace: Pace) {
  if (pace === "dipping") return "#ff5d5d"
  if (pace === "steady") return "#f4f4f4"
  return "#3dd68c"
}

export function formatPercent(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—"
  const sign = value > 0 ? "+" : ""
  return `${sign}${value.toFixed(1)}%`
}

export function formatMultiple(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—"
  const digits = value >= 10 ? 1 : 2
  const text = value.toFixed(digits).replace(/\.0$/, "").replace(/(\.\d)0$/, "$1")
  return `${text}×`
}

export function formatSignedMoney(value: number) {
  if (value > 0) return `+${formatMoney(value)}`
  return formatMoney(value)
}

export function formatCompact(value: number) {
  return compactMoney(value)
}

const SET_PALETTE = [
  "#c084fc",
  "#fb923c",
  "#facc15",
  "#60a5fa",
  "#f472b6",
  "#2dd4bf",
  "#4ade80",
  "#38bdf8",
  "#f87171",
  "#a3e635",
  "#e879f9",
  "#94a3b8",
]

export function setColor(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return SET_PALETTE[hash % SET_PALETTE.length]
}

// First matching era wins. Names the catalog doesn't know stay in "other".
const ERAS: [RegExp, string][] = [
  [/mega evolution|phantasmal flames|ascended heroes|perfect order|chaos rising|pitch black/, "mega evolution"],
  [/scarlet|violet|paldea|obsidian flames|paradox rift|temporal forces|twilight masquerade|shrouded fable|stellar crown|surging sparks|prismatic|journey together|destined rivals|black bolt|white flare|blooming waters|terastal|151/, "scarlet & violet"],
  [/sword|shield|evolving skies|crown zenith|brilliant stars|astral radiance|lost origin|silver tempest|fusion strike|chilling reign|battle styles|darkness ablaze|vivid voltage|rebel clash|celebrations|shining fates|champions path|hidden fates/, "sword & shield"],
  [/sun|moon|cosmic eclipse|unified minds|unbroken bonds|team up|lost thunder|celestial storm|forbidden light|ultra prism|crimson invasion|burning shadows|guardians rising/, "sun & moon"],
  [/x y|xy |fates collide|steam siege|breakpoint|breakthrough|ancient origins|roaring skies|primal clash|phantom forces|furious fists|flashfire/, "xy"],
  [/black & white|black and white|boundaries crossed|dragons exalted|next destinies|noble victories|emerging powers/, "black & white"],
  [/heartgold|soulsilver|hgss|undaunted|unleashed|triumphant/, "heartgold soulsilver"],
  [/diamond|pearl|platinum|arceus|supreme victors|rising rivals|legends awakened|stormfront|majestic dawn|great encounters|secret wonders|mysterious treasures/, "diamond & pearl"],
  [/ruby|sapphire|sandstorm|dragon|hidden legends|fire ?red|team rocket returns|deoxys|emerald|unseen forces|delta species|legend maker|holon|crystal guardians|dragon frontiers|power keepers/, "ex"],
  [/base set|base$|jungle|fossil|team rocket|gym heroes|gym challenge|neo |legendary collection|southern islands|wotc/, "wotc"],
]

export function eraOf(set: string) {
  const name = set.trim().toLowerCase()
  if (!name) return "other"
  return ERAS.find(([pattern]) => pattern.test(name))?.[1] ?? "other"
}

export type SignalReport = {
  mooning: Item[]
  dipping: Item[]
  unpriced: Item[]
  biggest: { item: Item; multiple: number } | null
}

export function signalsOf(items: Item[]): SignalReport {
  const mooning: Item[] = []
  const dipping: Item[] = []
  const unpriced: Item[] = []
  let biggest: SignalReport["biggest"] = null
  for (const item of items) {
    const figures = figuresOf(item)
    if (item.marketValue === null) unpriced.push(item)
    if (figures.percent !== null && figures.percent > 300) mooning.push(item)
    if (figures.gain !== null && figures.gain < 0) dipping.push(item)
    if (figures.multiple !== null && (biggest === null || figures.multiple > biggest.multiple)) {
      biggest = { item, multiple: figures.multiple }
    }
  }
  return { mooning, dipping, unpriced, biggest }
}

export function topPerformers(items: Item[], limit = 7) {
  return items
    .map((item) => ({ item, figures: figuresOf(item) }))
    .filter((row) => row.figures.gain !== null && row.figures.gain > 0)
    .sort((a, b) => b.figures.gain! - a.figures.gain!)
    .slice(0, limit)
}

export type AllocationRow = { id: string; label: string; value: number; color: string }

export function allocationOf(items: Item[]) {
  let sealed = 0
  let singles = 0
  for (const item of items) {
    const value = figuresOf(item).value
    if (item.kind === "sealed") sealed += value
    else singles += value
  }
  const groups: AllocationRow[] = [
    { id: "sealed", label: "sealed", value: sealed, color: "#3d9eff" },
    { id: "singles", label: "singles", value: singles, color: "#d4d4d4" },
  ]
  const sets = setsOf(items)
    .slice(0, 6)
    .map((set) => ({ id: set.name, label: set.name, value: set.value, color: set.color }))
  return { groups, sets }
}

export type SetRollup = {
  name: string
  color: string
  era: string
  quantity: number
  skus: number
  value: number
  cost: number
  gain: number | null
  percent: number | null
  images: { id: string; url: string }[]
}

export function setsOf(items: Item[]): SetRollup[] {
  const groups = new Map<string, SetRollup>()
  for (const item of items) {
    const name = item.set.trim() || "(no set)"
    let row = groups.get(name)
    if (!row) {
      row = {
        name,
        color: setColor(name),
        era: eraOf(name),
        quantity: 0,
        skus: 0,
        value: 0,
        cost: 0,
        gain: 0,
        percent: null,
        images: [],
      }
      groups.set(name, row)
    }
    const figures = figuresOf(item)
    row.quantity += item.quantity
    row.skus += 1
    row.value += figures.value
    if (figures.cost !== null) row.cost += figures.cost
    if (item.imageUrl && row.images.length < 3) row.images.push({ id: item.id, url: item.imageUrl })
  }
  for (const row of groups.values()) {
    row.value = Math.round(row.value * 100) / 100
    row.cost = Math.round(row.cost * 100) / 100
    row.gain = Math.round((row.value - row.cost) * 100) / 100
    row.percent = row.cost > 0 ? (row.gain / row.cost) * 100 : null
  }
  return [...groups.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
}

export function erasOf(sets: SetRollup[]) {
  const totals = new Map<string, number>()
  for (const set of sets) totals.set(set.era, (totals.get(set.era) ?? 0) + set.value)
  return [...totals.entries()]
    .map(([era, value]) => ({ era, value: Math.round(value * 100) / 100 }))
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value)
}

export const LEDGER_FILTERS = ["all", "mooning", "dipping"] as const
export type LedgerFilter = (typeof LEDGER_FILTERS)[number]

// Raw singles, slabs and sealed product are kept apart: every view shows one of them, or all.
export const SECTIONS = ["all", "singles", "graded", "sealed"] as const
export type Section = (typeof SECTIONS)[number]

const SECTION_KIND: Record<Exclude<Section, "all">, Item["kind"]> = { singles: "card", graded: "graded", sealed: "sealed" }

export function sectionFrom(value: string | undefined): Section {
  return (SECTIONS as readonly string[]).includes(value ?? "") ? (value as Section) : "all"
}

export function inSection(item: Pick<Item, "kind">, section: Section) {
  return section === "all" || item.kind === SECTION_KIND[section]
}

export function filterLedger<T extends Item>(items: T[], filter: LedgerFilter, query: string) {
  const needle = query.trim().toLowerCase()
  return items
    .filter((item) => {
      const figures = figuresOf(item)
      if (filter === "mooning" && !(figures.percent !== null && figures.percent > 300)) return false
      if (filter === "dipping" && !(figures.gain !== null && figures.gain < 0)) return false
      if (!needle) return true
      const location = "location" in item ? String((item as { location?: string }).location ?? "") : ""
      const haystack = [item.name, item.set, item.number, item.grader, item.grade, item.sealedType, item.kind, location]
        .join(" ")
        .toLowerCase()
      return haystack.includes(needle)
    })
    .sort((a, b) => figuresOf(b).value - figuresOf(a).value || a.name.localeCompare(b.name))
}

export function grailsOf<T extends Item>(items: T[], limit = 8) {
  const ranked = [...items].sort((a, b) => figuresOf(b).value - figuresOf(a).value)
  const graded = ranked.filter((item) => item.kind === "graded" && figuresOf(item).value > 0)
  const source = graded.length > 0 ? graded : ranked.filter((item) => figuresOf(item).value > 0)
  return source.slice(0, limit)
}

export type RangeId = "1w" | "1m" | "3m" | "1y" | "all"

export const RANGES: { value: RangeId; label: string; days: number | null; name: string }[] = [
  { value: "1w", label: "1w", days: 7, name: "past week" },
  { value: "1m", label: "1m", days: 30, name: "past month" },
  { value: "3m", label: "3m", days: 90, name: "past 3 months" },
  { value: "1y", label: "1y", days: 365, name: "past year" },
  { value: "all", label: "all", days: null, name: "all time" },
]

export function sliceSeries(series: PerformancePoint[], range: RangeId) {
  const spec = RANGES.find((entry) => entry.value === range) ?? RANGES.at(-1)!
  if (spec.days === null) return series
  return series.slice(-(spec.days + 1))
}

// Market gain over a window: the change in value minus cash added in the window.
export function rangeGain(points: PerformancePoint[]) {
  if (points.length === 0) return { amount: 0, percent: null as number | null }
  const first = points[0]
  const last = points.at(-1)!
  const amount = Math.round((last.value - last.cost - (first.value - first.cost)) * 100) / 100
  const base = first.value + (last.cost - first.cost)
  return { amount, percent: base > 0 ? (amount / base) * 100 : null }
}

// Braille dots, top to bottom. Left column is bits 1, 2, 3, 7; right is 4, 5, 6, 8.
const BRAILLE_BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
]

// `columns[x][y]` with y = 0 at the top. Each cell is 2 dots wide and 4 tall.
export function toBraille(columns: boolean[][]) {
  const width = columns.length
  const height = columns[0]?.length ?? 0
  const charCols = Math.ceil(width / 2)
  const charRows = Math.ceil(height / 4)
  const lines: string[] = []
  for (let cy = 0; cy < charRows; cy++) {
    let line = ""
    for (let cx = 0; cx < charCols; cx++) {
      let code = 0
      for (let dy = 0; dy < 4; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          if (columns[cx * 2 + dx]?.[cy * 4 + dy]) code |= BRAILLE_BITS[dy][dx]
        }
      }
      line += String.fromCharCode(0x2800 + code)
    }
    lines.push(line)
  }
  return lines.join("\n")
}

export function plotSeries(values: number[], cols: number, rows: number, lo: number, hi: number, mode: "area" | "line") {
  const columns: boolean[][] = Array.from({ length: cols }, () => Array(rows).fill(false))
  if (values.length === 0 || cols === 0 || rows === 0) return columns
  const span = hi === lo ? 1 : hi - lo
  const base = hi === lo ? lo - 0.5 : lo
  for (let x = 0; x < cols; x++) {
    const t = cols === 1 ? 0 : x / (cols - 1)
    const index = t * (values.length - 1)
    const left = Math.floor(index)
    const right = Math.min(values.length - 1, left + 1)
    const value = values[left] + (values[right] - values[left]) * (index - left)
    const yLine = Math.max(0, Math.min(rows - 1, Math.round((1 - (value - base) / span) * (rows - 1))))
    if (mode === "line") {
      columns[x][yLine] = true
      if (yLine + 1 < rows) columns[x][yLine + 1] = true
      continue
    }
    for (let y = yLine; y < rows; y++) {
      const depth = y - yLine
      if (depth <= 1 || (x + y * 2) % (2 + Math.floor(depth / 4)) === 0) columns[x][y] = true
    }
  }
  return columns
}

export function ledgerCsv(items: Item[]) {
  const cell = (value: string | number | null) => `"${String(value ?? "").replace(/"/g, '""')}"`
  const header = ["name", "set", "number", "kind", "quantity", "value", "cost", "gain", "percent"]
  const lines = items.map((item) => {
    const figures = figuresOf(item)
    return [item.name, item.set, item.number, item.kind, item.quantity, figures.value, figures.cost, figures.gain, figures.percent]
      .map(cell)
      .join(",")
  })
  return [header.join(","), ...lines].join("\n")
}
