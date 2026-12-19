"use server"

import { refresh } from "next/cache"
import { unstable_rethrow } from "next/navigation"
import {
  CollectionError,
  addItem,
  addPortfolio,
  addPurchase,
  combineDuplicates,
  parsePurchaseInput,
  removePurchase,
  sameProduct,
  updatePurchase,
  parseItemInput,
  parsePortfolioInput,
  fileInBinder,
  fileSingles,
  moveCopies,
  movePurchase,
  removeItem,
  removePortfolio,
  restoreItem,
  setQuantity,
  updateItem,
  updatePortfolio,
} from "@/lib/collection"
import { importCollectrSealed, type CollectrProduct } from "@/lib/collectr"
import { validPurchases } from "@/lib/lots"
import { importPurchases, parsePurchases, productMatcher, PurchaseFileError, type PurchaseReport } from "@/lib/purchases"
import { parseSealedId, pickPrice, sealedQuote } from "@/lib/sealed"
import { collectrLink, lastUpdated, pricesForGroups, sealedCatalog } from "@/lib/tcgcsv"
import { getCard, getCards, PricingError } from "@/lib/pokemontcg"
import { applyQuote, quoteFrom, today } from "@/lib/pricing"
import { mutate, readCollection } from "@/lib/store"
import { normalizeSettings } from "@/lib/msrp"
import type { Item, MarketQuote, PricePoint, Purchase, PurchaseSettings } from "@/lib/types"

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string }

async function run<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await work()
    refresh()
    return { ok: true, data }
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof CollectionError || error instanceof PricingError) {
      return { ok: false, error: error.message }
    }
    console.error(error)
    return { ok: false, error: "Something went wrong. Try again." }
  }
}

const now = () => new Date().toISOString()

export async function saveItem(
  formData: FormData
): Promise<ActionResult<{ id: string; name: string; warning: string; merged: boolean }>> {
  const raw = Object.fromEntries(formData)
  const id = typeof raw.id === "string" && raw.id ? raw.id : null
  const linked = typeof raw.cardId === "string" ? raw.cardId : ""
  const sealedLink = raw.kind === "sealed" ? parseSealedId(linked) : null
  let quoteCard: Awaited<ReturnType<typeof getCard>> | null = null
  let sealedQuoteFor: { cardId: string; quote: MarketQuote } | null = null
  let priceWarning = ""
  const failedPrice = "Saved, but the live price couldn't be fetched. It'll update on the next refresh."
  if (sealedLink) {
    try {
      const { date, found } = await pricesForGroups([sealedLink.groupId])
      const price = pickPrice(found.get(sealedLink.groupId) ?? [], sealedLink.productId)
      if (price) sealedQuoteFor = { cardId: linked, quote: sealedQuote(price, date, now()) }
      else priceWarning = failedPrice
    } catch {
      priceWarning = failedPrice
    }
  } else if (linked && raw.kind !== "sealed") {
    try {
      quoteCard = await getCard(linked)
    } catch {
      priceWarning = failedPrice
    }
  }
  return run(() =>
    mutate((collection) => {
      const input = parseItemInput(collection, raw)
      // A product already in that bin shows once: adding it again records another purchase of it.
      const same = id ? undefined : sameProduct(collection, input)
      if (same) {
        if (input.quantity < 1) throw new CollectionError("How many has to be at least 1.")
        const { item } = addPurchase(
          collection,
          same.id,
          { date: input.bought || today(), quantity: input.quantity, price: input.purchasePrice, note: "" },
          now()
        )
        return { id: item.id, name: item.name, warning: "", merged: true }
      }
      const item = id
        ? updateItem(collection, id, input, now())
        : addItem(collection, input, crypto.randomUUID(), now())
      if (quoteCard && item.cardId === quoteCard.id) {
        const quote = quoteFrom(quoteCard, item.priceVariant, now())
        if (quote) applyQuote(item, quote, today())
      }
      if (sealedQuoteFor && item.cardId === sealedQuoteFor.cardId) {
        applyQuote(item, sealedQuoteFor.quote, today())
      }
      return { id: item.id, name: item.name, warning: priceWarning, merged: false }
    })
  )
}

// Sealed prices change once a day, when tcgcsv publishes a build; a set is only fetched again
// when an item's saved quote is older than that build.
async function sealedQuotes(items: Item[]) {
  const linked = items.filter((item) => item.kind === "sealed" && parseSealedId(item.cardId))
  if (linked.length === 0) return { quotes: new Map<string, (stamp: string) => MarketQuote>(), failed: 0, tried: 0 }
  const date = await lastUpdated()
  const due = linked.filter((item) => item.market?.updatedAt !== date)
  const { found, failed } = await pricesForGroups(due.map((item) => parseSealedId(item.cardId)!.groupId))
  const quotes = new Map<string, (stamp: string) => MarketQuote>()
  for (const item of due) {
    const { groupId, productId } = parseSealedId(item.cardId)!
    const price = pickPrice(found.get(groupId) ?? [], productId)
    if (price) quotes.set(item.cardId, (stamp) => sealedQuote(price, date, stamp))
  }
  return { quotes, failed: failed.length, tried: new Set(due.map((item) => parseSealedId(item.cardId)!.groupId)).size }
}

