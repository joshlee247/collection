import { binderFromRaw } from "./binder"
import { changeCount, costOf, nextPurchaseId, syncPurchases, withPurchases } from "./lots"
import { normalizeSettings } from "./msrp"
import { isSealedId } from "./sealed"
import {
  CONDITIONS,
  GRADERS,
  ITEM_KINDS,
  SEALED_TYPES,
  type Collection,
  type Item,
  type ItemInput,
  type ItemKind,
  type Portfolio,
  type PortfolioSummary,
  type Purchase,
  type Totals,
  type TreeNode,
} from "./types"

export class CollectionError extends Error {}

export function emptyCollection(): Collection {
  return { portfolios: [], items: [], pricesRefreshedAt: null, settings: normalizeSettings(null), emailImports: [] }
}

// Collections saved before live prices existed lack the pricing fields.
export function normalizeCollection(raw: Partial<Collection>): Collection {
  return keepBindersToSingles({
    portfolios: (Array.isArray(raw.portfolios) ? raw.portfolios : []).map((portfolio) => {
      const binder = normalizeStoredBinder(portfolio.binder)
      return binder ? { ...portfolio, binder } : { ...portfolio, binder: undefined }
    }),
    items: (Array.isArray(raw.items) ? raw.items : []).map((item) =>
      withPurchases({
        ...item,
        cardId: item.cardId ?? "",
        priceVariant: item.priceVariant ?? "",
        livePrice: item.livePrice ?? Boolean(item.cardId),
        market: item.market ?? null,
        priceHistory: Array.isArray(item.priceHistory) ? item.priceHistory : [],
      })
    ),
    pricesRefreshedAt: raw.pricesRefreshedAt ?? null,
    settings: normalizeSettings(raw.settings),
    emailImports: validEmailImports(raw.emailImports),
  })
}

function validEmailImports(value: unknown): Collection["emailImports"] {
  if (!Array.isArray(value)) return []
  return value
    .filter((row) => row && typeof row.id === "string" && row.id && typeof row.retailer === "string")
    .map((row) => ({
      id: String(row.id).slice(0, 120),
      retailer: String(row.retailer).slice(0, 40),
      orderHash: String(row.orderHash ?? "").slice(0, 64),
      orderedOn: String(row.orderedOn ?? "").slice(0, 10),
      createdAt: String(row.createdAt ?? ""),
      itemIds: Array.isArray(row.itemIds) ? row.itemIds.map(String).slice(0, 40) : [],
      shipping: typeof row.shipping === "number" ? row.shipping : null,
      tax: typeof row.tax === "number" ? row.tax : null,
      subject: String(row.subject ?? "").slice(0, 160),
      productCount: Number(row.productCount) || 0,
      cost: Number(row.cost) || 0,
      names: Array.isArray(row.names) ? row.names.map(String).slice(0, 40) : [],
    }))
    .slice(-50)
}

// Binders hold raw cards only: a slab doesn't fit a pocket and sealed product sits on the shelf.
export const BINDER_ONLY_SINGLES = "Graded cards and sealed product can't go in a binder. Binders hold raw singles only."

export function fitsBinder(kind: Item["kind"]) {
  return kind === "card"
}

function assertFits(collection: Collection, kind: Item["kind"], portfolioId: string) {
  const place = collection.portfolios.find((portfolio) => portfolio.id === portfolioId)
  if (place?.binder && !fitsBinder(kind)) throw new CollectionError(BINDER_ONLY_SINGLES)
}

// Anything graded or sealed that was filed in a binder before that rule moves out to the place
// the binder sits in, and leaves its pocket.
function keepBindersToSingles(collection: Collection): Collection {
  const byId = new Map(collection.portfolios.map((portfolio) => [portfolio.id, portfolio]))
  for (const item of collection.items) {
    const binder = byId.get(item.portfolioId)
    if (!binder?.binder || fitsBinder(item.kind)) continue
    let home = binder.parentId ? byId.get(binder.parentId) : undefined
    while (home?.binder) home = home.parentId ? byId.get(home.parentId) : undefined
    binder.binder = { ...binder.binder, slots: binder.binder.slots.filter((slot) => slot !== item.id) }
    if (home) item.portfolioId = home.id
  }
  return collection
}

export function descendantIds(collection: Collection, id: string): string[] {
  const result: string[] = []
  const queue = [id]
  while (queue.length) {
    const current = queue.shift()!
    for (const portfolio of collection.portfolios) {
      if (portfolio.parentId === current) {
        result.push(portfolio.id)
        queue.push(portfolio.id)
      }
    }
  }
  return result
}

