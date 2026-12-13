// Backfills what was paid for sealed product, from a spreadsheet of purchases: one row per
// purchase, with the product, the date it was bought, how many and the price paid for each.
//
// Each product becomes one item, and every purchase of it (bought the same day at the same price
// counts as one) is listed on it with its own date and price; the item shows the total and the
// average paid. A product already on the site (from the Collectr import, an earlier import, or
// added and linked to the same TCGplayer product) takes the file's purchases and stays in the bin
// it was in. Importing the same file again replaces its purchases instead of adding them twice.

import { sealedPortfolio } from "./collectr"
import { addItem } from "./collection"
import { syncPurchases } from "./lots"
import { productImage, sealedId, sealedTypeOf, setNameOf, type CatalogGroup, type CatalogProduct } from "./sealed"
import type { Collection, Item, ItemInput, Purchase } from "./types"

export type PurchaseRow = {
  product: string
  date: string // YYYY-MM-DD, or "" when it isn't known
  quantity: number
  paid: number | null // each
  set: string
  note: string
}

// --- Reading the file ----------------------------------------------------------------------------

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ",") {
      row.push(cell)
      cell = ""
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
    } else cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

const COLUMNS: Record<keyof PurchaseRow, RegExp> = {
  product: /^(product|name|item)( name)?$/,
  date: /^(date( acquired| bought| purchased)?|acquired|purchase date)$/,
  quantity: /^(qty|quantity|count)$/,
  paid: /^(paid( each)?|price paid|purchase price|cost each|unit cost)$/,
  set: /^(set|set name|expansion)$/,
  note: /^(notes?)$/,
}

const header = (cell: string) =>
  cell
    .toLowerCase()
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

function money(text: string) {
  const cleaned = text.replace(/[$,\s]/g, "")
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

function isoDate(text: string) {
  const t = text.trim()
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t)
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    return `${year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`
  }
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : ""
}

export class PurchaseFileError extends Error {}

// The rows under the header row (found by its column names; summary lines above it are skipped).
export function parsePurchases(text: string): PurchaseRow[] {
  const rows = parseCsv(text.replace(/^﻿/, ""))
  const at = rows.findIndex((row) => {
    const names = row.map(header)
    return names.some((n) => COLUMNS.product.test(n)) && names.some((n) => COLUMNS.paid.test(n))
  })
  if (at < 0) throw new PurchaseFileError("Couldn't find the header row. It needs Product and Paid columns.")
  const names = rows[at].map(header)
  const col = (key: keyof PurchaseRow) => names.findIndex((n) => COLUMNS[key].test(n))
  const index = Object.fromEntries((Object.keys(COLUMNS) as (keyof PurchaseRow)[]).map((key) => [key, col(key)]))
  const get = (row: string[], key: keyof PurchaseRow) => (index[key] >= 0 ? (row[index[key]] ?? "").trim() : "")
  return rows
    .slice(at + 1)
    .filter((row) => get(row, "product"))
    .map((row) => ({
      product: get(row, "product").replace(/\s+/g, " "),
      date: isoDate(get(row, "date")),
      quantity: Math.max(1, Math.floor(Number(get(row, "quantity")) || 1)),
      paid: money(get(row, "paid")),
      set: get(row, "set"),
      note: get(row, "note"),
    }))
}

// --- Finding each product ------------------------------------------------------------------------

// A TCGplayer product (Collectr's product ids are TCGplayer's), with its group (set) when the
// catalog has it.
export type ProductMatch = { productId: number; groupId: number | null; group: string; how: "collectr" | "catalog" }

const norm = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()

