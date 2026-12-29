import { Suspense } from "react"
import Link from "next/link"
import products from "@/imports/collectr-sealed.json"
import { duplicateCount } from "@/lib/collection"
import { formatMoney } from "@/lib/format"
import { readCollection } from "@/lib/store"
import { ORDER_MODEL_PROMPT } from "@/lib/order-prompt"
import { CombineButton } from "./combine-button"
import { CopyPrompt } from "./copy-prompt"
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
          Share the order email, or copy it, then run <strong className="font-medium text-fg">Add order to vault</strong>.
          The phone reads the order with Apple’s on-device model. The vault receives the extracted lines and an order
          hash, then adds tax to each unit price.
        </p>
      </div>
      <details className="text-sm text-muted-fg">
        <summary className="cursor-pointer font-medium text-fg">Shortcut setup</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="m-0">
            Needs Apple Intelligence on iOS 26 or later: iPhone 15 Pro, iPhone 15 Pro Max, iPhone 16 or later, iPhone
            Air, or iPhone Duo, with Apple Intelligence turned on. Use{" "}
            <strong className="font-medium text-fg">On-Device</strong> only. Do not choose Cloud, Cloud Pro, or
            Extension Model. Leave Output on Text. On-Device Dictionary output is not reliable: an October 2026 test
            found it returned plain text instead of a dictionary. A very long email can exceed the on-device model’s
            input limit. One macOS test stopped near 40,000 characters. If Use Model says the request is too long, copy
            a shorter part of the email and run the shortcut again.
          </p>
          <ol className="m-0 flex list-decimal flex-col gap-2 pl-5">
            <li>
              Create a shortcut and name it <strong className="font-medium text-fg">Add order to vault</strong>.
            </li>
            <li>
              Open Details and turn on <strong className="font-medium text-fg">Show in Share Sheet</strong>.
            </li>
            <li>Tap Receive and leave Text on.</li>
            <li>
              Tap the no-input control and choose <strong className="font-medium text-fg">Get Clipboard</strong>.
            </li>
            <li>
              <strong className="font-medium text-fg">Use Model</strong>. Model: On-Device. Output: Text. Follow Up:
              off. Paste the prompt below, then insert Shortcut Input.
            </li>
            <li>
              <strong className="font-medium text-fg">Split Text</strong>. Input: the Use Model response. Split by: New
              Lines.
            </li>
            <li>
              <strong className="font-medium text-fg">Get Item from List</strong>. List: Split Text. Get: First Item.
              That item is the order number.
            </li>
            <li>
              <strong className="font-medium text-fg">Replace Text</strong>. Input: the Use Model response. Turn Regular
              Expression on. Find: <span className="text-fg">^[^\n]*\n?</span>. Replace With: leave empty. This drops
              the order-number line.
            </li>
            <li>
              <strong className="font-medium text-fg">Text</strong>. First line: IMPORT_WRITE_KEY. Second line: the
              First Item from the Get Item from List step.
            </li>
            <li>
              <strong className="font-medium text-fg">Generate Hash</strong>. Input: that Text. Type: SHA256.
            </li>
            <li>
              <strong className="font-medium text-fg">Dictionary</strong>. Key text: the Updated Text from Replace Text. Key
              orderHash: the Hash.
            </li>
            <li>
              <strong className="font-medium text-fg">Get Contents of URL</strong>. URL:{" "}
              <span className="break-all">https://collection-omega-two.vercel.app/api/import/email</span>. Method: POST.
              Header Authorization: Bearer, a space, then IMPORT_WRITE_KEY. Request Body: JSON, set to the Dictionary.
            </li>
            <li>
              <strong className="font-medium text-fg">Get Dictionary from Input</strong>. Input: Contents of URL.
            </li>
            <li>
              <strong className="font-medium text-fg">Get Dictionary Value</strong>. Dictionary: the dictionary from Get
              Dictionary from Input. Key: message.
            </li>
            <li>
              <strong className="font-medium text-fg">Show Alert</strong>. Text: that Dictionary Value.
            </li>
            <li>
              <strong className="font-medium text-fg">Get Dictionary Value</strong>. Same dictionary. Key: status.
            </li>
            <li>
              <strong className="font-medium text-fg">If</strong>. Input: that status. Condition: is. Value:
              needsReview.
            </li>
            <li>
              <strong className="font-medium text-fg">Choose from Menu</strong>. Prompt: Add these items? Options: Add,
              and Don’t add.
            </li>
            <li>
              Under Add, add <strong className="font-medium text-fg">Dictionary</strong>. Key text: the same Updated
              Text. Key orderHash: the same Hash. Key confirm: true.
            </li>
            <li>
              Under Add, add <strong className="font-medium text-fg">Get Contents of URL</strong> with the same URL,
              method, header, and this new Dictionary.
            </li>
            <li>
              Under Add, add <strong className="font-medium text-fg">Get Dictionary from Input</strong>. Input: Contents
              of URL.
            </li>
            <li>
              Under Add, add <strong className="font-medium text-fg">Get Dictionary Value</strong>. Key: message.
            </li>
            <li>
              Under Add, add <strong className="font-medium text-fg">Show Alert</strong>. Text: that Dictionary Value.
            </li>
            <li>Under Don’t add, add no actions.</li>
            <li>Paste IMPORT_WRITE_KEY into the Text action in the hash step, and into the Authorization header. This page never shows the key.</li>
          </ol>
          <pre className="m-0 overflow-x-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-xs text-fg">
            {ORDER_MODEL_PROMPT}
          </pre>
          <CopyPrompt prompt={ORDER_MODEL_PROMPT} />
        </div>
      </details>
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
