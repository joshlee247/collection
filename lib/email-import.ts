import { addItem, addPurchase } from "./collection"
import { sealedPortfolio } from "./collectr"
import {
  classifyOrderName,
  matchTitle,
  RETAILER_LABELS,
  type OrderItem,
  type OrderPayload,
} from "./order-import"
import { productImage, sealedId, sealedTypeOf, setNameOf, searchCatalog, type CatalogGroup, type CatalogProduct } from "./sealed"
import type { Collection, EmailImport, Item } from "./types"
import type { ProductMatch } from "./purchases"

const round = (n: number) => Math.round(n * 100) / 100
const norm = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()

export type CatalogMatch =
  | { kind: "confident"; match: ProductMatch; name: string; set: string; sealedType: string; imageUrl: string; cardId: string }
  | { kind: "tied" }
  | { kind: "none"; name: string }

export type ImportLineResult = {
  name: string
  quantity: number
  paidEach: number | null
  itemId: string
  portfolioId: string
  linked: boolean
  created: boolean
}

export type ImportResult = {
  status: "added" | "duplicate" | "needsReview" | "skipped"
  message: string
  lines: ImportLineResult[]
  skipped: { name: string; reason: string }[]
  orderHash: string
  retailer: string
}

type MatchFn = (name: string, set: string) => ProductMatch | null

function catalogName(catalog: { products: CatalogProduct[]; groups: Map<number, CatalogGroup> }, match: ProductMatch) {
  const product = catalog.products.find((entry) => entry.productId === match.productId)
  return product?.name ?? ""
}