// Looks a product up by name: among the products already imported from Collectr first (their ids
// are TCGplayer's), then in TCGplayer's sealed catalog, exactly or with a retailer in brackets
// after it ("… Bundle (Sam's Club)"). When names repeat across sets, the row's set decides.
export function productMatcher(
  catalog: { products: CatalogProduct[]; groups: Map<number, CatalogGroup> },
  collectr: { product_id: string; product_name: string }[] = []
) {
  const known = new Map(collectr.map((p) => [norm(p.product_name), Number(p.product_id)]))
  const byId = new Map(catalog.products.map((p) => [p.productId, p]))
  const byName = new Map<string, CatalogProduct[]>()
  for (const p of catalog.products) {
    const key = norm(p.name)
    byName.set(key, [...(byName.get(key) ?? []), p])
  }
  const groupOf = (id: number | null) => (id === null ? "" : (catalog.groups.get(id)?.name ?? ""))
  const pick = (found: CatalogProduct[], set: string) => {
    if (found.length <= 1) return found[0]
    const wanted = norm(setNameOf(set) || set)
    return found.find((p) => norm(catalog.groups.get(p.groupId)?.name ?? "").includes(wanted)) ?? found[0]
  }
  return (name: string, set: string): ProductMatch | null => {
    const key = norm(name)
    const fromCollectr = known.get(key)
    if (fromCollectr) {
      const listed = byId.get(fromCollectr)
      const groupId = listed?.groupId ?? null
      return { productId: fromCollectr, groupId, group: groupOf(groupId), how: "collectr" }
    }
    for (const prefixed of [false, true]) {
      const found = prefixed
        ? catalog.products.filter((p) => norm(p.name).startsWith(`${key} (`))
        : (byName.get(key) ?? [])
      const product = pick(found, set)
      if (product) return { productId: product.productId, groupId: product.groupId, group: groupOf(product.groupId), how: "catalog" }
    }
    return null
  }
}

// --- Importing -----------------------------------------------------------------------------------

export type PurchaseProduct = {
  product: string
  match: ProductMatch | null
  lots: { date: string; quantity: number; paid: number | null }[]
  quantity: number
  cost: number
  unpriced: number // how many have no price paid
  replaces: { name: string; quantity: number }[]
  // new: not on the site yet; replaces: its item(s) take these purchases; updates: imported before
  status: "new" | "replaces" | "updates"
}

export type PurchaseReport = {
  portfolioId: string
  products: PurchaseProduct[]
  purchases: number
  quantity: number
  cost: number
  added: number
  updated: number
  removed: number
}

const slug = (text: string) =>
  norm(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)

