import { expect, test } from "vitest"
import { addItem, addPortfolio, emptyCollection, parseItemInput } from "./collection"
import { buildReport, llmsTxt, reportMarkdown } from "./llm"
import { readKeyAllows } from "./llm-access"

const now = "2026-12-14T00:00:00.000Z"

function sample() {
  const collection = emptyCollection()
  addPortfolio(collection, { name: "Sealed", description: "", parentId: null }, "sealed", now)
  addPortfolio(collection, { name: "Singles", description: "", parentId: null }, "singles", now)
  const box = addItem(
    collection,
    parseItemInput(collection, { kind: "sealed", name: "151 Booster Box", sealedType: "Booster Box", portfolioId: "sealed", quantity: "2", purchasePrice: "100", marketValue: "300", cardId: "tcgplayer-1.2", livePrice: "true", bought: "2026-01-01" }),
    "box",
    now,
  )
  box.priceHistory = [
    { date: "2026-08-01", market: 250 },
    { date: "2026-11-14", market: 400 },
    { date: "2026-12-14", market: 300 },
  ]
  addItem(collection, parseItemInput(collection, { kind: "graded", name: "Charizard | V", grader: "PSA", grade: "10", portfolioId: "singles", quantity: "1", purchasePrice: "500", marketValue: "400", bought: "2026-06-01" }), "slab", now)
  addItem(collection, parseItemInput(collection, { kind: "card", name: "Mew ex", condition: "Near Mint", portfolioId: "singles", quantity: "3", marketValue: "20" }), "mew", now)
  return collection
}

test("the report spells out value, cost, gain, trend and share for every holding", () => {
  const report = buildReport(sample(), "2026-12-14", now)
  expect(report.items.map((row) => row.id)).toEqual(["box", "slab", "mew"])
  const box = report.items[0]
  expect(box).toMatchObject({ section: "sealed", quantity: 2, costTotal: 200, valueTotal: 600, gain: 400, gainPercent: 200, multiple: 3, priceSource: "tcgplayer market (live)" })
  // 400 thirty days ago, 300 now.
  expect(box.change30dPercent).toBe(-25)
  expect(box.change90dPercent).toBe(20)
  expect(box.msrp?.type).toBe("Booster Box")
  expect(box.daysHeld).toBe(347)
  expect(report.items[1]).toMatchObject({ kind: "graded slab", grade: "PSA 10", gain: -100, priceSource: "entered by hand", change30dPercent: null })
  // No price paid: no cost or gain, but its value still counts.
  expect(report.items[2]).toMatchObject({ costTotal: null, gain: null, valueTotal: 60 })
  const all = report.totals[0]
  expect(all).toMatchObject({ section: "all", holdings: 3, copies: 6, value: 1060, cost: 700, gain: 300 })
  expect(report.items.reduce((sum, row) => sum + row.shareOfCollectionPercent, 0)).toBeCloseTo(100, 0)
  expect(buildReport(sample(), "2026-12-14", now, "graded").items.map((row) => row.id)).toEqual(["slab"])
})

test("the Markdown has the totals, signals and one table per section", () => {
  const text = reportMarkdown(buildReport(sample(), "2026-12-14", now), "https://vault.example")
  expect(text).toContain("## Totals")
  expect(text).toContain("| all | 3 | 6 | $1,060.00 | $700.00 | $300.00 | +42.9% |")
  expect(text).toContain("## Sealed product (1)")
  expect(text).toContain("## Graded slabs (1)")
  expect(text).toContain("**Below cost:** Charizard | V (slab) is worth $100.00 less than was paid")
  expect(text).toContain("**Falling:** 151 Booster Box (box) is -25.0% over 30 days.")
  expect(text).toContain("**Several copies:** 3× Mew ex (Near Mint)")
  // A pipe in a name can't break the table.
  expect(text).toContain("| slab | Charizard / V |")
  expect(llmsTxt("https://vault.example")).toContain("(https://vault.example/collection.md)")
})

test("the read key opens only the LLM exports, and only when it's long enough", () => {
  const env = { LLM_READ_KEY: "k".repeat(24) }
  expect(readKeyAllows(new URL(`https://v.example/collection.md?key=${"k".repeat(24)}`), env)).toBe(true)
  expect(readKeyAllows(new URL(`https://v.example/api/collection?key=${"k".repeat(24)}`), env)).toBe(true)
  expect(readKeyAllows(new URL(`https://v.example/collection.md?key=${"k".repeat(23)}`), env)).toBe(false)
  expect(readKeyAllows(new URL(`https://v.example/p/sealed?key=${"k".repeat(24)}`), env)).toBe(false)
  expect(readKeyAllows(new URL("https://v.example/collection.md?key=short"), { LLM_READ_KEY: "short" })).toBe(false)
  expect(readKeyAllows(new URL("https://v.example/collection.md"), {})).toBe(false)
})
