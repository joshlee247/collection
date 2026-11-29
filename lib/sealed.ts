import type { MarketQuote } from "./types"

// Sealed product comes from TCGplayer's catalog, as published daily by tcgcsv.com.
// A linked sealed item stores "tcgplayer-<groupId>.<productId>" in cardId: prices are
// published per group (set), so the group is needed to look a price up.
const ID = /^tcgplayer-(\d{1,9})\.(\d{1,9})$/

export const sealedId = (groupId: number, productId: number) => `tcgplayer-${groupId}.${productId}`

export function parseSealedId(id: string) {
  const match = ID.exec(id)
  return match ? { groupId: Number(match[1]), productId: Number(match[2]) } : null
}

export const isSealedId = (id: string) => ID.test(id)

export const productImage = (productId: number, size: "200w" | "400w" | "in_1000x1000" = "400w") =>
  `https://tcgplayer-cdn.tcgplayer.com/product/${productId}_${size}.jpg`

export const productUrl = (productId: number) => `https://www.tcgplayer.com/product/${productId}`

// "SV10: Destined Rivals" → "Destined Rivals", "ME: Ascended Heroes" → "Ascended Heroes".
export function setNameOf(group: string) {
  const name = group.replace(/^[A-Z]{1,5}\d{0,3}[a-z]?\d{0,2}:\s*/, "").trim()
  return /miscellaneous/i.test(name) ? "" : name
}

export type TcgProduct = {
  productId: number
  name: string
  groupId: number
  extendedData?: { name: string; value: string }[]
}

// Singles carry a card number (and rarity); sealed product doesn't. Code cards are left out.
export function isSealedProduct(product: TcgProduct) {
  const fields = new Set((product.extendedData ?? []).map((entry) => entry.name))
  return !fields.has("Number") && !fields.has("Rarity") && !/\bcode card\b/i.test(product.name)
}

export type TcgPrice = {
  productId: number
  lowPrice: number | null
  midPrice: number | null
  highPrice: number | null
  marketPrice: number | null
  subTypeName: string
}

export type CatalogGroup = { id: number; name: string; published: string }
export type CatalogProduct = { productId: number; groupId: number; name: string }

export type SealedResult = {
  id: string
  productId: number
  name: string
  setName: string
  sealedType: string
  image: string
  imageLarge: string
  releaseDate: string
  market: number | null
  priceDate?: string
  url: string
}

const TYPES: [RegExp, string][] = [
  [/\bcase\b/i, "Case"],
  [/ultra[- ]premium collection/i, "Ultra Premium Collection"],
  [/elite trainer box/i, "Elite Trainer Box"],
  [/booster box/i, "Booster Box"],
  [/booster bundle/i, "Booster Bundle"],
  [/booster pack|sleeved booster/i, "Booster Pack"],
  [/blister/i, "Blister"],
  [/\btins?\b/i, "Tin"],
  [/collection|premium|box\b/i, "Collection Box"],
]

export function sealedTypeOf(name: string) {
  return TYPES.find(([pattern]) => pattern.test(name))?.[1] ?? "Other"
}

const normalize = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

const ABBREVIATIONS: Record<string, string> = {
  etb: "elite trainer box",
  upc: "ultra premium collection",
  bb: "booster box",
  pc: "pokemon center",
}

const VARIANT_WORDS = ["case", "display", "half", "bundle of", "set of", "pokemon center"]

export function searchCatalog(
  query: string,
  groups: Map<number, CatalogGroup>,
  products: CatalogProduct[],
  limit = 20
) {
  const words = normalize(query)
    .split(" ")
    .filter(Boolean)
    .flatMap((word) => (ABBREVIATIONS[word] ?? word).split(" "))
  if (words.join("").length < 2) return []
  const phrase = words.join(" ")
  const scored: { product: CatalogProduct; score: number; published: string }[] = []
  for (const product of products) {
    const group = groups.get(product.groupId)
    const name = normalize(product.name)
    const haystack = ` ${name} ${normalize(group ? setNameOf(group.name) : "")} `
    if (!words.every((word) => haystack.includes(` ${word}`))) continue
    let score = 0
    if (name.includes(phrase)) score += 4
    if (name.startsWith(words[0])) score += 1
    // Plain products ("Booster Box") before variants ("Booster Box Case", "Half Booster Box", "[Mew]").
    score -= VARIANT_WORDS.filter((word) => name.includes(word) && !phrase.includes(word)).length
    if (/[[(]/.test(product.name)) score -= 0.5
    scored.push({ product, score, published: group?.published ?? "" })
  }
  scored.sort((a, b) => b.score - a.score || b.published.localeCompare(a.published))
  return scored.slice(0, limit).map(({ product }) => product)
}

const money = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) / 100 : null

// Sealed product has a single "Normal" price.
export function pickPrice(prices: TcgPrice[], productId: number) {
  const matches = prices.filter((price) => price.productId === productId)
  return matches.find((price) => price.subTypeName === "Normal") ?? matches[0] ?? null
}

export function sealedQuote(price: TcgPrice, updatedAt: string, now: string): MarketQuote {
  return {
    source: "tcgplayer",
    variant: "normal",
    variants: ["normal"],
    market: money(price.marketPrice),
    low: money(price.lowPrice),
    mid: money(price.midPrice),
    high: money(price.highPrice),
    updatedAt,
    fetchedAt: now,
    url: productUrl(price.productId),
  }
}

export function toSealedResult(product: CatalogProduct, group: CatalogGroup | undefined, price: TcgPrice | null): SealedResult {
  return {
    id: sealedId(product.groupId, product.productId),
    productId: product.productId,
    name: product.name,
    setName: group ? setNameOf(group.name) : "",
    sealedType: sealedTypeOf(product.name),
    image: productImage(product.productId, "200w"),
    imageLarge: productImage(product.productId, "in_1000x1000"),
    releaseDate: group?.published.slice(0, 10) ?? "",
    market: money(price?.marketPrice),
    url: productUrl(product.productId),
  }
}
