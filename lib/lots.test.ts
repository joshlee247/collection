import { describe, expect, test } from "vitest"
import {
  addItem,
  addPortfolio,
  addPurchase,
  combineDuplicates,
  emptyCollection,
  normalizeCollection,
  parseItemInput,
  removePurchase,
  sameProduct,
  setQuantity,
  totalsOf,
  updatePurchase,
} from "./collection"
import { performanceSeries } from "./performance"

const now = "2026-12-10T10:00:00.000Z"

function withEtbs() {
  const c = emptyCollection()
  addPortfolio(c, { name: "Sealed", description: "", parentId: null }, "sealed", now)
  addPortfolio(c, { name: "Bin", description: "", parentId: "sealed" }, "bin", now)
  const etb = parseItemInput(c, {
    kind: "sealed",
    name: "Prismatic Evolutions Elite Trainer Box",
    portfolioId: "sealed",
    quantity: "1",
    purchasePrice: "85",
    marketValue: "100",
    cardId: "tcgplayer-1.593355",
    bought: "2026-01-10",
  })
  addItem(c, etb, "etb", now)
  return c
}

describe("purchases", () => {
  test("two purchases show as one item at the average paid", () => {
    const c = withEtbs()
    addPurchase(c, "etb", { date: "2026-02-01", quantity: 1, price: 95, note: "" }, now)
    const [etb] = c.items
    expect(etb).toMatchObject({ quantity: 2, purchasePrice: 90 })
    expect(etb.purchases.map((p) => [p.date, p.quantity, p.price])).toEqual([
      ["2026-01-10", 1, 85],
      ["2026-02-01", 1, 95],
    ])
    expect(totalsOf(c.items)).toMatchObject({ count: 2, cost: 180, value: 200 })
  })

  test("the average is weighted by quantity and skips purchases without a price", () => {
    const c = withEtbs()
    addPurchase(c, "etb", { date: "2026-02-01", quantity: 3, price: 105, note: "" }, now)
    addPurchase(c, "etb", { date: "", quantity: 2, price: null, note: "" }, now)
    expect(c.items[0]).toMatchObject({ quantity: 6, purchasePrice: 100 })
    expect(totalsOf(c.items).cost).toBe(400)
  })

  test("editing and removing a purchase updates the item; the last one can't be removed", () => {
    const c = withEtbs()
    const { purchase } = addPurchase(c, "etb", { date: "2026-02-01", quantity: 1, price: 95, note: "" }, now)
    updatePurchase(c, "etb", purchase.id, { date: "2026-02-01", quantity: 2, price: 100, note: "Target" }, now)
    expect(c.items[0]).toMatchObject({ quantity: 3, purchasePrice: 95 })
    removePurchase(c, "etb", purchase.id, now)
    expect(c.items[0]).toMatchObject({ quantity: 1, purchasePrice: 85 })
    expect(() => removePurchase(c, "etb", "p1", now)).toThrow(/only purchase/)
  })

  test("the stepper adds at the last price and takes from the newest purchase first", () => {
    const c = withEtbs()
    addPurchase(c, "etb", { date: "2026-02-01", quantity: 2, price: 95, note: "" }, now)
    setQuantity(c, "etb", 4, now)
    expect(c.items[0].purchases.map((p) => [p.date, p.quantity, p.price])).toEqual([
      ["2026-01-10", 1, 85],
      ["2026-02-01", 2, 95],
      ["2026-12-10", 1, 95],
    ])
    setQuantity(c, "etb", 1, now)
    expect(c.items[0].purchases.map((p) => [p.date, p.quantity])).toEqual([["2026-01-10", 1]])
    setQuantity(c, "etb", 0, now)
    setQuantity(c, "etb", 1, now)
    expect(c.items[0]).toMatchObject({ quantity: 1, purchasePrice: 85 })
  })

  test("adding a product already in that spot finds it; slabs and other spots don't", () => {
    const c = withEtbs()
    const again = parseItemInput(c, { kind: "sealed", name: "Prismatic ETB", portfolioId: "sealed", cardId: "tcgplayer-1.593355" })
    expect(sameProduct(c, again)?.id).toBe("etb")
    expect(sameProduct(c, { ...again, portfolioId: "bin" })).toBeUndefined()
    const slab = parseItemInput(c, { kind: "graded", name: "Umbreon VMAX", portfolioId: "sealed", grader: "PSA", grade: "10" })
    addItem(c, slab, "slab", now)
    expect(sameProduct(c, slab)).toBeUndefined()
  })

  test("combining duplicates keeps every purchase on one item", () => {
    const c = withEtbs()
    const copy = parseItemInput(c, {
      kind: "sealed",
      name: "Prismatic Evolutions Elite Trainer Box",
      portfolioId: "sealed",
      quantity: "1",
      purchasePrice: "95",
      cardId: "tcgplayer-1.593355",
      bought: "2026-03-01",
    })
    addItem(c, copy, "copy", now)
    addItem(c, { ...copy, portfolioId: "bin" }, "elsewhere", now)
    expect(combineDuplicates(c, now)).toEqual([{ name: "Prismatic Evolutions Elite Trainer Box", rows: 2 }])
    expect(c.items.map((item) => [item.id, item.quantity, item.purchasePrice])).toEqual([
      ["etb", 2, 90],
      ["elsewhere", 1, 95],
    ])
  })

  test("items saved before purchases get one from their quantity, price and date added", () => {
    const c = withEtbs()
    const { purchases: _, ...old } = c.items[0]
    void _
    const loaded = normalizeCollection({ ...c, items: [{ ...old, quantity: 3, purchasePrice: 70 } as never] })
    expect(loaded.items[0].purchases).toEqual([{ id: "p1", date: "2026-12-10", quantity: 3, price: 70, note: "" }])
  })

  test("the performance chart counts each purchase from its own date", () => {
    const c = withEtbs()
    addPurchase(c, "etb", { date: "2026-01-12", quantity: 1, price: 95, note: "" }, now)
    const series = performanceSeries(c.items, "2026-01-13")
    expect(series.map((p) => [p.date, p.cost])).toEqual([
      ["2026-01-10", 85],
      ["2026-01-11", 85],
      ["2026-01-12", 180],
      ["2026-01-13", 180],
    ])
  })
})
