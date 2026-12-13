import { describe, expect, test } from "vitest"
import { importCollectrSealed } from "./collectr"
import { addPurchase, emptyCollection, totalsOf } from "./collection"
import { importPurchases, parsePurchases, productMatcher, PurchaseFileError } from "./purchases"
import type { CatalogGroup } from "./sealed"

const CSV = `Total cost basis,,,,,,
"$1,000.00",,,,,,
,,,,,,
Product,Date acquired,Qty,Paid (each),Cost basis,Set,Notes
151 Elite Trainer Box,5/15/2025,1,$50.00,$50.00,SV: 151,
151 Elite Trainer Box,5/15/2025,1,$50.00,$50.00,SV: 151,
151 Elite Trainer Box,6/1/2025,2,"$1,050.00","$2,100.00",SV: 151,
Journey Together Elite Trainer Box,,2,,,Journey Together,"No purchase entry, add it"
Prismatic Evolutions Booster Bundle + Surprise Box Bundle,3/14/2026,2,$51.73,$103.46,Prismatic Evolutions,
Mystery Box,1/2/2026,1,$10.00,$10.00,Other,
`

const groups = new Map<number, CatalogGroup>([
  [1, { id: 1, name: "SV: Scarlet & Violet 151", published: "" }],
  [2, { id: 2, name: "SV09: Journey Together", published: "" }],
  [3, { id: 3, name: "SV: Prismatic Evolutions", published: "" }],
])
const catalog = {
  groups,
  products: [
    { productId: 503313, groupId: 1, name: "151 Elite Trainer Box" },
    { productId: 610930, groupId: 2, name: "Journey Together Elite Trainer Box" },
    { productId: 678555, groupId: 3, name: "Prismatic Evolutions Booster Bundle + Surprise Box Bundle (Sam's Club)" },
  ],
}
const collectr = [
  {
    product_id: "503313",
    product_name: "151 Elite Trainer Box",
    catalog_group: "SV: Scarlet & Violet 151",
    image_url: "etb.jpg",
    quantity: "4",
    market_price: "480",
  },
]
const now = "2026-12-12T18:00:00.000Z"
const options = { match: productMatcher(catalog, collectr), market: () => 100, now }

describe("parsePurchases", () => {
  test("reads the rows under the header, with dates, money and quoted cells", () => {
    const rows = parsePurchases(CSV)
    expect(rows).toHaveLength(6)
    expect(rows[2]).toEqual({ product: "151 Elite Trainer Box", date: "2025-06-01", quantity: 2, paid: 1050, set: "SV: 151", note: "" })
    expect(rows[3]).toMatchObject({ date: "", paid: null, note: "No purchase entry, add it" })
  })

  test("needs a header row with the product and what was paid", () => {
    expect(() => parsePurchases("Name,Qty\nBox,1\n")).toThrow(PurchaseFileError)
  })
})

describe("productMatcher", () => {
  const match = productMatcher(catalog, collectr)
  test("finds products by name, including a retailer's edition in brackets", () => {
    expect(match("151 Elite Trainer Box", "SV: 151")).toMatchObject({ productId: 503313, groupId: 1, how: "collectr" })
    expect(match("Journey Together Elite Trainer Box", "")).toMatchObject({ productId: 610930, how: "catalog" })
    expect(match("Prismatic Evolutions Booster Bundle + Surprise Box Bundle", "")?.productId).toBe(678555)
    expect(match("Mystery Box", "")).toBeNull()
  })
})

