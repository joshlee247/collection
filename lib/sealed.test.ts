// @vitest-environment node
import { describe, expect, test } from "vitest"
import { addPortfolio, emptyCollection, parseItemInput } from "./collection"
import { importCollectrSealed } from "./collectr"
import { applyQuote, followsMarket } from "./pricing"
import {
  isSealedProduct,
  parseSealedId,
  pickPrice,
  sealedId,
  sealedQuote,
  sealedTypeOf,
  searchCatalog,
  setNameOf,
  type CatalogGroup,
} from "./sealed"
import { findSealedProduct, searchSealed } from "./tcgcsv"

const groups = new Map<number, CatalogGroup>([
  [24269, { id: 24269, name: "SV10: Destined Rivals", published: "2025-05-30" }],
  [23237, { id: 23237, name: "SV: Scarlet & Violet 151", published: "2023-09-22" }],
])
const products = [
  { productId: 624679, groupId: 24269, name: "Destined Rivals Booster Box" },
  { productId: 624678, groupId: 24269, name: "Destined Rivals Booster Box Case" },
  { productId: 624676, groupId: 24269, name: "Destined Rivals Elite Trainer Box" },
  { productId: 503313, groupId: 23237, name: "151 Elite Trainer Box" },
]

describe("sealed catalog", () => {
  test("ids carry the set and the product", () => {
    expect(sealedId(24269, 624679)).toBe("tcgplayer-24269.624679")
    expect(parseSealedId("tcgplayer-24269.624679")).toEqual({ groupId: 24269, productId: 624679 })
    expect(parseSealedId("sv3pt5-205")).toBeNull()
  })

  test("singles and code cards aren't sealed", () => {
    expect(isSealedProduct({ productId: 1, groupId: 1, name: "Mew ex", extendedData: [{ name: "Number", value: "205" }] })).toBe(false)
    expect(isSealedProduct({ productId: 2, groupId: 1, name: "Code Card - 151 Booster Pack" })).toBe(false)
    expect(isSealedProduct({ productId: 3, groupId: 1, name: "151 Booster Bundle", extendedData: [{ name: "UPC", value: "1" }] })).toBe(true)
  })

  test("set names and product types come from TCGplayer's names", () => {
    expect(setNameOf("SV10: Destined Rivals")).toBe("Destined Rivals")
    expect(setNameOf("ME: Ascended Heroes")).toBe("Ascended Heroes")
    expect(setNameOf("Base Set")).toBe("Base Set")
    expect(sealedTypeOf("Destined Rivals Booster Box Case")).toBe("Case")
    expect(sealedTypeOf("151 Ultra-Premium Collection")).toBe("Ultra Premium Collection")
    expect(sealedTypeOf("Paldea Evolved 3 Pack Blister [Tinkatink]")).toBe("Blister")
  })

  test("search matches every word, understands etb, and puts the plain product first", () => {
    expect(searchCatalog("destined booster box", groups, products).map((p) => p.productId)).toEqual([624679, 624678])
    expect(searchCatalog("151 etb", groups, products).map((p) => p.productId)).toEqual([503313])
    expect(searchCatalog("etb", groups, products).map((p) => p.productId)).toEqual([624676, 503313])
    expect(searchCatalog("x", groups, products)).toEqual([])
  })

  test("the bundled snapshot is searchable", () => {
    const results = searchSealed("destined rivals booster box")
    expect(results[0]).toMatchObject({ productId: 624679, setName: "Destined Rivals", sealedType: "Booster Box" })
    expect(results[0].image).toContain("624679")
    expect(findSealedProduct(624679)?.product.groupId).toBe(24269)
  })
})

describe("linked sealed items", () => {
  const collection = emptyCollection()
  addPortfolio(collection, { name: "Sealed", description: "", parentId: null }, "sealed", "2026-11-29")

  test("a sealed item keeps a product link and can follow its price", () => {
    const input = parseItemInput(collection, {
      kind: "sealed",
      name: "Destined Rivals Booster Box",
      portfolioId: "sealed",
      cardId: "tcgplayer-24269.624679",
      livePrice: "on",
    })
    expect(input).toMatchObject({ cardId: "tcgplayer-24269.624679", priceVariant: "normal", livePrice: true })
    expect(followsMarket(input)).toBe(true)
  })

  test("links don't cross between cards and sealed product", () => {
    const base = { name: "x", portfolioId: "sealed", livePrice: "on" }
    expect(parseItemInput(collection, { ...base, kind: "sealed", cardId: "sv3pt5-205" }).cardId).toBe("")
    expect(parseItemInput(collection, { ...base, kind: "card", cardId: "tcgplayer-1.2" }).cardId).toBe("")
  })

  test("a quote sets the market value and the day's history", () => {
    const price = { productId: 624679, lowPrice: 384.95, midPrice: 500, highPrice: 8498, marketPrice: 397.64, subTypeName: "Normal" }
    expect(pickPrice([price], 624679)).toBe(price)
    const input = parseItemInput(collection, { kind: "sealed", name: "x", portfolioId: "sealed", cardId: "tcgplayer-24269.624679", livePrice: "on" })
    const item = { ...input, id: "a", createdAt: "", updatedAt: "", market: null, priceHistory: [], purchases: [] }
    applyQuote(item, sealedQuote(price, "2026-11-29", "2026-11-29T10:00:00Z"), "2026-11-29")
    expect(item.marketValue).toBe(397.64)
    expect(item.market).toMatchObject({ variant: "normal", high: 8498, url: "https://www.tcgplayer.com/product/624679" })
    expect(item.priceHistory).toEqual([{ date: "2026-11-29", market: 397.64 }])
  })

  test("Collectr imports link to the same TCGplayer product", () => {
    const c = emptyCollection()
    const product = { product_id: "624679", product_name: "Destined Rivals Booster Box", catalog_group: "Destined Rivals", image_url: "https://x/y.png", quantity: "2", market_price: "390" }
    importCollectrSealed(c, [product], { portfolioName: "Sealed", now: "2026-11-29", linkTo: (id) => sealedId(24269, id) })
    expect(c.items[0]).toMatchObject({ cardId: "tcgplayer-24269.624679", livePrice: true, quantity: 2 })
  })
})
