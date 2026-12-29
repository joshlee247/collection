import { addItem, addPurchase } from "./collection"
import { sealedPortfolio } from "./collectr"
import { cleanProductName, quantityMismatch, RETAILER_LABELS, type AllocatedLine, type ParsedOrder } from "./email-parse"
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
  orderId: string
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
  const cleaned = cleanProductName(rawName)
  const exact = match(cleaned, "") ?? match(rawName, "")
  if (exact) {
    const name = catalogName(catalog, exact) || cleaned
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
  const hits = searchCatalog(cleaned, catalog.groups, catalog.products, 5)
  if (hits.length === 0) return { kind: "none", name: cleaned }
  const best = hits[0]
  const runner = hits[1]
  const variant = (name: string) => /\b(case|display|half)\b/i.test(name) || /[[(]/.test(name)
  if (runner && !variant(runner.name) && !variant(best.name)) {
    const bestNorm = norm(best.name)
    const runNorm = norm(runner.name)
    const query = norm(cleaned)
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

function mergeLots(lines: AllocatedLine[]) {
  const lots: AllocatedLine[] = []
  for (const line of lines) {
    const same = lots.find(
      (entry) => norm(entry.name) === norm(line.name) && entry.paidEach === line.paidEach
    )
    if (same) same.quantity += line.quantity
    else lots.push({ ...line })
  }
  return lots
}

function skipReason(line: AllocatedLine) {
  if (line.skip === "slab") return "graded slab"
  if (line.skip === "single") return "single"
  return "not Pokémon"
}

function resultMessage(order: ParsedOrder, added: ImportLineResult[], skipped: { name: string; reason: string }[], review: string[]) {
  const retailer = RETAILER_LABELS[order.retailer]
  const date = order.orderedOn
    ? new Date(`${order.orderedOn}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : ""
  if (review.length) return review.join(" ")
  if (added.length === 1) {
    const line = added[0]
    const price = line.paidEach === null ? "no price yet" : `$${line.paidEach.toFixed(2)} each`
    return `Added ${line.quantity}× ${line.name} at ${price} to Sealed.\n${retailer} order${date ? ` · ${date}` : ""}`
  }
  const rows = added.map((line) => {
    const price = line.paidEach === null ? "no price" : line.quantity > 1 ? `$${line.paidEach.toFixed(2)} each` : `$${line.paidEach.toFixed(2)}`
    return `· ${line.quantity}× ${line.name} · ${price}`
  })
  const skip = skipped.length ? `\nSkipped ${skipped.length} non-Pokémon item${skipped.length === 1 ? "" : "s"}.` : ""
  const unpriced = added.filter((line) => line.paidEach === null).length
  const partial = unpriced ? `\nCouldn't price ${unpriced} line${unpriced === 1 ? "" : "s"} (no unit price in the email). Open the item in the vault to set Paid (each).` : ""
  return `Added ${added.length} products from ${retailer}:\n${rows.join("\n")}${skip}${partial}`
}

export function previewEmailImport(
  collection: Collection,
  order: ParsedOrder,
  match: MatchFn,
  catalog: { products: CatalogProduct[]; groups: Map<number, CatalogGroup> }
) {
  const kept = mergeLots(order.lines.filter((line) => line.pokemon))
  const skipped = order.lines.filter((line) => !line.pokemon).map((line) => ({ name: line.name, reason: skipReason(line) }))
  const review: string[] = []
  for (const line of kept) {
    if (line.paidEach === null) review.push(`Couldn't price ${line.name} (no unit price in the email).`)
    if (quantityMismatch(line)) review.push(`Quantity and line total don't match for ${line.name}.`)
    if (matchEmailProduct(line.name, match, catalog).kind === "tied") {
      review.push(`${line.name} matched two catalog items equally well.`)
    }
  }
  return { kept, skipped, review }
}

export function applyEmailImport(
  collection: Collection,
  order: ParsedOrder,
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
  if (collection.emailImports.some((entry) => entry.id === order.orderKey)) {
    return {
      status: "duplicate",
      message: "This order is already in the vault. Nothing was added.",
      lines: [],
      skipped: [],
      orderId: order.orderId,
      retailer,
    }
  }

  const { kept, skipped, review } = previewEmailImport(collection, order, match, catalog)
  if (kept.length === 0) {
    return {
      status: "skipped",
      message: skipped.some((line) => line.reason === "graded slab")
        ? "Graded slabs are skipped. Add the slab by hand."
        : "No Pokémon products found in this email.",
      lines: [],
      skipped,
      orderId: order.orderId,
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
        paidEach: line.paidEach,
        itemId: "",
        portfolioId: "",
        linked: false,
        created: false,
      })),
      skipped,
      orderId: order.orderId,
      retailer,
    }
  }

  const sealed = sealedPortfolio(collection, "Sealed", now)
  const written: ImportLineResult[] = []
  const notes: string[] = []

  for (const line of kept) {
    const found = matchEmailProduct(line.name, match, catalog)
    const linked = found.kind === "confident"
    const name = linked ? found.name : cleanProductName(line.name)
    const cardId = linked ? found.cardId : ""
    const holdings = holdingsOf(collection, cardId, name)
    const note = `${retailer} order ${order.orderId}`.slice(0, 500)
    let item: Item
    let created = false
    if (holdings.length) {
      item = pickHolding(collection, holdings, sealed.id)
      addPurchase(
        collection,
        item.id,
        { date: order.orderedOn, quantity: line.quantity, price: line.paidEach, note },
        now
      )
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
          purchasePrice: line.paidEach,
          marketValue: linked ? market(found.match.productId) : null,
          imageUrl: linked ? found.imageUrl : "",
          notes: "",
          cardId,
          priceVariant: cardId ? "normal" : "",
          livePrice: Boolean(cardId),
          bought: order.orderedOn,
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
      paidEach: line.paidEach,
      itemId: item.id,
      portfolioId: item.portfolioId,
      linked,
      created,
    })
  }

  const cost = round(written.reduce((sum, line) => sum + (line.paidEach ?? 0) * line.quantity, 0))
  const receipt: EmailImport = {
    id: order.orderKey,
    retailer,
    orderId: order.orderId,
    orderedOn: order.orderedOn,
    createdAt: now,
    itemIds: written.map((line) => line.itemId),
    shipping: order.shipping,
    tax: order.tax,
    subject: "",
    productCount: written.length,
    cost,
    names: written.map((line) => line.name),
  }
  collection.emailImports = [...collection.emailImports, receipt].slice(-50)

  let message = resultMessage(order, written, skipped, [])
  if (order.orderIdFallback) message += "\nThis email had no order number, so a fingerprint of the receipt was used."
  if (notes.length) message += `\n${notes.join(" ")}`
  if (skipped.length && written.length === 1) {
    message += `\nSkipped ${skipped.length} non-Pokémon item${skipped.length === 1 ? "" : "s"}.`
  }
  return { status: "added", message, lines: written, skipped, orderId: order.orderId, retailer }
}
