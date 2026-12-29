import { Suspense } from "react"
import Link from "next/link"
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

function receiptDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Date unknown"
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}

async function EmailImportCard() {
  const collection = await readCollection()
  const recent = [...(collection.emailImports ?? [])].reverse().slice(0, 10)
  return (
    <section aria-labelledby="email-heading" className="bento flex w-full max-w-md flex-col gap-6 p-6">
      <div>
        <h1 id="email-heading" className="m-0 text-2xl font-semibold tracking-tight text-white">
          Add from an order email
        </h1>
        <p className="m-0 mt-1 text-sm text-muted-fg">
          On your iPhone, run <strong className="font-medium text-fg">Add order to vault</strong>. It reads a recent
          order confirmation and adds each Pokémon product as a purchase, with what you paid each. Running it again on
          the same order does not add it twice.
        </p>
      </div>
      <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-sm text-muted-fg">
        <li>Add the order mailbox to Apple Mail. The Gmail app alone cannot feed Find Message.</li>
        <li>
          In Shortcuts, make <strong className="font-medium text-fg">Add order to vault</strong>:
          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5">
            <li>
              Turn on <strong className="font-medium text-fg">Show in Share Sheet</strong> and accept Text, so a shared
              receipt can skip Mail.
            </li>
            <li>
              If <strong className="font-medium text-fg">Shortcut Input</strong> has text, use that as the email body.
              Otherwise add Mail’s <strong className="font-medium text-fg">Find Message</strong> (not Messages), Date
              Received in the last 14 days, Limit 20, Sort by Latest. If search shows Find Emails instead, use that.
            </li>
            <li>
              If nothing is found, <strong className="font-medium text-fg">Show Alert</strong>: copy the email and run
              Add order from clipboard. Then stop.
            </li>
            <li>
              If more than one message remains, <strong className="font-medium text-fg">Choose from List</strong>.
            </li>
            <li>
              <strong className="font-medium text-fg">Get Details of Mail Messages</strong> for Subject, Sender, Body,
              and Date Received.
            </li>
            <li>
              <strong className="font-medium text-fg">Get Contents of URL</strong>: POST{" "}
              <span className="break-all">https://collection-omega-two.vercel.app/api/import/email</span>, header
              Authorization = Bearer plus the IMPORT_WRITE_KEY you paste once, Content-Type application/json, JSON body
              with subject, sender, receivedAt, and text.
            </li>
            <li>
              <strong className="font-medium text-fg">Get Dictionary Value</strong> for message and status. If status is
              needsReview, <strong className="font-medium text-fg">Choose from Menu</strong> Add / Cancel. Add repeats
              the POST with confirm true. Otherwise <strong className="font-medium text-fg">Show Result</strong>.
            </li>
          </ol>
        </li>
        <li>
          Make <strong className="font-medium text-fg">Add order from clipboard</strong>:{" "}
          <strong className="font-medium text-fg">Get Clipboard</strong>, then the same POST with text from the
          clipboard.
        </li>
        <li>Paste IMPORT_WRITE_KEY into the shortcut. This page never shows the key.</li>
        <li>Run it once on a real order email and read the result.</li>
      </ol>
      {recent.length > 0 && (
        <div>
          <h2 className="m-0 text-sm font-medium text-white">Recent email imports</h2>
          <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
            {recent.map((entry) => (
              <li key={entry.id} className="text-sm">
                <span className="text-fg">
                  {receiptDate(entry.orderedOn)} · {entry.retailer} · {entry.productCount}{" "}
                  {entry.productCount === 1 ? "product" : "products"} ·{" "}
                  <span className="tabular-nums">{formatMoney(entry.cost)}</span> · added
                </span>
                {entry.itemIds[0] && entry.names[0] ? (
                  <div className="text-muted-fg">
                    <Link href={`/p/${collection.items.find((item) => item.id === entry.itemIds[0])?.portfolioId ?? ""}`}>
                      {entry.names[0]}
                    </Link>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

export default function Page() {
  return (
    <div className="flex flex-1 flex-col items-center gap-6 px-6 py-16 md:py-24">
      <Suspense fallback={null}>
        <Duplicates />
      </Suspense>
      <Suspense fallback={<div className="h-10" />}>
        <EmailImportCard />
      </Suspense>
      <section aria-labelledby="purchases-heading" className="bento flex w-full max-w-md flex-col gap-6 p-6">
        <div>
          <h2 id="purchases-heading" className="m-0 text-lg font-semibold tracking-tight text-white">
            Import what you paid
          </h2>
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