export function ancestors(collection: Collection, id: string): Portfolio[] {
  const chain: Portfolio[] = []
  const seen = new Set<string>()
  let current = collection.portfolios.find((p) => p.id === id)
  while (current?.parentId && !seen.has(current.parentId)) {
    seen.add(current.parentId)
    current = collection.portfolios.find((p) => p.id === current!.parentId)
    if (current) chain.unshift(current)
  }
  return chain
}

export function totalsOf(items: Item[]): Totals {
  const byKind: Record<ItemKind, number> = { card: 0, graded: 0, sealed: 0 }
  let count = 0
  let cost = 0
  let value = 0
  for (const item of items) {
    count += item.quantity
    byKind[item.kind] += item.quantity
    cost += costOf(item)
    value += (item.marketValue ?? item.purchasePrice ?? 0) * item.quantity
  }
  return { count, cost, value, byKind }
}

export function itemsWithin(
  collection: Collection,
  id: string,
  { deep }: { deep: boolean }
): Item[] {
  const ids = new Set([id, ...(deep ? descendantIds(collection, id) : [])])
  return collection.items.filter((item) => ids.has(item.portfolioId))
}

export function summarize(
  collection: Collection,
  portfolio: Portfolio
): PortfolioSummary {
  return {
    ...portfolio,
    totals: totalsOf(itemsWithin(collection, portfolio.id, { deep: true })),
    childCount: collection.portfolios.filter((p) => p.parentId === portfolio.id)
      .length,
  }
}

export function childrenOf(
  collection: Collection,
  parentId: string | null
): Portfolio[] {
  return collection.portfolios
    .filter((p) => p.parentId === parentId)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
}

export function buildTree(
  collection: Collection,
  parentId: string | null = null
): TreeNode[] {
  return childrenOf(collection, parentId).map((portfolio) => ({
    id: portfolio.id,
    name: portfolio.name,
    count: totalsOf(itemsWithin(collection, portfolio.id, { deep: true }))
      .count,
    children: buildTree(collection, portfolio.id),
  }))
}

export function portfolioPath(collection: Collection, id: string): string {
  return [...ancestors(collection, id), collection.portfolios.find((p) => p.id === id)]
    .filter(Boolean)
    .map((p) => p!.name)
    .join(" / ")
}

function text(value: unknown, max = 200): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function money(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) return null
  return Math.round(number * 100) / 100
}

function oneOf<T extends readonly string[]>(
  list: T,
  value: unknown,
  fallback: string
): string {
  const candidate = text(value)
  return (list as readonly string[]).includes(candidate) ? candidate : fallback
}

export function parseItemInput(
  collection: Collection,
  raw: Record<string, unknown>
): ItemInput {
  const kind = (ITEM_KINDS as readonly string[]).includes(String(raw.kind))
    ? (raw.kind as ItemKind)
    : "card"
  const name = text(raw.name)
  if (!name) throw new CollectionError("Give the item a name.")
  const portfolioId = text(raw.portfolioId)
  if (!collection.portfolios.some((p) => p.id === portfolioId)) {
    throw new CollectionError("Choose where the item is stored.")
  }
  const quantity = Math.floor(Number(raw.quantity ?? 1))
  return {
    portfolioId,
    kind,
    name,
    set: text(raw.set),
    number: text(raw.number, 40),
    language: text(raw.language, 40) || "English",
    quantity: Number.isFinite(quantity) ? Math.min(Math.max(quantity, 0), 99999) : 1,
    condition: kind === "card" ? oneOf(CONDITIONS, raw.condition, "Near Mint") : "",
    grader: kind === "graded" ? oneOf(GRADERS, raw.grader, "PSA") : "",
    grade: kind === "graded" ? text(raw.grade, 20) : "",
    certNumber: kind === "graded" ? text(raw.certNumber, 60) : "",
    sealedType:
      kind === "sealed" ? oneOf(SEALED_TYPES, raw.sealedType, "Booster Box") : "",
    purchasePrice: money(raw.purchasePrice),
    marketValue: money(raw.marketValue),
    imageUrl: /^(https?:\/\/|\/(?!\/))\S+$/.test(text(raw.imageUrl, 1000))
      ? text(raw.imageUrl, 1000)
      : "",
    notes: text(raw.notes, 2000),
    cardId: linkedId(kind, raw.cardId),
    priceVariant:
      kind === "sealed"
        ? linkedId(kind, raw.cardId) && "normal"
        : text(raw.priceVariant, 40).replace(/[^\w]/g, ""),
    livePrice: kind !== "graded" && Boolean(linkedId(kind, raw.cardId)) && truthy(raw.livePrice),
    ...(raw.bought === undefined ? {} : { bought: day(raw.bought) }),
  }
}

