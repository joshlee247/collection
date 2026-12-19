import { describe, expect, test } from "vitest"
import {
  CollectionError,
  addItem,
  addPortfolio,
  addPurchase,
  moveCopies,
  movePurchase,
  updateItem,
  buildTree,
  emptyCollection,
  itemsWithin,
  parseItemInput,
  parsePortfolioInput,
  removePortfolio,
  restoreItem,
  removeItem,
  totalsOf,
} from "./collection"

function findQuantity(collection: ReturnType<typeof sample>, id: string) {
  return collection.items.find((item) => item.id === id)?.quantity
}

function sample() {
  const c = emptyCollection()
  const now = "2026-01-01T00:00:00.000Z"
  addPortfolio(c, { name: "Sealed", description: "", parentId: null }, "sealed", now)
  addPortfolio(c, { name: "Bin 2", description: "", parentId: "sealed" }, "bin-2", now)
  addPortfolio(c, { name: "Bin 1", description: "", parentId: "sealed" }, "bin-1", now)
  addPortfolio(c, { name: "Slabs", description: "", parentId: null }, "slabs", now)
  const box = parseItemInput(c, { kind: "sealed", name: "Evolving Skies", portfolioId: "bin-1", quantity: "2", purchasePrice: "140", marketValue: "720" })
  addItem(c, box, "box", now)
  const slab = parseItemInput(c, { kind: "graded", name: "Umbreon VMAX", portfolioId: "slabs", grader: "PSA", grade: "10", purchasePrice: "900" })
  addItem(c, slab, "slab", now)
  return c
}

