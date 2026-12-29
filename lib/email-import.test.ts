// @vitest-environment node
import { describe, expect, test } from "vitest"
import { addItem, addPortfolio, addPurchase, emptyCollection, parseItemInput } from "./collection"
import { pokemonCenterEtb, targetMixedCart } from "./email-fixtures"
import { applyEmailImport } from "./email-import"
import { parseEmailOrder } from "./email-parse"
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

function orderOf(fixture: typeof pokemonCenterEtb) {
  const parsed = parseEmailOrder(fixture)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.order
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
  test("M1: an existing linked product gets another purchase and stays one row", () => {
    const collection = emptyCollection()
    addPortfolio(collection, { name: "Sealed", description: "", parentId: null }, "sealed", now)
    sealedItem(collection, "etb", "sealed")
    const result = applyEmailImport(collection, orderOf(pokemonCenterEtb), options)
    expect(result.status).toBe("added")
    expect(collection.items).toHaveLength(1)
    expect(collection.items[0].quantity).toBe(2)
    expect(collection.items[0].portfolioId).toBe("sealed")
    expect(collection.items[0].purchases.at(-1)).toMatchObject({ quantity: 1, price: 65.62, note: "Pokémon Center order PC-TEST-1001" })
  })

  test("M2: the same product in Sealed and Simi lands on the Sealed holding", () => {
    const collection = emptyCollection()
    addPortfolio(collection, { name: "Sealed", description: "", parentId: null }, "sealed", now)
    addPortfolio(collection, { name: "Simi", description: "", parentId: "sealed" }, "simi", now)
    sealedItem(collection, "home", "sealed")
    sealedItem(collection, "away", "simi")
    applyEmailImport(collection, orderOf(pokemonCenterEtb), options)
    expect(collection.items.find((item) => item.id === "home")?.quantity).toBe(2)
    expect(collection.items.find((item) => item.id === "away")?.quantity).toBe(1)
  })

  test("M3: an unknown sealed name becomes an unlinked item in Sealed", () => {
    const collection = emptyCollection()
    const fixture = {
      ...pokemonCenterEtb,
      text: pokemonCenterEtb.text.replaceAll("151 Elite Trainer Box", "Mystery Vault Tin"),
    }
    const result = applyEmailImport(collection, orderOf(fixture), options)
    expect(result.status).toBe("added")
    expect(collection.items[0]).toMatchObject({ name: "Mystery Vault Tin", cardId: "", livePrice: false })
    expect(collection.portfolios[0].name).toBe("Sealed")
    expect(result.message).toMatch(/not linked/)
  })

  test("M4: a confident catalog match uses the catalog name and card id", () => {
    const collection = emptyCollection()
    const result = applyEmailImport(collection, orderOf(pokemonCenterEtb), options)
    expect(result.lines[0].linked).toBe(true)
    expect(collection.items[0]).toMatchObject({ name: "151 Elite Trainer Box", cardId: "tcgplayer-1.503313" })
  })

  test("M6: a manual purchase stays when email adds another lot", () => {
    const collection = emptyCollection()
    addPortfolio(collection, { name: "Sealed", description: "", parentId: null }, "sealed", now)
    sealedItem(collection, "etb", "sealed")
    addPurchase(collection, "etb", { date: "2026-12-01", quantity: 1, price: 70, note: "Show" }, now)
    applyEmailImport(collection, orderOf(pokemonCenterEtb), options)
    expect(collection.items[0].purchases.map((purchase) => purchase.note).sort()).toEqual(["", "Pokémon Center order PC-TEST-1001", "Show"])
  })

  test("P4: mixed cart reports the skipped towels", () => {
    const collection = emptyCollection()
    const result = applyEmailImport(collection, orderOf(targetMixedCart), options)
    expect(result.status).toBe("added")
    expect(result.skipped).toHaveLength(1)
    expect(collection.items).toHaveLength(1)
  })

  test("P14: the same order twice is a duplicate", () => {
    const collection = emptyCollection()
    applyEmailImport(collection, orderOf(pokemonCenterEtb), options)
    const again = applyEmailImport(collection, orderOf(pokemonCenterEtb), options)
    expect(again.status).toBe("duplicate")
    expect(collection.items[0].quantity).toBe(1)
  })

  test("needsReview writes nothing until confirm", () => {
    const collection = emptyCollection()
    const parsed = parseEmailOrder({
      ...pokemonCenterEtb,
      text: pokemonCenterEtb.text.replace("Price: $59.99", "Qty: 1"),
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    const preview = applyEmailImport(collection, parsed.order, options)
    expect(preview.status).toBe("needsReview")
    expect(collection.items).toHaveLength(0)
    const confirmed = applyEmailImport(collection, parsed.order, { ...options, confirm: true })
    expect(confirmed.status).toBe("added")
    expect(collection.items).toHaveLength(1)
  })
})