// A purchase date: YYYY-MM-DD, or "" when it isn't known or isn't a real date.
function day(value: unknown): string {
  const candidate = text(value, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(candidate) && !Number.isNaN(Date.parse(candidate)) ? candidate : ""
}

// Cards link to a Pokémon TCG API id ("sv3pt5-205"), sealed product to a TCGplayer product.
function linkedId(kind: ItemKind, value: unknown) {
  const id = text(value, 60)
  if (kind === "sealed") return isSealedId(id) ? id : ""
  return /^[a-z0-9.]+-[a-z0-9.]+$/i.test(id) && !isSealedId(id) ? id : ""
}

function truthy(value: unknown) {
  return value === true || value === "on" || value === "true"
}

export function addItem(
  collection: Collection,
  { bought, ...input }: ItemInput,
  id: string,
  now: string
): Item {
  assertFits(collection, input.kind, input.portfolioId)
  const purchase: Purchase = {
    id: "p1",
    date: bought || now.slice(0, 10),
    quantity: input.quantity,
    price: input.purchasePrice,
    note: "",
  }
  const item: Item = { ...input, market: null, priceHistory: [], purchases: [purchase], id, createdAt: now, updatedAt: now }
  collection.items.push(syncPurchases(item))
  return item
}

export function updateItem(
  collection: Collection,
  id: string,
  input: ItemInput,
  now: string
): Item {
  const item = findItem(collection, id)
  assertFits(collection, input.kind, input.portfolioId)
  if (item.cardId !== input.cardId) {
    item.market = null
    item.priceHistory = []
  }
  const { bought, quantity, purchasePrice, portfolioId, ...details } = input
  const previousPortfolio = item.portfolioId
  Object.assign(item, details, { updatedAt: now })
  // With one purchase the form edits it; with more, they're changed one by one on the card.
  if (item.purchases.length === 1) {
    Object.assign(item.purchases[0], { quantity, price: purchasePrice }, bought === undefined ? {} : { date: bought })
  }
  syncPurchases(item)
  if (portfolioId === previousPortfolio) return item
  return moveCopies(collection, item.id, portfolioId, item.quantity, now, `${item.id}-moved`)
}

export function setQuantity(
  collection: Collection,
  id: string,
  quantity: number,
  now: string
): Item {
  const item = findItem(collection, id)
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new CollectionError("Quantity must be a whole number.")
  }
  changeCount(item, quantity, now.slice(0, 10))
  item.updatedAt = now
  return item
}

// Pulls copies off the newest purchases first, the same order a sale uses.
function takeCopies(item: Item, quantity: number): Purchase[] {
  let left = quantity
  const taken: Purchase[] = []
  for (let i = item.purchases.length - 1; i >= 0 && left > 0; i--) {
    const lot = item.purchases[i]
    const count = Math.min(lot.quantity, left)
    if (count <= 0) continue
    taken.unshift({ ...lot, quantity: count })
    lot.quantity -= count
    left -= count
  }
  const held = item.purchases.filter((purchase) => purchase.quantity > 0)
  item.purchases = held.length ? held : item.purchases.slice(0, 1)
  return taken
}

function placeOf(collection: Collection, source: Item, portfolioId: string) {
  const key = productKey({ ...source, portfolioId })
  if (key === null) return undefined
  return collection.items.find((item) => item.id !== source.id && productKey(item) === key)
}

