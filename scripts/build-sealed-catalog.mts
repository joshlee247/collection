// Rebuilds lib/data/sealed-catalog.json: every sealed Pokémon product in TCGplayer's catalog with
// its market price, from tcgcsv.com. It checks last-updated.txt first and does nothing if the
// snapshot is already from the latest build (pass --force to rebuild anyway). Requests go one at
// a time, as tcgcsv's usage guidelines ask: about 450 of them, a minute or two.
// Usage: npm run catalog:sealed [-- --force]
import { readFile, writeFile } from "node:fs/promises"
import { pickPrice } from "../lib/sealed"
import { fetchGroups, fetchPrices, fetchSealedProducts, lastUpdated, type SealedSnapshot } from "../lib/tcgcsv"

const FILE = "lib/data/sealed-catalog.json"
const current = JSON.parse(await readFile(FILE, "utf8")) as Partial<SealedSnapshot>
const updatedAt = await lastUpdated()
if (current.updatedAt === updatedAt && !process.argv.includes("--force")) {
  console.log(`Already up to date with tcgcsv's ${updatedAt} build.`)
  process.exit(0)
}

const groups = await fetchGroups()
const products: SealedSnapshot["products"] = []
let failed = 0
for (const [index, group] of groups.entries()) {
  try {
    const sealed = await fetchSealedProducts(group.id)
    if (sealed.length === 0) continue
    const prices = await fetchPrices(group.id)
    for (const product of sealed) {
      products.push([product.productId, group.id, product.name, pickPrice(prices, product.productId)?.marketPrice ?? null])
    }
  } catch {
    failed += 1
    console.warn(`Skipped ${group.name}`)
  }
  if (index % 25 === 24) console.log(`${index + 1}/${groups.length} sets…`)
}
products.sort((a, b) => a[0] - b[0])
const data: SealedSnapshot & { source: string } = {
  source: "https://tcgcsv.com (TCGplayer catalog and market prices)",
  builtAt: new Date().toISOString(),
  updatedAt,
  groups: groups.map((group) => [group.id, group.name, group.published]),
  products,
}
await writeFile(FILE, JSON.stringify(data))
console.log(`${products.length} sealed products in ${groups.length} sets${failed ? `, ${failed} sets skipped` : ""}.`)