describe("collection", () => {
  test("totals count quantities and fall back to the price paid", () => {
    const c = sample()
    expect(totalsOf(c.items)).toEqual({
      count: 3,
      cost: 1180,
      value: 2340,
      byKind: { card: 0, graded: 1, sealed: 2 },
    })
  })

  test("a parent portfolio sees the items in its bins", () => {
    const c = sample()
    expect(itemsWithin(c, "sealed", { deep: true }).map((i) => i.id)).toEqual(["box"])
    expect(itemsWithin(c, "sealed", { deep: false })).toEqual([])
  })

  test("the tree nests bins and sorts them naturally", () => {
    const tree = buildTree(sample())
    expect(tree.map((n) => n.name)).toEqual(["Sealed", "Slabs"])
    expect(tree[0].children.map((n) => [n.name, n.count])).toEqual([
      ["Bin 1", 2],
      ["Bin 2", 0],
    ])
  })

  test("item input keeps only the fields for its kind", () => {
    const c = sample()
    const input = parseItemInput(c, {
      kind: "sealed",
      name: "  Crown Zenith ",
      portfolioId: "bin-2",
      grader: "PSA",
      condition: "Mint",
      sealedType: "Not a product",
      purchasePrice: "-5",
      imageUrl: "javascript:alert(1)",
    })
    expect(input).toMatchObject({
      name: "Crown Zenith",
      grader: "",
      condition: "",
      sealedType: "Booster Box",
      purchasePrice: null,
      imageUrl: "",
      quantity: 1,
    })
  })

  test("item input needs a name and a real portfolio", () => {
    const c = sample()
    expect(() => parseItemInput(c, { name: "", portfolioId: "bin-1" })).toThrow(CollectionError)
    expect(() => parseItemInput(c, { name: "x", portfolioId: "nope" })).toThrow("Choose where")
  })

  test("a portfolio can't move inside itself or its bins", () => {
    const c = sample()
    expect(() => parsePortfolioInput(c, { name: "Sealed", parentId: "bin-1" }, "sealed")).toThrow("inside itself")
    expect(() => parsePortfolioInput(c, { name: "Sealed", parentId: "sealed" }, "sealed")).toThrow("inside itself")
    expect(parsePortfolioInput(c, { name: "Sealed", parentId: "root" }, "sealed").parentId).toBeNull()
  })

  test("deleting a portfolio deletes its bins and their items", () => {
    const c = sample()
    removePortfolio(c, "sealed")
    expect(c.portfolios.map((p) => p.id)).toEqual(["slabs"])
    expect(c.items.map((i) => i.id)).toEqual(["slab"])
  })

  test("moving a whole stack changes its bin, and a partial stack splits the newest copies", () => {
    const c = sample()
    const now = "2026-06-01T00:00:00.000Z"
    addPurchase(c, "box", { date: "2026-05-01", quantity: 2, price: 200, note: "" }, now)
    expect(findQuantity(c, "box")).toBe(4)
    const moved = moveCopies(c, "box", "bin-2", 2, now, "box-moved")
    expect(moved.portfolioId).toBe("bin-2")
    expect(moved.quantity).toBe(2)
    expect(moved.purchasePrice).toBe(200)
    expect(findQuantity(c, "box")).toBe(2)
    expect(c.items.find((item) => item.id === "box")?.portfolioId).toBe("bin-1")
  })

  test("moving onto the same product in the destination merges the purchases", () => {
    const c = sample()
    const now = "2026-06-01T00:00:00.000Z"
    const copy = parseItemInput(c, {
      kind: "sealed",
      name: "Evolving Skies",
      portfolioId: "bin-2",
      quantity: "1",
      purchasePrice: "90",
      marketValue: "720",
    })
    addItem(c, copy, "already", now)
    moveCopies(c, "box", "bin-2", 2, now, "unused")
    expect(c.items.find((item) => item.id === "box")).toBeUndefined()
    expect(c.items.find((item) => item.id === "already")).toMatchObject({ portfolioId: "bin-2", quantity: 3 })
  })

  test("editing where a stack is stored moves every copy", () => {
    const c = sample()
    const box = c.items.find((item) => item.id === "box")!
    const { id: _id, createdAt: _created, updatedAt: _updated, market: _market, priceHistory: _history, purchases: _purchases, ...input } = box
    updateItem(c, "box", { ...input, portfolioId: "bin-2" }, "2026-06-01T00:00:00.000Z")
    expect(c.items.find((item) => item.id === "box")).toMatchObject({ portfolioId: "bin-2", quantity: 2 })
  })

  test("part of one purchase moves on its own and keeps what was paid", () => {
    const c = sample()
    const now = "2026-06-01T00:00:00.000Z"
    addPurchase(c, "box", { date: "2026-05-01", quantity: 2, price: 200, note: "later" }, now)
    const early = c.items.find((item) => item.id === "box")!.purchases.find((purchase) => purchase.price === 140)!
    early.note = "shop"
    expect(() => movePurchase(c, "box", early.id, "bin-2", 3, now, "too-many")).toThrow("how many")
    const moved = movePurchase(c, "box", early.id, "bin-2", 1, now, "lot-moved")
    expect(moved).toMatchObject({ id: "lot-moved", portfolioId: "bin-2", quantity: 1, purchasePrice: 140 })
    expect(moved.purchases).toEqual([expect.objectContaining({ date: "2026-01-01", quantity: 1, price: 140, note: "shop" })])
    const left = c.items.find((item) => item.id === "box")!
    expect(left).toMatchObject({ portfolioId: "bin-1", quantity: 3 })
    expect(left.purchases.find((purchase) => purchase.price === 140)).toMatchObject({ quantity: 1, note: "shop", date: "2026-01-01" })
    expect(left.purchases.find((purchase) => purchase.price === 200)).toMatchObject({ quantity: 2, note: "later", date: "2026-05-01" })
  })

  test("a whole purchase joins the same product and keeps its own lot", () => {
    const c = sample()
    const now = "2026-06-01T00:00:00.000Z"
    addPurchase(c, "box", { date: "2026-05-01", quantity: 2, price: 200, note: "later" }, now)
    const copy = parseItemInput(c, {
      kind: "sealed",
      name: "Evolving Skies",
      portfolioId: "bin-2",
      quantity: "1",
      purchasePrice: "90",
    })
    addItem(c, copy, "already", now)
    const later = c.items.find((item) => item.id === "box")!.purchases.find((purchase) => purchase.note === "later")!
    movePurchase(c, "box", later.id, "bin-2", 2, now, "unused")
    const source = c.items.find((item) => item.id === "box")!
    const dest = c.items.find((item) => item.id === "already")!
    expect(source.purchases.map((purchase) => purchase.price)).toEqual([140])
    expect(source.quantity).toBe(2)
    expect(dest.quantity).toBe(3)
    expect(dest.purchases).toEqual(
      expect.arrayContaining([expect.objectContaining({ date: "2026-05-01", quantity: 2, price: 200, note: "later" })]),
    )
  })

  test("moving a slab's only purchase keeps the grade on that slab", () => {
    const c = sample()
    const purchase = c.items.find((item) => item.id === "slab")!.purchases[0]
    const moved = movePurchase(c, "slab", purchase.id, "bin-1", 1, "2026-06-01T00:00:00.000Z", "unused")
    expect(moved).toMatchObject({ id: "slab", portfolioId: "bin-1", grader: "PSA", grade: "10", quantity: 1 })
  })

  test("a slab moves as its own row", () => {
    const c = sample()
    const moved = moveCopies(c, "slab", "bin-1", 1, "2026-06-01T00:00:00.000Z", "unused")
    expect(moved).toMatchObject({ id: "slab", portfolioId: "bin-1", quantity: 1 })
    expect(() => moveCopies(c, "slab", "bin-1", 1, "2026-06-01T00:00:00.000Z", "unused")).toThrow("already stored")
  })

  test("a removed item can be restored once", () => {
    const c = sample()
    const item = removeItem(c, "box")
    restoreItem(c, item)
    restoreItem(c, item)
    expect(c.items.filter((i) => i.id === "box")).toHaveLength(1)
  })
})