// Moves copies into another portfolio, folder, or bin. A whole row just changes place, or
// folds into the same product already stored there. A partial stack splits its newest
// purchases onto a new row, or onto that same product.
export function moveCopies(
  collection: Collection,
  itemId: string,
  destinationId: string,
  quantity: number,
  now: string,
  newId: string
): Item {
  const source = findItem(collection, itemId)
  if (!collection.portfolios.some((portfolio) => portfolio.id === destinationId)) {
    throw new CollectionError("Choose a portfolio, folder, or bin.")
  }
  if (source.portfolioId === destinationId) throw new CollectionError("It's already stored there.")
  assertFits(collection, source.kind, destinationId)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > source.quantity) {
    throw new CollectionError("Choose how many copies to move.")
  }
  if (quantity === source.quantity) {
    const existing = placeOf(collection, source, destinationId)
    if (existing) return mergeInto(collection, existing, source, now)
    source.portfolioId = destinationId
    source.updatedAt = now
    return source
  }
  const taken = takeCopies(source, quantity).map((purchase, index) => ({ ...purchase, id: `p${index + 1}` }))
  source.updatedAt = now
  syncPurchases(source)
  const existing = placeOf(collection, source, destinationId)
  if (existing) {
    for (const purchase of taken) existing.purchases.push({ ...purchase, id: nextPurchaseId(existing) })
    existing.updatedAt = now
    return syncPurchases(existing)
  }
  const created: Item = {
    ...source,
    id: newId,
    portfolioId: destinationId,
    purchases: taken,
    createdAt: now,
    updatedAt: now,
  }
  collection.items.push(created)
  return syncPurchases(created)
}

// Moves one purchase, or some of its copies, without touching the product's other lots.
// The date, price, and note stay with those copies. Grade and condition stay with the product.
export function movePurchase(
  collection: Collection,
  itemId: string,
  purchaseId: string,
  destinationId: string,
  quantity: number,
  now: string,
  newId: string
): Item {
  const source = findItem(collection, itemId)
  if (!collection.portfolios.some((portfolio) => portfolio.id === destinationId)) {
    throw new CollectionError("Choose a portfolio, folder, or bin.")
  }
  if (source.portfolioId === destinationId) throw new CollectionError("It's already stored there.")
  assertFits(collection, source.kind, destinationId)
  const purchase = source.purchases.find((entry) => entry.id === purchaseId && entry.quantity > 0)
  if (!purchase) throw new CollectionError("That purchase no longer exists.")
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > purchase.quantity) {
    throw new CollectionError("Choose how many copies to move.")
  }
  const held = source.purchases.filter((entry) => entry.quantity > 0)
  if (quantity === source.quantity && held.length === 1) {
    return moveCopies(collection, itemId, destinationId, quantity, now, newId)
  }
  const lot: Purchase = {
    id: purchase.id,
    date: purchase.date,
    quantity,
    price: purchase.price,
    note: purchase.note,
  }
  purchase.quantity -= quantity
  source.purchases = source.purchases.filter((entry) => entry.quantity > 0)
  source.updatedAt = now
  syncPurchases(source)
  const existing = placeOf(collection, source, destinationId)
  if (existing) {
    existing.purchases.push({ ...lot, id: nextPurchaseId(existing) })
    existing.updatedAt = now
    return syncPurchases(existing)
  }
  const created: Item = {
    ...source,
    id: newId,
    portfolioId: destinationId,
    purchases: [lot],
    createdAt: now,
    updatedAt: now,
  }
  collection.items.push(created)
  return syncPurchases(created)
}

// --- Purchases -----------------------------------------------------------------------------------

// What makes two items the same product in a bin, so adding it again adds a purchase instead of a
// second row. Slabs are each their own; cards also have to match in condition, variant and language.
export function productKey(item: Pick<Item, "portfolioId" | "kind" | "name" | "set" | "number" | "cardId" | "priceVariant" | "condition" | "language">) {
  const n = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim()
  if (item.kind === "graded") return null
  const product = item.cardId ? [item.cardId] : [n(item.name), n(item.set), n(item.number)]
  const card = item.kind === "card" ? [item.priceVariant, item.condition, n(item.language || "English")] : []
  return [item.portfolioId, item.kind, ...product, ...card].join("|")
}

export function sameProduct(collection: Collection, input: ItemInput): Item | undefined {
  const key = productKey(input)
  return key === null ? undefined : collection.items.find((item) => productKey(item) === key)
}

export type PurchaseInput = Pick<Purchase, "date" | "quantity" | "price" | "note">

export function parsePurchaseInput(raw: Record<string, unknown>): PurchaseInput {
  const quantity = Math.floor(Number(raw.quantity ?? 1))
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 99999) {
    throw new CollectionError("How many has to be at least 1.")
  }
  return { date: day(raw.date), quantity, price: money(raw.price), note: text(raw.note, 500) }
}

export function addPurchase(collection: Collection, itemId: string, input: PurchaseInput, now: string) {
  const item = findItem(collection, itemId)
  const purchase: Purchase = { id: nextPurchaseId(item), ...input }
  // A product brought back from zero keeps one record: the emptied first purchase gives way.
  item.purchases = item.purchases.filter((p) => p.quantity > 0)
  item.purchases.push(purchase)
  item.updatedAt = now
  syncPurchases(item)
  return { item, purchase }
}