export async function refreshPrices(): Promise<
  ActionResult<{ updated: number; failed: number; refreshedAt: string }>
> {
  const collection = await readCollection()
  const ids = collection.items.filter((item) => item.cardId && item.kind !== "sealed").map((item) => item.cardId)
  const [cards, sealed] = await Promise.all([
    ids.length ? getCards(ids) : { found: new Map(), failed: [] as string[] },
    sealedQuotes(collection.items).catch(() => null),
  ])
  const hasSealed = collection.items.some((item) => item.kind === "sealed" && parseSealedId(item.cardId))
  const sealedFailed = sealed ? sealed.failed : hasSealed ? 1 : 0
  if (ids.length > 0 && cards.found.size === 0 && (!sealed || sealed.tried === sealed.failed)) {
    return { ok: false, error: "Couldn't reach the pricing sources. Your last prices are kept." }
  }
  return run(() =>
    mutate((latest) => {
      const stamp = now()
      let updated = 0
      for (const item of latest.items) {
        let quote: MarketQuote | null = null
        if (item.kind === "sealed") quote = sealed?.quotes.get(item.cardId)?.(stamp) ?? null
        else {
          const card = cards.found.get(item.cardId)
          quote = card ? quoteFrom(card, item.priceVariant, stamp) : null
        }
        if (!quote) continue
        applyQuote(item, quote, today())
        updated += 1
      }
      latest.pricesRefreshedAt = stamp
      return { updated, failed: cards.failed.length + sealedFailed, refreshedAt: stamp }
    })
  )
}

export async function setItemQuantity(
  id: string,
  quantity: number
): Promise<ActionResult<{ quantity: number }>> {
  return run(() =>
    mutate((collection) => ({
      quantity: setQuantity(collection, id, quantity, now()).quantity,
    }))
  )
}

export async function moveItems(
  moves: { id: string; quantity: number }[],
  destinationId: string
): Promise<ActionResult<{ moved: number; destination: string }>> {
  if (moves.length === 0) return { ok: false, error: "Nothing is selected." }
  return run(() =>
    mutate((collection) => {
      const destination = collection.portfolios.find((portfolio) => portfolio.id === destinationId)
      if (!destination) throw new CollectionError("Choose a portfolio, folder, or bin.")
      let moved = 0
      for (const move of moves) {
        moveCopies(collection, move.id, destinationId, move.quantity, now(), crypto.randomUUID())
        moved += move.quantity
      }
      return { moved, destination: destination.name }
    })
  )
}

export async function movePurchaseTo(
  itemId: string,
  purchaseId: string,
  destinationId: string,
  quantity: number
): Promise<ActionResult<{ moved: number; destination: string }>> {
  return run(() =>
    mutate((collection) => {
      const destination = collection.portfolios.find((portfolio) => portfolio.id === destinationId)
      if (!destination) throw new CollectionError("Choose a portfolio, folder, or bin.")
      movePurchase(collection, String(itemId), String(purchaseId), destinationId, quantity, now(), crypto.randomUUID())
      return { moved: quantity, destination: destination.name }
    })
  )
}

export async function addCardsToBinder(
  binderId: string,
  ids: string[]
): Promise<ActionResult<{ filed: number }>> {
  const unique = [...new Set(ids.map(String))]
  if (unique.length === 0) return { ok: false, error: "Pick a card." }
  return run(() =>
    mutate((collection) => {
      if (unique.length === 1) {
        fileInBinder(collection, binderId, unique[0], now(), crypto.randomUUID())
        return { filed: 1 }
      }
      return { filed: fileSingles(collection, binderId, unique, now()) }
    })
  )
}

export async function deleteItem(id: string): Promise<ActionResult<Item>> {
  return run(() => mutate((collection) => removeItem(collection, id)))
}

export async function deleteItems(ids: string[]): Promise<ActionResult<Item[]>> {
  const unique = [...new Set(ids.map(String))]
  if (unique.length === 0) return { ok: false, error: "Nothing is selected." }
  return run(() => mutate((collection) => unique.map((id) => removeItem(collection, id))))
}

export async function undoDeleteItems(items: Item[]): Promise<ActionResult> {
  return run(() =>
    mutate((collection) => {
      for (const item of items) {
        const input = parseItemInput(collection, { ...item })
        restoreItem(collection, {
          ...input,
          market: validQuote(item.market),
          priceHistory: validHistory(item.priceHistory),
          purchases: restoredPurchases(item),
          id: String(item.id),
          createdAt: String(item.createdAt),
          updatedAt: now(),
        })
      }
      return undefined
    })
  )
}

export async function undoDeleteItem(item: Item): Promise<ActionResult> {
  return run(() =>
    mutate((collection) => {
      const input = parseItemInput(collection, { ...item })
      restoreItem(collection, {
        ...input,
        market: validQuote(item.market),
        priceHistory: validHistory(item.priceHistory),
        purchases: restoredPurchases(item),
        id: String(item.id),
        createdAt: String(item.createdAt),
        updatedAt: now(),
      })
      return undefined
    })
  )
}

