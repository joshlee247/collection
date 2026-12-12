// Backfills what was paid for sealed product from a CSV of purchases (see lib/purchases.ts).
// Writes to Postgres when DATABASE_URL is set, otherwise to the local data file.
// Usage: npm run import:purchases -- purchases.csv [--dry-run]
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import products from "../imports/collectr-sealed.json" with { type: "json" }
import type { CollectrProduct } from "../lib/collectr"
import { emptyCollection, normalizeCollection } from "../lib/collection"
import { neonDb } from "../lib/neon"
import { createPostgresStore } from "../lib/postgres"
import { importPurchases, parsePurchases, productMatcher, type PurchaseReport } from "../lib/purchases"
import { sealedCatalog } from "../lib/tcgcsv"
import type { Collection } from "../lib/types"

const args = process.argv.slice(2)
const file = args.find((arg) => !arg.startsWith("--"))
const dryRun = args.includes("--dry-run")
if (!file) {
  console.error("Pass the purchases CSV, like: npm run import:purchases -- purchases.csv [--dry-run]")
  process.exit(1)
}
const rows = parsePurchases(await readFile(file, "utf8"))
const catalog = sealedCatalog()
const run = (collection: Collection) =>
  importPurchases(collection, rows, {
    match: productMatcher(catalog, products as CollectrProduct[]),
    market: (id) => catalog.market.get(id) ?? null,
    now: new Date().toISOString(),
  })

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
let report: PurchaseReport
if (url) {
  const db = neonDb(url)
  const store = createPostgresStore(db)
  report = dryRun ? run(structuredClone(await store.read())) : await store.mutate(run)
  await db.end()
} else {
  const dataFile = process.env.COLLECTION_DATA_FILE ?? path.join(process.cwd(), "data", "collection.json")
  let collection = emptyCollection()
  try {
    collection = normalizeCollection(JSON.parse(await readFile(dataFile, "utf8")))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
  }
  report = run(collection)
  if (!dryRun) {
    await mkdir(path.dirname(dataFile), { recursive: true })
    await writeFile(dataFile, JSON.stringify(collection, null, 2))
  }
}

for (const p of report.products) {
  const how = p.match ? `TCGplayer ${p.match.productId}` : "no TCGplayer match"
  const unpriced = p.unpriced ? `, ${p.unpriced} without a price` : ""
  console.log(`${p.status.padEnd(8)} ${p.product} ×${p.quantity} (${how}${unpriced})`)
}
console.log(
  `\n${report.purchases} purchases, ${report.quantity} boxes, $${report.cost.toFixed(2)} paid: ` +
    `${report.added} added, ${report.updated} updated, ${report.removed} replaced.` +
    (dryRun ? " (Dry run: nothing was saved.)" : url ? " Wrote to the Postgres database." : " Wrote to the local data file.")
)