export function updatePurchase(collection: Collection, itemId: string, purchaseId: string, input: PurchaseInput, now: string) {
  const item = findItem(collection, itemId)
  const purchase = item.purchases.find((p) => p.id === purchaseId)
  if (!purchase) throw new CollectionError("That purchase no longer exists.")
  Object.assign(purchase, input)
  item.updatedAt = now
  syncPurchases(item)
  return { item, purchase }
}

export function removePurchase(collection: Collection, itemId: string, purchaseId: string, now: string) {
  const item = findItem(collection, itemId)
  const purchase = item.purchases.find((p) => p.id === purchaseId)
  if (!purchase) throw new CollectionError("That purchase no longer exists.")
  if (item.purchases.length === 1) {
    throw new CollectionError("That's its only purchase. Remove the item instead.")
  }
  item.purchases = item.purchases.filter((p) => p !== purchase)
  item.updatedAt = now
  syncPurchases(item)
  return { item, purchase }
}

// Moves `other`'s purchases (and anything `into` is missing) onto `into`, and drops `other`.
export function mergeInto(collection: Collection, into: Item, other: Item, now: string) {
  for (const purchase of other.purchases) into.purchases.push({ ...purchase, id: nextPurchaseId(into) })
  const held = into.purchases.filter((p) => p.quantity > 0)
  into.purchases = held.length ? held : into.purchases.slice(0, 1)
  if (other.notes && !into.notes.includes(other.notes)) into.notes = [into.notes, other.notes].filter(Boolean).join("\n")
  if (!into.imageUrl) into.imageUrl = other.imageUrl
  if (into.marketValue === null) into.marketValue = other.marketValue
  if (!into.market && other.market) {
    into.market = other.market
    into.priceHistory = other.priceHistory
  }
  if (other.createdAt < into.createdAt) into.createdAt = other.createdAt
  into.updatedAt = now
  collection.items = collection.items.filter((item) => item !== other)
  return syncPurchases(into)
}

// Folds every product listed more than once in the same bin into one item, keeping each purchase.
export function combineDuplicates(collection: Collection, now: string) {
  const seen = new Map<string, Item>()
  const merged: { name: string; rows: number }[] = []
  for (const item of [...collection.items]) {
    const key = productKey(item)
    if (key === null) continue
    const first = seen.get(key)
    if (!first) {
      seen.set(key, item)
      continue
    }
    mergeInto(collection, first, item, now)
    const entry = merged.find((m) => m.name === first.name)
    if (entry) entry.rows += 1
    else merged.push({ name: first.name, rows: 2 })
  }
  return merged
}

export function duplicateCount(collection: Collection) {
  const keys = collection.items.map(productKey).filter((key) => key !== null)
  return keys.length - new Set(keys).size
}

export function removeItem(collection: Collection, id: string): Item {
  const item = findItem(collection, id)
  collection.items = collection.items.filter((i) => i.id !== id)
  return item
}

export function restoreItem(collection: Collection, item: Item): void {
  if (collection.items.some((i) => i.id === item.id)) return
  if (!collection.portfolios.some((p) => p.id === item.portfolioId)) {
    throw new CollectionError("Its portfolio no longer exists.")
  }
  collection.items.push(syncPurchases(item))
}

export function findItem(collection: Collection, id: string): Item {
  const item = collection.items.find((i) => i.id === id)
  if (!item) throw new CollectionError("That item no longer exists.")
  return item
}

export function findPortfolio(collection: Collection, id: string): Portfolio {
  const portfolio = collection.portfolios.find((p) => p.id === id)
  if (!portfolio) throw new CollectionError("That portfolio no longer exists.")
  return portfolio
}

function normalizeStoredBinder(value: unknown) {
  if (value == null) return undefined
  return binderFromRaw({ binder: JSON.stringify(value) }) ?? undefined
}

