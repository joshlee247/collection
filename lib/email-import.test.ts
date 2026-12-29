// @vitest-environment node
import { describe, expect, test } from "vitest"
import { addItem, addPortfolio, addPurchase, emptyCollection, parseItemInput } from "./collection"
import { applyEmailImport } from "./email-import"
import type { OrderPayload } from "./order-import"
import { productMatcher } from "./purchases"
import type { CatalogGroup } from "./sealed"

const groups = new Map<number, CatalogGroup>([
  [1, { id: 1, name: "SV: Scarlet & Violet 151", published: "" }],
  [2, { id: 2, name: "SV10: Destined Rivals", published: "" }],
])
const catalog = {
  groups,
  products: [
    { productId: 503313, groupId: 1, name: "151 Elite Trainer Box" },
    { productId: 506640, groupId: 1, name: "151 Elite Trainer Box Case" },
    { productId: 624676, groupId: 2, name: "Destined Rivals Elite Trainer Box" },
  ],
}
const collectr = [{ product_id: "503313", product_name: "151 Elite Trainer Box" }]
const match = productMatcher(catalog, collectr)
const now = "2026-12-29T18:00:00.000Z"
const options = { match, catalog, market: () => 480, now }
const hash = "b".repeat(64)

function order(overrides: Partial<OrderPayload> = {}): OrderPayload {
  return {
    retailer: "Pokémon Center",
    purchasedOn: "2026-12-29",
    orderHash: hash,
    confirm: false,
    items: [{ name: "151 Elite Trainer Box", quantity: 1, costEach: 65.62 }],
    ...overrides,
  }
}

function sealedItem(collection: ReturnType<typeof emptyCollection>, id: string, portfolioId: string, name = "151 Elite Trainer Box") {
  return addItem(
    collection,
    parseItemInput(collection, {
      kind: "sealed",
      name,
      portfolioId,
      quantity: "1",
      purchasePrice: "60",
      cardId: "tcgplayer-1.503313",
      livePrice: "on",
    }),
    id,
    now
  )
}

describe("applyEmailImport", () => {
  test("an existing linked product gets another purchase and stays one row", () => {
    const collection = emptyCollection()
    addPortfolio(collection, { name: "Sealed", description: "", parentId: null }, "sealed", now)
    sealedItem(collection, "etb", "sealed")
    const result = applyEmailImport(collection, order(), options)
    expect(result.status).toBe("added")
    expect(collection.items).toHaveLength(1)
    expect(collection.items[0].quantity).toBe(2)
    expect(collection.items[0].purchases.at(-1)).toMatchObject({ quantity: 1, price: 65.62, note: "Pokémon Center" })
    expect(collection.emailImports[0].orderHash).toBe(hash)
    expect(JSON.stringify(collection)).not.toMatch(/7010001001|orderId/)
    expect(collection.emailImports[0]).not.toHaveProperty("shipping")
    expect(collection.emailImports[0]).not.toHaveProperty("tax")
    expect(collection.emailImports[0]).not.toHaveProperty("subject")
  })

  test("the same product in Sealed and Simi lands on the Sealed holding", () => {
    const collection = emptyCollection()
    addPortfolio(collection, { name: "Sealed", description: "", parentId: null }, "sealed", now)
    addPortfolio(collection, { name: "Simi", description: "", parentId: "sealed" }, "simi", now)
    sealedItem(collection, "home", "sealed")
    sealedItem(collection, "away", "simi")
    applyEmailImport(collection, order(), options)
    expect(collection.items.find((item) => item.id === "home")?.quantity).toBe(2)
    expect(collection.items.find((item) => item.id === "away")?.quantity).toBe(1)
  })

  test("an unknown sealed name becomes an unlinked item in Sealed", () => {
    const collection = emptyCollection()
    const result = applyEmailImport(collection, order({ items: [{ name: "Mystery Vault Tin", quantity: 1, costEach: 20 }] }), options)
    expect(result.status).toBe("added")
    expect(collection.items[0]).toMatchObject({ name: "Mystery Vault Tin", cardId: "", livePrice: false })
    expect(result.message).toMatch(/not linked/)
  })

  test("a confident catalog match uses the catalog name and card id", () => {
    const collection = emptyCollection()
    const result = applyEmailImport(collection, order(), options)
    expect(result.lines[0].linked).toBe(true)
    expect(collection.items[0]).toMatchObject({ name: "151 Elite Trainer Box", cardId: "tcgplayer-1.503313" })
  })

  test("a manual purchase stays when email adds another lot", () => {
    const collection = emptyCollection()
    addPortfolio(collection, { name: "Sealed", description: "", parentId: null }, "sealed", now)
    sealedItem(collection, "etb", "sealed")
    addPurchase(collection, "etb", { date: "2026-12-01", quantity: 1, price: 70, note: "Show" }, now)
    applyEmailImport(collection, order(), options)
    expect(collection.items[0].purchases.map((purchase) => purchase.note).sort()).toEqual(["", "Pokémon Center", "Show"])
  })

  test("mixed cart skips towels and plush", () => {
    const collection = emptyCollection()
    const result = applyEmailImport(
      collection,
      order({
        retailer: "Target",
        items: [
          { name: "Pokemon TCG 151 Elite Trainer Box", quantity: 1, costEach: 54.43 },
          { name: "Bounty Paper Towels", quantity: 1, costEach: 20.67 },
          { name: "Pikachu Plush", quantity: 1, costEach: 24.99 },
        ],
      }),
      options
    )
    expect(result.status).toBe("added")
    expect(result.skipped).toHaveLength(2)
    expect(collection.items).toHaveLength(1)
  })

  test("the same order hash twice is a duplicate", () => {
    const collection = emptyCollection()
    applyEmailImport(collection, order(), options)
    const again = applyEmailImport(collection, order(), options)
    expect(again.status).toBe("duplicate")
    expect(collection.items[0].quantity).toBe(1)
  })

  test("poster and binder collections are kept", () => {
    const collection = emptyCollection()
    const result = applyEmailImport(
      collection,
      order({
        items: [
          { name: "151 Poster Collection", quantity: 1, costEach: 40 },
          { name: "151 Binder Collection", quantity: 1, costEach: 30 },
        ],
      }),
      options
    )
    expect(result.status).toBe("added")
    expect(result.skipped).toHaveLength(0)
    expect(collection.items).toHaveLength(2)
  })

  test("a tied catalog match needs review until confirm", () => {
    const collection = emptyCollection()
    const tiedCatalog = {
      groups,
      products: [
        { productId: 1, groupId: 1, name: "151 Binder Collection" },
        { productId: 2, groupId: 1, name: "151 Poster Collection" },
      ],
    }
    const tiedMatch = productMatcher(tiedCatalog, [])
    const payload = order({ items: [{ name: "151 Collection", quantity: 1, costEach: 40 }] })
    const preview = applyEmailImport(collection, payload, { ...options, match: tiedMatch, catalog: tiedCatalog })
    expect(preview.status).toBe("needsReview")
    expect(collection.items).toHaveLength(0)
    const confirmed = applyEmailImport(collection, payload, { ...options, match: tiedMatch, catalog: tiedCatalog, confirm: true })
    expect(confirmed.status).toBe("added")
  })
})