describe("importPurchases", () => {
  function imported() {
    const collection = emptyCollection()
    importCollectrSealed(collection, collectr, { portfolioName: "Sealed", now: "2026-11-30T00:00:00.000Z", linkTo: () => "tcgplayer-1.503313" })
    // The user moved it into a bin.
    collection.portfolios.push({ id: "bin", name: "Bin 1", description: "", parentId: "sealed", createdAt: now })
    collection.items[0].portfolioId = "bin"
    collection.items[0].priceHistory = [{ date: "2026-12-01", market: 480 }]
    return collection
  }

  test("lists a product's purchases on its one item, each with its price and date, in the same bin", () => {
    const collection = imported()
    const report = importPurchases(collection, parsePurchases(CSV), options)
    const etbs = collection.items.filter((item) => item.cardId === "tcgplayer-1.503313")
    expect(etbs).toHaveLength(1)
    expect(etbs[0]).toMatchObject({ id: "collectr-503313", portfolioId: "bin", quantity: 4, purchasePrice: 550 })
    expect(etbs[0].createdAt.slice(0, 10)).toBe("2025-05-15")
    expect(etbs[0].purchases.map((p) => [p.date, p.quantity, p.price])).toEqual([
      ["2025-05-15", 2, 50],
      ["2025-06-01", 2, 1050],
    ])
    expect(etbs[0].priceHistory).toEqual([{ date: "2026-12-01", market: 480 }])
    expect(totalsOf(etbs).cost).toBe(2200)
    expect(report).toMatchObject({ purchases: 5, quantity: 9, cost: 2313.46, added: 3, updated: 1, removed: 0 })
    expect(report.products[0]).toMatchObject({ status: "replaces", quantity: 4 })
  })

  test("folds the purchases of an earlier import (one item per purchase) into one item", () => {
    const collection = imported()
    const box = collection.items[0]
    collection.items = [
      { ...structuredClone(box), id: "collectr-503313@2025-05-15@50.00", quantity: 2, purchasePrice: 50 },
      { ...structuredClone(box), id: "collectr-503313@2025-06-01@1050.00", quantity: 2, purchasePrice: 1050 },
    ]
    const report = importPurchases(collection, parsePurchases(CSV), options)
    const etbs = collection.items.filter((item) => item.cardId === "tcgplayer-1.503313")
    expect(etbs.map((item) => [item.id, item.portfolioId, item.quantity])).toEqual([["collectr-503313", "bin", 4]])
    expect(report.products[0]).toMatchObject({ status: "updates" })
    expect(report).toMatchObject({ removed: 2 })
  })

  test("adds products that aren't on the site yet to Sealed, linked for live prices when found", () => {
    const collection = imported()
    importPurchases(collection, parsePurchases(CSV), options)
    const journey = collection.items.find((item) => item.name === "Journey Together Elite Trainer Box")!
    expect(journey).toMatchObject({
      portfolioId: "sealed",
      quantity: 2,
      purchasePrice: null,
      cardId: "tcgplayer-2.610930",
      livePrice: true,
      marketValue: 100,
      set: "Journey Together",
      sealedType: "Elite Trainer Box",
      createdAt: now,
    })
    expect(journey.purchases).toMatchObject([{ date: "", quantity: 2, price: null, note: "No purchase entry, add it" }])
    const mystery = collection.items.find((item) => item.name === "Mystery Box")!
    expect(mystery).toMatchObject({ cardId: "", livePrice: false, marketValue: null, purchasePrice: 10 })
  })

  test("importing the file again updates its purchases instead of adding them twice", () => {
    const collection = imported()
    importPurchases(collection, parsePurchases(CSV), options)
    const before = totalsOf(collection.items)
    const again = importPurchases(collection, parsePurchases(CSV), options)
    expect(again).toMatchObject({ added: 0, updated: 4, removed: 0 })
    expect(again.products.every((p) => p.status === "updates")).toBe(true)
    expect(totalsOf(collection.items)).toEqual(before)
  })

  test("importing again keeps purchases added on the site since", () => {
    const collection = imported()
    importPurchases(collection, parsePurchases(CSV), options)
    addPurchase(collection, "collectr-503313", { date: "2026-12-01", quantity: 1, price: 60, note: "" }, now)
    importPurchases(collection, parsePurchases(CSV), options)
    const box = collection.items.find((item) => item.id === "collectr-503313")!
    expect(box.purchases.map((p) => [p.date, p.quantity, p.price])).toEqual([
      ["2025-05-15", 2, 50],
      ["2025-06-01", 2, 1050],
      ["2026-12-01", 1, 60],
    ])
  })

  test("a purchase given a price later replaces the one without", () => {
    const collection = imported()
    importPurchases(collection, parsePurchases(CSV), options)
    const priced = CSV.replace("Journey Together Elite Trainer Box,,2,,", "Journey Together Elite Trainer Box,1/5/2026,2,$45.00,")
    importPurchases(collection, parsePurchases(priced), options)
    const journey = collection.items.filter((item) => item.name === "Journey Together Elite Trainer Box")
    expect(journey.map((item) => [item.quantity, item.purchasePrice])).toEqual([[2, 45]])
  })

  test("the Collectr import leaves products with imported purchases alone", () => {
    const collection = imported()
    importPurchases(collection, parsePurchases(CSV), options)
    const result = importCollectrSealed(collection, collectr, { portfolioName: "Sealed", now, linkTo: () => "" })
    expect(result).toMatchObject({ added: 0, skipped: 1 })
    expect(totalsOf(collection.items).count).toBe(9)
  })
})