export function parsePortfolioInput(
  collection: Collection,
  raw: Record<string, unknown>,
  selfId?: string
): Pick<Portfolio, "name" | "description" | "parentId" | "binder"> {
  const name = text(raw.name, 80)
  if (!name) throw new CollectionError("Give the portfolio a name.")
  const parent = text(raw.parentId)
  const parentId = parent && parent !== "root" ? parent : null
  if (parentId) {
    findPortfolio(collection, parentId)
    if (
      selfId &&
      (parentId === selfId || descendantIds(collection, selfId).includes(parentId))
    ) {
      throw new CollectionError("A portfolio can't go inside itself.")
    }
  }
  const binder = raw.place === "binder" || raw.grid != null || raw.binder != null ? binderFromRaw(raw, name) : undefined
  return { name, description: text(raw.description, 500), parentId, ...(binder ? { binder } : {}) }
}

export function addPortfolio(
  collection: Collection,
  input: Pick<Portfolio, "name" | "description" | "parentId" | "binder">,
  id: string,
  now: string
): Portfolio {
  const portfolio: Portfolio = { ...input, id, createdAt: now }
  collection.portfolios.push(portfolio)
  return portfolio
}

export function updatePortfolio(
  collection: Collection,
  id: string,
  input: Pick<Portfolio, "name" | "description" | "parentId" | "binder">
): Portfolio {
  const portfolio = findPortfolio(collection, id)
  const { binder, ...details } = input
  Object.assign(portfolio, details)
  if (binder) portfolio.binder = binder
  return portfolio
}

export function fileInBinder(collection: Collection, binderId: string, itemId: string, now: string, newId: string): Item {
  const binder = findPortfolio(collection, binderId)
  if (!binder.binder) throw new CollectionError("That isn't a binder.")
  const source = findItem(collection, itemId)
  if (!fitsBinder(source.kind)) throw new CollectionError(BINDER_ONLY_SINGLES)
  const filed =
    source.portfolioId === binderId
      ? source
      : moveCopies(collection, itemId, binderId, source.quantity > 1 ? 1 : source.quantity, now, newId)
  if (!binder.binder.slots.includes(filed.id)) binder.binder.slots = [...binder.binder.slots, filed.id]
  return filed
}

export function fileSingles(collection: Collection, binderId: string, ids: string[], now: string) {
  let filed = 0
  for (const id of ids) {
    const item = collection.items.find((entry) => entry.id === id)
    if (!item || !fitsBinder(item.kind) || item.portfolioId === binderId) continue
    fileInBinder(collection, binderId, id, now, `${id}-binder-${filed}`)
    filed += 1
  }
  return filed
}

export function removePortfolio(collection: Collection, id: string): Portfolio {
  const portfolio = findPortfolio(collection, id)
  const doomed = new Set([id, ...descendantIds(collection, id)])
  collection.portfolios = collection.portfolios.filter((p) => !doomed.has(p.id))
  collection.items = collection.items.filter((i) => !doomed.has(i.portfolioId))
  return portfolio
}

export type Insights = {
  entries: number
  unpriced: number
  best: { name: string; gain: number } | null
  top: { name: string; value: number } | null
}

export function insightsOf(items: Item[]): Insights {
  let best: Insights["best"] = null
  let top: Insights["top"] = null
  for (const item of items) {
    const value = (item.marketValue ?? item.purchasePrice ?? 0) * item.quantity
    if (value > 0 && (!top || value > top.value)) top = { name: item.name, value }
    if (item.purchasePrice === null || item.marketValue === null) continue
    const gain = item.marketValue * item.quantity - costOf(item)
    if (gain > 0 && (!best || gain > best.gain)) best = { name: item.name, gain }
  }
  return {
    entries: items.length,
    unpriced: items.filter((item) => item.purchasePrice === null).length,
    best,
    top,
  }
}

export type KindFigures = Record<ItemKind, { value: number; cost: number; count: number }>

export type LocationBreakdown = {
  id: string
  label: string
  byKind: KindFigures
}

export function locationBreakdown(
  collection: Collection,
  items: Item[]
): LocationBreakdown[] {
  const rows = new Map<string, LocationBreakdown>()
  for (const item of items) {
    let row = rows.get(item.portfolioId)
    if (!row) {
      row = {
        id: item.portfolioId,
        label: portfolioPath(collection, item.portfolioId),
        byKind: {
          card: { value: 0, cost: 0, count: 0 },
          graded: { value: 0, cost: 0, count: 0 },
          sealed: { value: 0, cost: 0, count: 0 },
        },
      }
      rows.set(item.portfolioId, row)
    }
    const figures = row.byKind[item.kind]
    figures.count += item.quantity
    figures.cost += costOf(item)
    figures.value += (item.marketValue ?? item.purchasePrice ?? 0) * item.quantity
  }
  return [...rows.values()]
}