export async function savePortfolio(
  formData: FormData
): Promise<ActionResult<{ id: string; name: string }>> {
  const raw = Object.fromEntries(formData)
  const id = typeof raw.id === "string" && raw.id ? raw.id : null
  return run(() =>
    mutate((collection) => {
      const input = parsePortfolioInput(collection, raw, id ?? undefined)
      const portfolio = id
        ? updatePortfolio(collection, id, input)
        : addPortfolio(collection, input, crypto.randomUUID().slice(0, 8), now())
      return { id: portfolio.id, name: portfolio.name }
    })
  )
}

export async function deletePortfolio(
  id: string
): Promise<ActionResult<{ parentId: string | null }>> {
  return run(() =>
    mutate((collection) => ({
      parentId: removePortfolio(collection, id).parentId,
    }))
  )
}

function restoredPurchases(item: Item) {
  const purchases = validPurchases(item.purchases)
  return purchases.length
    ? purchases
    : [{ id: "p1", date: String(item.createdAt).slice(0, 10), quantity: Number(item.quantity) || 0, price: null, note: "" }]
}

export async function savePurchase(
  itemId: string,
  purchaseId: string | null,
  raw: Record<string, unknown>
): Promise<ActionResult<{ quantity: number; purchasePrice: number | null }>> {
  return run(() =>
    mutate((collection) => {
      const input = parsePurchaseInput(raw)
      const { item } = purchaseId
        ? updatePurchase(collection, String(itemId), String(purchaseId), input, now())
        : addPurchase(collection, String(itemId), input, now())
      return { quantity: item.quantity, purchasePrice: item.purchasePrice }
    })
  )
}

export async function deletePurchase(itemId: string, purchaseId: string): Promise<ActionResult<Purchase>> {
  return run(() => mutate((collection) => removePurchase(collection, String(itemId), String(purchaseId), now()).purchase))
}

export async function restorePurchase(itemId: string, purchase: Purchase): Promise<ActionResult> {
  return run(() =>
    mutate((collection) => {
      const [valid] = validPurchases([purchase])
      if (!valid) throw new CollectionError("That purchase can't be restored.")
      addPurchase(collection, String(itemId), { date: valid.date, quantity: valid.quantity, price: valid.price, note: valid.note }, now())
      return undefined
    })
  )
}

// Folds products listed more than once in the same bin into one item each.
export async function combineDuplicateItems(): Promise<ActionResult<{ name: string; rows: number }[]>> {
  return run(() => mutate((collection) => combineDuplicates(collection, now())))
}

function validQuote(value: unknown): MarketQuote | null {
  const quote = value as MarketQuote | null
  return quote && quote.source === "tcgplayer" && typeof quote.variant === "string" ? quote : null
}

function validHistory(value: unknown): PricePoint[] {
  return Array.isArray(value)
    ? value.filter(
        (point): point is PricePoint =>
          typeof point?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(point.date) && Number.isFinite(point.market)
      )
    : []
}

export async function importFromCollectr(): Promise<
  ActionResult<{ portfolioId: string; added: number; updated: number; skipped: number }>
> {
  const { default: products } = await import("@/imports/collectr-sealed.json")
  const result = await run(() =>
    mutate((collection) =>
      importCollectrSealed(collection, products as CollectrProduct[], {
        portfolioName: "Sealed",
        now: now(),
        linkTo: collectrLink,
      })
    )
  )
  if (result.ok) await refreshPrices()
  return result
}

// What was paid for sealed product, from a spreadsheet of purchases (see lib/purchases.ts).
// `apply: false` reports what importing it would do without changing anything.
export async function importPurchaseFile(
  formData: FormData,
  apply: boolean
): Promise<ActionResult<PurchaseReport>> {
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a CSV file first." }
  if (file.size > 2_000_000) return { ok: false, error: "That file is too big for a purchase list." }
  let rows
  try {
    rows = parsePurchases(await file.text())
  } catch (error) {
    if (error instanceof PurchaseFileError) return { ok: false, error: error.message }
    throw error
  }
  if (rows.length === 0) return { ok: false, error: "There are no purchases under the header row." }
  const { default: products } = await import("@/imports/collectr-sealed.json")
  const catalog = sealedCatalog()
  const options = {
    match: productMatcher(catalog, products as CollectrProduct[]),
    market: (id: number) => catalog.market.get(id) ?? null,
    now: now(),
  }
  if (!apply) {
    const collection = structuredClone(await readCollection())
    return { ok: true, data: importPurchases(collection, rows, options) }
  }
  const result = await run(() => mutate((collection) => importPurchases(collection, rows, options)))
  if (result.ok) await refreshPrices()
  return result
}

export async function savePurchaseSettings(input: {
  taxRate: number | null
  msrp: Record<string, number | null>
}): Promise<ActionResult<PurchaseSettings>> {
  return run(() =>
    mutate((collection) => {
      collection.settings = normalizeSettings({ taxRate: input.taxRate ?? 0, msrp: input.msrp })
      return collection.settings
    })
  )
}
