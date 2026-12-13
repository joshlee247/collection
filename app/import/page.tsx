import { Suspense } from "react"
import products from "@/imports/collectr-sealed.json"
import { duplicateCount } from "@/lib/collection"
import { formatMoney } from "@/lib/format"
import { readCollection } from "@/lib/store"
import { CombineButton } from "./combine-button"
import { ImportButton } from "./import-button"
import { PurchaseImport } from "./purchase-import"

export const metadata = { title: "Import" }

const sealed = products.filter((p) => !("is_card" in p && p.is_card))
const boxes = sealed.reduce((sum, p) => sum + Number(p.quantity), 0)
const value = sealed.reduce((sum, p) => sum + Number(p.quantity) * Number(p.market_price), 0)

async function Status() {
  const collection = await readCollection()
  // An imported product is its Collectr item, or (from an earlier version) one item per purchase.
  const ids = new Set(collection.items.map((item) => item.id.split("@")[0]))
  const already = sealed.filter((p) => ids.has(`collectr-${p.product_id}`)).length
  return <ImportButton already={already} />
}

async function Duplicates() {
  const extra = duplicateCount(await readCollection())
  if (extra === 0) return null
  return (
    <section aria-labelledby="duplicates-heading" className="bento flex w-full max-w-md flex-col gap-6 p-6">
      <div>
        <h2 id="duplicates-heading" className="m-0 text-lg font-semibold tracking-tight text-white">
          Combine duplicates
        </h2>
        <p className="m-0 mt-1 text-sm text-muted-fg">
          {extra === 1 ? "1 product is" : `${extra} products are`} listed more than once in the same spot. Combining
          makes each one row, with every purchase listed on it and the average paid shown. Slabs are left alone.
        </p>
      </div>
      <CombineButton />
    </section>
  )
}

export default function Page() {
  return (
    <div className="flex flex-1 flex-col items-center gap-6 px-6 py-16 md:py-24">
      <Suspense fallback={null}>
        <Duplicates />
      </Suspense>
      <section aria-labelledby="purchases-heading" className="bento flex w-full max-w-md flex-col gap-6 p-6">
        <div>
          <h1 id="purchases-heading" className="m-0 text-2xl font-semibold tracking-tight text-white">
            Import what you paid
          </h1>
          <p className="m-0 mt-1 text-sm text-muted-fg">
            Upload a CSV of your sealed purchases, one row per purchase, with Product, Date acquired, Qty and Paid
            (each) columns. Each product shows once, with every purchase listed on it at its own price and date and the
            average paid on the row. You&apos;ll see what changes before anything is saved, and importing the same
            file again updates it instead of adding it twice.
          </p>
        </div>
        <PurchaseImport />
      </section>

      <section aria-labelledby="collectr-heading" className="bento flex w-full max-w-md flex-col gap-6 p-6">
        <div>
          <h2 id="collectr-heading" className="m-0 text-lg font-semibold tracking-tight text-white">
            Import from Collectr
          </h2>
          <p className="m-0 mt-1 text-sm text-muted-fg">
            {sealed.length} sealed products ({boxes} boxes, {formatMoney(value)}) from your Collectr showcase go into a
            top-level “Sealed” portfolio. Importing again updates quantities and prices without duplicating anything
            or moving items out of their bins. Products whose purchases you&apos;ve imported are left as they are.
          </p>
        </div>
        <Suspense fallback={<div className="h-10" />}>
          <Status />
        </Suspense>
      </section>
    </div>
  )
}
