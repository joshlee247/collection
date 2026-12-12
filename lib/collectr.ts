import { addItem, addPortfolio } from "./collection"
import type { Collection, Item } from "./types"

export type CollectrProduct = {
  product_id: string
  product_name: string
  catalog_group: string
  image_url: string
  quantity: string
  market_price: string
  card_condition?: string
  is_card?: boolean
}

const TYPES: [RegExp, string][] = [
  [/ultra[- ]premium collection/i, "Ultra Premium Collection"],
  [/elite trainer box/i, "Elite Trainer Box"],
  [/booster box/i, "Booster Box"],
  [/booster bundle/i, "Booster Bundle"],
  [/booster pack/i, "Booster Pack"],
  [/collection/i, "Collection Box"],
  [/\btins?\b/i, "Tin"],
  [/blister/i, "Blister"],
  [/\bcase\b/i, "Case"],
]

export function sealedTypeOf(name: string) {
  return TYPES.find(([pattern]) => pattern.test(name))?.[1] ?? "Other"
}

export function setNameOf(group: string) {
  const name = group.replace(/^(SV|SWSH|SM|XY|ME):\s*/i, "").trim()
  return /miscellaneous/i.test(name) ? "" : name
}

const money = (value: string) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.round(number * 100) / 100 : null
}

// The top-level portfolio imported sealed product goes into (made if it isn't there yet).
export function sealedPortfolio(collection: Collection, name: string, now: string) {
  return (
    collection.portfolios.find((p) => p.parentId === null && p.name.toLowerCase() === name.toLowerCase()) ??
    addPortfolio(
      collection,
      { name, description: "Imported from Collectr", parentId: null },
      collection.portfolios.some((p) => p.id === "sealed") ? "sealed-collectr" : "sealed",
      now
    )
  )
}

// Items keep a stable id per Collectr product, so importing again updates them instead of duplicating.
export function importCollectrSealed(
  collection: Collection,
  products: CollectrProduct[],
  {
    portfolioName,
    now,
    linkTo = () => "",
  }: { portfolioName: string; now: string; linkTo?: (productId: number) => string }
) {
  const portfolio = sealedPortfolio(collection, portfolioName, now)
  let added = 0
  let updated = 0
  let skipped = 0
  for (const product of products.filter((p) => !p.is_card)) {
    const id = `collectr-${product.product_id}`
    // Once its purchases are imported (one item per purchase), those are the record of it.
    if (collection.items.some((item) => item.id.startsWith(`${id}@`))) {
      skipped += 1
      continue
    }
    const fields = {
      quantity: Math.max(0, Math.floor(Number(product.quantity) || 0)),
      marketValue: money(product.market_price),
      imageUrl: product.image_url,
    }
    // Collectr's product ids are TCGplayer's, so imported product can follow live prices.
    const cardId = linkTo(Number(product.product_id))
    const link = cardId ? { cardId, priceVariant: "normal", livePrice: true } : {}
    const existing = collection.items.find((item) => item.id === id)
    if (existing) {
      Object.assign(existing, fields, existing.cardId ? {} : link, { updatedAt: now })
      updated += 1
      continue
    }
    const item: Omit<Item, "id" | "createdAt" | "updatedAt" | "market" | "priceHistory"> = {
      portfolioId: portfolio.id,
      kind: "sealed",
      name: product.product_name.trim(),
      set: setNameOf(product.catalog_group),
      number: "",
      language: "English",
      condition: "",
      grader: "",
      grade: "",
      certNumber: "",
      sealedType: sealedTypeOf(product.product_name),
      purchasePrice: null,
      notes: `Imported from Collectr on ${now.slice(0, 10)} at $${Number(product.market_price).toFixed(2)} each.`,
      cardId: "",
      priceVariant: "",
      livePrice: false,
      ...fields,
      ...link,
    }
    addItem(collection, item, id, now)
    added += 1
  }
  return { portfolioId: portfolio.id, added, updated, skipped }
}