export function importPurchases(
  collection: Collection,
  rows: PurchaseRow[],
  {
    match,
    market = () => null,
    now,
    portfolioName = "Sealed",
  }: {
    match: (name: string, set: string) => ProductMatch | null
    market?: (productId: number) => number | null
    now: string
    portfolioName?: string
  }
): PurchaseReport {
  let sealed: string | null = null
  const sealedPortfolioId = () => (sealed ??= sealedPortfolio(collection, portfolioName, now).id)
  const report: PurchaseReport = {
    portfolioId: "",
    products: [],
    purchases: 0,
    quantity: 0,
    cost: 0,
    added: 0,
    updated: 0,
    removed: 0,
  }

  // Group the rows by product, keeping the file's order.
  const groups = new Map<string, { product: string; set: string; rows: PurchaseRow[] }>()
  for (const row of rows) {
    const key = norm(row.product)
    if (!groups.has(key)) groups.set(key, { product: row.product, set: row.set, rows: [] })
    groups.get(key)!.rows.push(row)
  }

  for (const { product, set, rows: productRows } of groups.values()) {
    const found = match(product, set)
    const base = found ? `collectr-${found.productId}` : `purchase-${slug(product)}`
    const link = found?.groupId ? sealedId(found.groupId, found.productId) : ""

    // Purchases on the same day at the same price are one lot.
    const lots = new Map<string, { date: string; quantity: number; paid: number | null; notes: string[] }>()
    for (const row of productRows) {
      const key = `${row.date || "undated"}@${row.paid === null ? "unpaid" : row.paid.toFixed(2)}`
      const lot = lots.get(key) ?? { date: row.date, quantity: 0, paid: row.paid, notes: [] }
      lot.quantity += row.quantity
      if (row.note && !lot.notes.includes(row.note)) lot.notes.push(row.note)
      lots.set(key, lot)
    }

    // What's on the site for this product now: the Collectr import's item, this file's earlier
    // purchases (once one item per purchase, `base@…`), or a sealed item linked to the same product.
    const existing = collection.items.filter(
      (item) =>
        item.id === base ||
        item.id.startsWith(`${base}@`) ||
        (link !== "" && item.kind === "sealed" && item.cardId === link)
    )
    const template = existing.find((item) => item.id === base) ?? existing[0]
    // The file's purchases are `csv…`, so importing it again replaces them and keeps any added since.
    const fromFile: Purchase[] = [...lots.values()].map((lot, i) => ({
      id: `csv${i + 1}`,
      date: lot.date,
      quantity: lot.quantity,
      price: lot.paid,
      note: lot.notes.join("; "),
    }))
    // Imported before: once as one item per purchase (`base@…`), or into the product's item.
    const imported =
      existing.some((other) => other.id.includes("@")) ||
      (template?.id === base && template.purchases.some((p) => p.id.startsWith("csv")))
    const kept = template?.id === base && imported ? template.purchases.filter((p) => !p.id.startsWith("csv")) : []
    const purchases = [...fromFile, ...kept]
    const dated = purchases.map((p) => p.date).filter(Boolean).sort()
    const createdAt = dated.length ? `${dated[0]}T12:00:00.000Z` : (template?.createdAt ?? now)

    let item: Item
    if (template?.id === base) {
      item = template
      report.updated += 1
    } else {
      const input: ItemInput = template
        ? {
            portfolioId: template.portfolioId,
            kind: "sealed",
            name: template.name,
            set: template.set,
            number: template.number,
            language: template.language,
            quantity: 0,
            condition: template.condition,
            grader: "",
            grade: "",
            certNumber: "",
            sealedType: template.sealedType,
            purchasePrice: null,
            marketValue: template.marketValue,
            imageUrl: template.imageUrl,
            notes: template.notes,
            cardId: template.cardId || link,
            priceVariant: template.cardId ? template.priceVariant : link ? "normal" : "",
            livePrice: template.cardId ? template.livePrice : Boolean(link),
          }
        : {
            portfolioId: sealedPortfolioId(),
            kind: "sealed",
            name: product,
            set: setNameOf(found?.group || set),
            number: "",
            language: "English",
            quantity: 0,
            condition: "",
            grader: "",
            grade: "",
            certNumber: "",
            sealedType: sealedTypeOf(product),
            purchasePrice: null,
            marketValue: found ? market(found.productId) : null,
            imageUrl: found ? productImage(found.productId) : "",
            notes: "",
            cardId: link,
            priceVariant: link ? "normal" : "",
            livePrice: Boolean(link),
          }
      item = addItem(collection, input, base, now)
      if (template) {
        item.market = template.market
        item.priceHistory = [...template.priceHistory]
      }
      report.added += 1
    }
    item.purchases = purchases
    item.createdAt = createdAt
    item.updatedAt = now
    syncPurchases(item)

    const replaced = existing.filter((other) => other !== item)
    collection.items = collection.items.filter((other) => !replaced.includes(other))
    report.removed += replaced.length

    const list = [...lots.values()]
    const entry: PurchaseProduct = {
      product,
      match: found,
      lots: list.map(({ date, quantity, paid }) => ({ date, quantity, paid })),
      quantity: list.reduce((sum, lot) => sum + lot.quantity, 0),
      cost: list.reduce((sum, lot) => sum + (lot.paid ?? 0) * lot.quantity, 0),
      unpriced: list.reduce((sum, lot) => sum + (lot.paid === null ? lot.quantity : 0), 0),
      replaces: imported ? [] : existing.map((other) => ({ name: other.name, quantity: other.quantity })),
      status: existing.length === 0 ? "new" : imported ? "updates" : "replaces",
    }
    report.products.push(entry)
    report.purchases += list.length
    report.quantity += entry.quantity
    report.cost += entry.cost
  }
  report.cost = Math.round(report.cost * 100) / 100
  report.portfolioId =
    sealed ??
    collection.portfolios.find((p) => p.parentId === null && p.name.toLowerCase() === portfolioName.toLowerCase())?.id ??
    ""
  return report
}
