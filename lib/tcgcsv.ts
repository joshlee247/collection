import snapshot from "./data/sealed-catalog.json"
import {
  isSealedProduct,
  searchCatalog,
  sealedId,
  toSealedResult,
  type CatalogGroup,
  type CatalogProduct,
  type SealedResult,
  type TcgPrice,
  type TcgProduct,
} from "./sealed"
import { PricingError } from "./pokemontcg"

// tcgcsv.com asks clients to identify themselves, pause ~100ms between requests, check
// last-updated.txt before syncing, and keep their own copy rather than fetching per user request.
// So search reads the snapshot in lib/data (rebuilt with `npm run catalog:sealed`), and prices for
// linked items are fetched once per tcgcsv build, one request per set, then saved with the item.
const BASE = "https://tcgcsv.com"
const HEADERS = { "User-Agent": "VaultCollection/1.0", Accept: "application/json" }
const HOUR = 60 * 60 * 1000

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let queue: Promise<unknown> = Promise.resolve()
function throttled<T>(work: () => Promise<T>) {
  const run = queue.then(work)
  queue = run.catch(() => {}).then(() => wait(120))
  return run
}

async function get(path: string): Promise<Response> {
  let last: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await wait(500 * 2 ** attempt)
    try {
      const response = await throttled(() => fetch(`${BASE}${path}`, { headers: HEADERS, cache: "no-store" }))
      if (response.ok) return response
      last = new PricingError(`The sealed price source returned ${response.status}.`)
      if (response.status < 500) break
    } catch (error) {
      last = error
    }
  }
  throw last instanceof PricingError ? last : new PricingError("Couldn't reach the sealed price source.")
}

type Results<T> = { results: T[] }
type ApiGroup = { groupId: number; name: string; publishedOn: string }

export const fetchGroups = async () =>
  ((await (await get("/tcgplayer/3/groups")).json()) as Results<ApiGroup>).results.map(
    (group): CatalogGroup => ({ id: group.groupId, name: group.name, published: group.publishedOn ?? "" })
  )

export const fetchSealedProducts = async (groupId: number) =>
  ((await (await get(`/tcgplayer/3/${groupId}/products`)).json()) as Results<TcgProduct>).results
    .filter(isSealedProduct)
    .map((product): CatalogProduct => ({ productId: product.productId, groupId, name: product.name }))

export const fetchPrices = async (groupId: number) =>
  ((await (await get(`/tcgplayer/3/${groupId}/prices`)).json()) as Results<TcgPrice>).results

// The date of tcgcsv's latest daily build, checked at most hourly.
let build: { at: number; value: Promise<string> } | null = null
export function lastUpdated() {
  if (build && Date.now() - build.at < HOUR) return build.value
  const value = get("/last-updated.txt").then(async (response) => (await response.text()).trim().slice(0, 10))
  build = { at: Date.now(), value }
  value.catch(() => (build = null))
  return value
}

// One download per set per tcgcsv build.
const prices = new Map<string, Promise<TcgPrice[]>>()
function groupPrices(groupId: number, date: string) {
  const key = `${groupId}@${date}`
  let hit = prices.get(key)
  if (!hit) {
    hit = fetchPrices(groupId)
    prices.set(key, hit)
    hit.catch(() => prices.delete(key))
  }
  return hit
}

export async function pricesForGroups(groupIds: number[]) {
  const date = await lastUpdated()
  const found = new Map<number, TcgPrice[]>()
  const failed: number[] = []
  for (const id of new Set(groupIds)) {
    try {
      found.set(id, await groupPrices(id, date))
    } catch {
      failed.push(id)
    }
  }
  return { date, found, failed }
}

export type SealedSnapshot = {
  builtAt: string
  updatedAt: string
  groups: [number, string, string][]
  products: [number, number, string, number | null][]
}

let catalog: {
  updatedAt: string
  groups: Map<number, CatalogGroup>
  products: CatalogProduct[]
  market: Map<number, number | null>
} | null = null

export function sealedCatalog() {
  if (catalog) return catalog
  const data = snapshot as unknown as SealedSnapshot
  catalog = {
    updatedAt: data.updatedAt ?? "",
    groups: new Map(data.groups.map(([id, name, published]) => [id, { id, name, published }])),
    products: data.products.map(([productId, groupId, name]) => ({ productId, groupId, name })),
    market: new Map(data.products.map(([productId, , , market]) => [productId, market])),
  }
  return catalog
}

export function searchSealed(query: string): SealedResult[] {
  const { groups, products, market, updatedAt } = sealedCatalog()
  return searchCatalog(query, groups, products).map((product) => ({
    ...toSealedResult(product, groups.get(product.groupId), null),
    market: market.get(product.productId) ?? null,
    priceDate: updatedAt,
  }))
}

export function findSealedProduct(productId: number) {
  const { products, groups } = sealedCatalog()
  const product = products.find((entry) => entry.productId === productId)
  return product ? { product, group: groups.get(product.groupId) } : null
}

export function collectrLink(productId: number) {
  const found = findSealedProduct(productId)
  return found ? sealedId(found.product.groupId, productId) : ""
}
