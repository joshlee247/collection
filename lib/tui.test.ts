import { expect, test } from "vitest"
import { withPurchases } from "./lots"
import type { Item } from "./types"
import {
  inSection,
  sectionFrom,
  eraOf,
  figuresOf,
  filterLedger,
  formatMultiple,
  grailsOf,
  plotSeries,
  rangeGain,
  setsOf,
  signalsOf,
  sliceSeries,
  toBraille,
  topPerformers,
  viewFrom,
} from "./tui"

const now = "2026-01-01T00:00:00.000Z"

function item(fields: Partial<Item>): Item {
  return withPurchases({
    id: "x",
    portfolioId: "bin",
    kind: "sealed",
    name: "Box",
    set: "Scarlet & Violet",
    number: "",
    language: "English",
    quantity: 1,
    condition: "",
    grader: "",
    grade: "",
    certNumber: "",
    sealedType: "Booster Box",
    purchasePrice: 100,
    marketValue: 250,
    imageUrl: "",
    notes: "",
    cardId: "",
    priceVariant: "",
    livePrice: false,
    market: null,
    priceHistory: [],
    createdAt: now,
    updatedAt: now,
    ...fields,
  })
}

test("figures use quantity and the cost of every purchase", () => {
  const figures = figuresOf(
    item({
      quantity: 2,
      purchasePrice: 90,
      marketValue: 200,
      purchases: [
        { id: "p1", date: "2025-01-01", quantity: 1, price: 80, note: "" },
        { id: "p2", date: "2025-02-01", quantity: 1, price: 100, note: "" },
      ],
    })
  )
  expect(figures).toMatchObject({ value: 400, cost: 180, gain: 220, multiple: 400 / 180 })
  expect(figures.percent).toBeCloseTo((220 / 180) * 100)
})

test("an item with no cost has no gain or multiple", () => {
  expect(figuresOf(item({ purchasePrice: null, marketValue: 40 }))).toMatchObject({
    value: 40,
    cost: null,
    gain: null,
    percent: null,
    multiple: null,
  })
})

test("signals split mooning, dipping, unpriced, and the biggest multiple", () => {
  const items = [
    item({ id: "moon", name: "Moon", purchasePrice: 10, marketValue: 80 }),
    item({ id: "dip", name: "Dip", purchasePrice: 50, marketValue: 20 }),
    item({ id: "open", name: "Open", purchasePrice: null, marketValue: null }),
    item({ id: "flat", name: "Flat", purchasePrice: 10, marketValue: 10 }),
  ]
  const signals = signalsOf(items)
  expect(signals.mooning.map((entry) => entry.id)).toEqual(["moon"])
  expect(signals.dipping.map((entry) => entry.id)).toEqual(["dip"])
  expect(signals.unpriced.map((entry) => entry.id)).toEqual(["open"])
  expect(signals.biggest?.item.id).toBe("moon")
})

test("top performers are the largest dollar gains", () => {
  const rows = topPerformers([
    item({ id: "a", name: "A", purchasePrice: 10, marketValue: 30 }),
    item({ id: "b", name: "B", purchasePrice: 10, marketValue: 100 }),
    item({ id: "c", name: "C", purchasePrice: 40, marketValue: 10 }),
  ])
  expect(rows.map((row) => row.item.id)).toEqual(["b", "a"])
})

test("the ledger filter and search narrow real items", () => {
  const items = [
    item({ id: "box", kind: "sealed", name: "Prismatic ETB", set: "Prismatic Evolutions", purchasePrice: 40, marketValue: 90 }),
    item({ id: "slab", kind: "graded", name: "Charizard", set: "151", grader: "PSA", grade: "10", purchasePrice: 700, marketValue: 750 }),
    item({ id: "dip", kind: "card", name: "Mew", set: "151", purchasePrice: 80, marketValue: 20 }),
  ]
  expect(items.filter((entry) => inSection(entry, "graded")).map((entry) => entry.id)).toEqual(["slab"])
  expect(items.filter((entry) => inSection(entry, "sealed")).map((entry) => entry.id)).toEqual(["box"])
  expect(items.filter((entry) => inSection(entry, "all"))).toHaveLength(items.length)
  expect(sectionFrom("graded")).toBe("graded")
  expect(sectionFrom("bogus")).toBe("all")
  expect(filterLedger(items, "dipping", "").map((entry) => entry.id)).toEqual(["dip"])
  expect(filterLedger(items, "all", "prism").map((entry) => entry.id)).toEqual(["box"])
  expect(filterLedger(items, "all", "psa 10").map((entry) => entry.id)).toEqual(["slab"])
})

test("grails prefer graded slabs and otherwise the highest value", () => {
  const raw = item({ id: "raw", kind: "card", marketValue: 900, purchasePrice: 100 })
  const slab = item({ id: "slab", kind: "graded", marketValue: 200, purchasePrice: 100 })
  expect(grailsOf([raw, slab]).map((entry) => entry.id)).toEqual(["slab"])
  expect(grailsOf([raw]).map((entry) => entry.id)).toEqual(["raw"])
})

test("sets roll quantity, skus, and era", () => {
  const sets = setsOf([
    item({ id: "a", set: "Base", quantity: 2, purchasePrice: 10, marketValue: 15, imageUrl: "/a.png" }),
    item({ id: "b", set: "Base", quantity: 1, purchasePrice: 5, marketValue: 5, imageUrl: "/b.png" }),
    item({ id: "c", set: "Phantasmal Flames", purchasePrice: 20, marketValue: 40 }),
  ])
  expect(sets.map((set) => set.name)).toEqual(["Phantasmal Flames", "Base"])
  expect(sets[1]).toMatchObject({ quantity: 3, skus: 2, era: "wotc", value: 35, cost: 25 })
  expect(sets[1].images.map((image) => image.id)).toEqual(["a", "b"])
  expect(eraOf("Prismatic Evolutions")).toBe("scarlet & violet")
  expect(eraOf("")).toBe("other")
})

test("a range slices the series and reports market gain, not new cash", () => {
  const series = [
    { date: "2026-01-01", value: 100, cost: 100 },
    { date: "2026-01-02", value: 180, cost: 150 },
    { date: "2026-01-03", value: 200, cost: 150 },
  ]
  expect(sliceSeries(series, "1w")).toEqual(series)
  expect(rangeGain(series)).toEqual({ amount: 50, percent: (50 / 150) * 100 })
})

test("a collection page opens on its overview unless the url names another view", () => {
  expect(viewFrom(undefined, "overview")).toBe("overview")
  expect(viewFrom("not-a-view", "overview")).toBe("overview")
  expect(viewFrom("sets", "overview")).toBe("sets")
  expect(viewFrom("collections", "overview")).toBe("collections")
  expect(viewFrom("portfolios", "overview")).toBe("collections")
  expect(viewFrom("table", "overview")).toBe("vault")
  expect(viewFrom("vault", "overview")).toBe("vault")
  expect(viewFrom("grid", "overview")).toBe("grid")
  expect(viewFrom("binders", "overview")).toBe("binders")
  expect(viewFrom("places", "overview")).toBe("collections")
})

test("braille encodes the top-left dot and a filled column", () => {
  expect(toBraille([[true, false, false, false]])).toBe("⠁")
  const area = plotSeries([0, 10], 2, 4, 0, 10, "line")
  expect(area[0].some(Boolean)).toBe(true)
  expect(area[1][0]).toBe(true)
  expect(formatMultiple(2.5)).toBe("2.5×")
  expect(formatMultiple(null)).toBe("—")
})
