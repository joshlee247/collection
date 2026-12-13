"use client"

import { Button } from "@ui-sdk/react/button"
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input"
import { FileSpreadsheetIcon } from "lucide-react"
import Link from "next/link"
import { useState, useTransition } from "react"
import { formatCount, formatMoney } from "@/lib/format"
import type { PurchaseReport } from "@/lib/purchases"
import { importPurchaseFile } from "../actions"

type Step =
  | { kind: "idle" }
  | { kind: "preview"; report: PurchaseReport }
  | { kind: "done"; report: PurchaseReport }
  | { kind: "error"; message: string }

// Upload a spreadsheet of purchases: check what it would do, then import it.
export function PurchaseImport() {
  const [files, setFiles] = useState<File[]>([])
  const [step, setStep] = useState<Step>({ kind: "idle" })
  const [pending, start] = useTransition()
  const file = files[0]

  function send(apply: boolean) {
    if (!file) return
    const data = new FormData()
    data.set("file", file)
    start(async () => {
      const result = await importPurchaseFile(data, apply)
      if (!result.ok) setStep({ kind: "error", message: result.error })
      else setStep({ kind: apply ? "done" : "preview", report: result.data })
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <FileInput
        accept=".csv,text/csv"
        value={files}
        onValueChange={(next) => {
          setFiles(next.slice(-1))
          setStep({ kind: "idle" })
        }}
      >
        <FileInputDropzone className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line px-4 py-6 text-center data-[dragging]:border-white/40">
          <FileSpreadsheetIcon aria-hidden="true" className="size-6 text-muted-fg" />
          <p className="m-0 text-sm text-muted-fg">
            {file ? <span className="font-medium text-fg">{file.name}</span> : "Drop the CSV here, or"}
          </p>
          <FileInputTrigger data-variant="outline">{file ? "Choose another file" : "Choose CSV file"}</FileInputTrigger>
        </FileInputDropzone>
      </FileInput>

      {step.kind !== "preview" && step.kind !== "done" && (
        <Button data-variant="solid" disabled={!file || pending} onClick={() => send(false)}>
          {pending ? "Checking…" : "Check file"}
        </Button>
      )}

      <div role="status" className="flex flex-col gap-4 text-sm">
        {step.kind === "error" && <p className="m-0 text-loss">{step.message}</p>}
        {step.kind === "preview" && (
          <>
            <Summary report={step.report} />
            <Button data-variant="solid" disabled={pending} onClick={() => send(true)}>
              {pending ? "Importing…" : `Import ${formatCount(step.report.purchases, "purchase")}`}
            </Button>
          </>
        )}
        {step.kind === "done" && (
          <p className="m-0">
            Imported. {formatCount(step.report.added, "product")} added, {step.report.updated} updated
            {step.report.removed ? `, ${formatCount(step.report.removed, "extra row")} folded in` : ""}.{" "}
            {step.report.portfolioId && (
              <Link href={`/p/${step.report.portfolioId}`} className="text-white underline">
                Open Sealed
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  )
}

function Summary({ report }: { report: PurchaseReport }) {
  const unmatched = report.products.filter((p) => !p.match)
  const unpriced = report.products.filter((p) => p.unpriced > 0)
  const replacing = report.products.filter((p) => p.status === "replaces")
  const updating = report.products.filter((p) => p.status === "updates")
  const fresh = report.products.filter((p) => p.status === "new")
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0">
        <span className="font-medium text-fg">
          {formatCount(report.products.length, "product")} · {formatCount(report.purchases, "purchase")} ·{" "}
          {formatCount(report.quantity, "box", "boxes")} · {formatMoney(report.cost)} paid
        </span>
      </p>
      <ul className="m-0 flex list-disc flex-col gap-1.5 ps-5 text-muted-fg">
        {updating.length > 0 && (
          <li>
            {formatCount(updating.length, "product")} imported before will have their purchases from this file
            replaced. Purchases you&apos;ve added on the site since are kept.
          </li>
        )}
        {replacing.length > 0 && (
          <li>
            {formatCount(replacing.length, "product")} already on the site will get these purchases. Each shows once,
            with the average paid; tap it to see every purchase. They stay in the bins they&apos;re in.
          </li>
        )}
        {fresh.length > 0 && (
          <li>
            {formatCount(fresh.length, "product")} not on the site yet will be added to Sealed, linked to TCGplayer
            for live prices.
          </li>
        )}
        <li>Each purchase counts from the date you bought it, so the performance chart starts there.</li>
      </ul>
      {unpriced.length > 0 && (
        <Detail title={`No price paid yet (${formatCount(unpriced.reduce((s, p) => s + p.unpriced, 0), "box", "boxes")})`}>
          {unpriced.map((p) => (
            <li key={p.product}>
              {p.product} <span className="text-muted-fg">×{p.unpriced}</span>
            </li>
          ))}
        </Detail>
      )}
      {unmatched.length > 0 && (
        <Detail title="Not found on TCGplayer (added without live prices)">
          {unmatched.map((p) => (
            <li key={p.product}>{p.product}</li>
          ))}
        </Detail>
      )}
    </div>
  )
}

function Detail({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line px-3 py-2.5">
      <p className="m-0 mb-1.5 font-medium text-fg">{title}</p>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">{children}</ul>
    </div>
  )
}