export function matchEmailProduct(
  rawName: string,
  match: MatchFn,
  catalog: { products: CatalogProduct[]; groups: Map<number, CatalogGroup> }
): CatalogMatch {
  const original = rawName.replace(/\s+/g, " ").trim()
  const shortened = matchTitle(original)
  const exact = match(original, "") ?? (shortened !== original ? match(shortened, "") : null)
  if (exact) {
    const name = catalogName(catalog, exact) || original
    const group = exact.groupId ? catalog.groups.get(exact.groupId) : undefined
    return {
      kind: "confident",
      match: exact,
      name,
      set: setNameOf(exact.group || group?.name || ""),
      sealedType: sealedTypeOf(name),
      imageUrl: productImage(exact.productId),
      cardId: exact.groupId ? sealedId(exact.groupId, exact.productId) : "",
    }
  }
  const hits = searchCatalog(original, catalog.groups, catalog.products, 5)
  const fallback = hits.length === 0 && shortened !== original ? searchCatalog(shortened, catalog.groups, catalog.products, 5) : hits
  if (fallback.length === 0) return { kind: "none", name: original }
  const best = fallback[0]
  const runner = fallback[1]
  const variant = (name: string) => /\b(case|display|half)\b/i.test(name) || /[[(]/.test(name)
  if (runner && !variant(runner.name) && !variant(best.name)) {
    const bestNorm = norm(best.name)
    const runNorm = norm(runner.name)
    const query = norm(shortened)
    if (bestNorm !== query && runNorm !== query && bestNorm.includes(query) === runNorm.includes(query)) {
      return { kind: "tied" }
    }
  }
  const group = catalog.groups.get(best.groupId)
  return {
    kind: "confident",
    match: { productId: best.productId, groupId: best.groupId, group: group?.name ?? "", how: "catalog" },
    name: best.name,
    set: setNameOf(group?.name ?? ""),
    sealedType: sealedTypeOf(best.name),
    imageUrl: productImage(best.productId),
    cardId: sealedId(best.groupId, best.productId),
  }
}

function holdingsOf(collection: Collection, cardId: string, name: string) {
  const key = norm(name)
  return collection.items.filter(
    (item) =>
      item.kind === "sealed" &&
      ((cardId && item.cardId === cardId) || (!item.cardId && norm(item.name) === key) || (cardId && norm(item.name) === key))
  )
}

function pickHolding(collection: Collection, holdings: Item[], sealedIdValue: string) {
  if (holdings.length === 1) return holdings[0]
  const inDefault = holdings.find((item) => item.portfolioId === sealedIdValue)
  if (inDefault) return inDefault
  return [...holdings].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
}

function mergeLots(lines: OrderItem[]) {
  const lots: OrderItem[] = []
  for (const line of lines) {
    const same = lots.find((entry) => norm(entry.name) === norm(line.name) && entry.costEach === line.costEach)
    if (same) same.quantity += line.quantity
    else lots.push({ ...line })
  }
  return lots
}

function skipReason(name: string) {
  const kind = classifyOrderName(name)
  if (kind === "slab") return "graded slab"
  if (kind === "single") return "single"
  return "not sealed Pokémon"
}

function keepItem(
  item: OrderItem,
  match: MatchFn,
  catalog: { products: CatalogProduct[]; groups: Map<number, CatalogGroup> }
) {
  const kind = classifyOrderName(item.name)
  if (kind === "slab" || kind === "single") return false
  if (kind === "sealed") return true
  return matchEmailProduct(item.name, match, catalog).kind !== "none"
}

function resultMessage(order: OrderPayload, added: ImportLineResult[]) {
  const retailer = RETAILER_LABELS[order.retailer]
  const date = new Date(`${order.purchasedOn}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  })
  if (added.length === 1) {
    const line = added[0]
    const price = line.paidEach === null ? "no price yet" : `$${line.paidEach.toFixed(2)} each`
    return `Added ${line.quantity}× ${line.name} at ${price} to Sealed.\n${retailer} · ${date}`
  }
  const rows = added.map((line) => {
    const price = line.paidEach === null ? "no price" : line.quantity > 1 ? `$${line.paidEach.toFixed(2)} each` : `$${line.paidEach.toFixed(2)}`
    return `· ${line.quantity}× ${line.name} · ${price}`
  })
  return `Added ${added.length} products from ${retailer}:\n${rows.join("\n")}`
}

export function previewEmailImport(
  order: OrderPayload,
  match: MatchFn,
  catalog: { products: CatalogProduct[]; groups: Map<number, CatalogGroup> }
) {
  const kept = mergeLots(order.items.filter((item) => keepItem(item, match, catalog)))
  const skipped = order.items.filter((item) => !keepItem(item, match, catalog)).map((item) => ({ name: item.name, reason: skipReason(item.name) }))
  const review: string[] = []
  for (const line of kept) {
    if (matchEmailProduct(line.name, match, catalog).kind === "tied") {
      review.push(`${line.name} matched two catalog items equally well.`)
    }
  }
  return { kept, skipped, review }
}

export function applyEmailImport(
  collection: Collection,
  order: OrderPayload,
  {
    match,
    catalog,
    market = () => null,
    now,
    confirm = false,
  }: {
    match: MatchFn
    catalog: { products: CatalogProduct[]; groups: Map<number, CatalogGroup> }
    market?: (productId: number) => number | null
    now: string
    confirm?: boolean
  }
): ImportResult {
  collection.emailImports ??= []
  const retailer = RETAILER_LABELS[order.retailer]
  const orderKey = `${order.retailer}:${order.orderHash}`
  if (collection.emailImports.some((entry) => entry.id === orderKey)) {
    return {
      status: "duplicate",
      message: "This order is already in the vault. Nothing was added.",
      lines: [],
      skipped: [],
      orderHash: order.orderHash,
      retailer,
    }
  }

  const { kept, skipped, review } = previewEmailImport(order, match, catalog)
  if (kept.length === 0) {
    return {
      status: "skipped",
      message: skipped.some((line) => line.reason === "graded slab")
        ? "Graded slabs are skipped. Add the slab by hand."
        : "No sealed Pokémon products found in this order.",
      lines: [],
      skipped,
      orderHash: order.orderHash,
      retailer,
    }
  }
  if (review.length && !confirm) {
    return {
      status: "needsReview",
      message: `${review.join(" ")} Add these items?`,
      lines: kept.map((line) => ({
        name: line.name,
        quantity: line.quantity,
        paidEach: line.costEach,
        itemId: "",
        portfolioId: "",
        linked: false,
        created: false,
      })),
      skipped,
      orderHash: order.orderHash,
      retailer,
    }
  }

  const sealed = sealedPortfolio(collection, "Sealed", now)
  const written: ImportLineResult[] = []
  const notes: string[] = []

  for (const line of kept) {
    const found = matchEmailProduct(line.name, match, catalog)
    const linked = found.kind === "confident"
    const name = linked ? found.name : line.name
    const cardId = linked ? found.cardId : ""
    const holdings = holdingsOf(collection, cardId, name)
    const note = retailer
    let item: Item
    let created = false
    if (holdings.length) {
      item = pickHolding(collection, holdings, sealed.id)
      addPurchase(collection, item.id, { date: order.purchasedOn, quantity: line.quantity, price: line.costEach, note }, now)
      if (holdings.length > 1) notes.push(`Added to ${item.portfolioId === sealed.id ? "Sealed" : "the most recently updated holding"}.`)
    } else {
      item = addItem(
        collection,
        {
          portfolioId: sealed.id,
          kind: "sealed",
          name,
          set: linked ? found.set : "",
          number: "",
          language: "English",
          quantity: line.quantity,
          condition: "",
          grader: "",
          grade: "",
          certNumber: "",
          sealedType: linked ? found.sealedType : sealedTypeOf(name),
          purchasePrice: line.costEach,
          marketValue: linked ? market(found.match.productId) : null,
          imageUrl: linked ? found.imageUrl : "",
          notes: "",
          cardId,
          priceVariant: cardId ? "normal" : "",
          livePrice: Boolean(cardId),
          bought: order.purchasedOn,
        },
        crypto.randomUUID(),
        now
      )
      item.purchases[0].note = note
      created = true
      if (!linked) notes.push(`${name} was not linked to the catalog.`)
    }
    written.push({
      name: item.name,
      quantity: line.quantity,
      paidEach: line.costEach,
      itemId: item.id,
      portfolioId: item.portfolioId,
      linked,
      created,
    })
  }

  const cost = round(written.reduce((sum, line) => sum + (line.paidEach ?? 0) * line.quantity, 0))
  const receipt: EmailImport = {
    id: orderKey,
    retailer,
    orderHash: order.orderHash,
    orderedOn: order.purchasedOn,
    createdAt: now,
    itemIds: written.map((line) => line.itemId),
    shipping: null,
    tax: null,
    subject: "",
    productCount: written.length,
    cost,
    names: written.map((line) => line.name),
  }
  collection.emailImports = [...collection.emailImports, receipt].slice(-50)

  let message = resultMessage(order, written)
  if (notes.length) message += `\n${notes.join(" ")}`
  if (skipped.length) message += `\nSkipped ${skipped.length} item${skipped.length === 1 ? "" : "s"} that ${skipped.length === 1 ? "is" : "are"} not sealed Pokémon.`
  return { status: "added", message, lines: written, skipped, orderHash: order.orderHash, retailer }
}
