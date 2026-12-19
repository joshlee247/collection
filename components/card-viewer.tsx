"use client"

import { Button } from "@ui-sdk/react/button"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog"
import { ArrowUpRightIcon, PencilIcon, Trash2Icon, XIcon } from "lucide-react"
import Link from "next/link"
import { formatMoney, itemDetail, unitValue } from "@/lib/format"
import { costOf } from "@/lib/lots"
import type { LocatedItem } from "@/lib/queries"
import { followsMarket, variantLabel } from "@/lib/pricing"
import { KIND_LABELS, type Item, type Purchase } from "@/lib/types"
import { Change, cx } from "./card"
import { useDialogs, type ViewerPayload } from "./dialogs-context"
import { removeWithUndo } from "./item-row"
import { HoloCard } from "./item-visuals"
import { PurchaseList } from "./purchase-list"
import { Slab3D } from "./slab-3d"
import { Sparkline } from "./sparkline"

function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-fg">{label}</dt>
      <dd className="m-0 text-base font-medium tabular-nums">{children}</dd>
    </div>
  )
}

function feedDate(date: string) {
  return date
    ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "unknown date"
}

function MarketPanel({ item }: { item: Item }) {
  const quote = item.market!
  const live = followsMarket(item)
  const money = (value: number | null) => (value === null ? "—" : formatMoney(value))
  return (
    <section aria-label="TCGplayer market" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs text-muted-fg">
          {live && <span aria-hidden="true" className="size-1.5 rounded-full bg-gain" />}
          {live ? "Live" : item.kind === "graded" ? "Raw card reference" : "Reference"} · TCGplayer
          {item.kind === "sealed" ? "" : ` ${variantLabel(quote.variant).toLowerCase()}`} · as of{" "}
          {feedDate(quote.updatedAt)}
        </span>
        <a
          href={quote.url}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-1 rounded-full border border-[oklch(0.37_0.01_286/0.5)] bg-[oklch(0.21_0.006_286/0.7)] px-3 py-1 text-xs text-fg no-underline hover:bg-muted"
        >
          View on TCGplayer
          <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
        </a>
      </div>
      <dl className="m-0 grid grid-cols-4 gap-3">
        <Figure label="Low">{money(quote.low)}</Figure>
        <Figure label="Market">{money(quote.market)}</Figure>
        <Figure label="Mid">{money(quote.mid)}</Figure>
        <Figure label="High">{money(quote.high)}</Figure>
      </dl>
      <Sparkline history={item.priceHistory} />
    </section>
  )
}

export function CardViewer({
  items,
  onMovePurchase,
  onMove,
  onSale,
}: {
  items: LocatedItem[]
  onMovePurchase?: (item: LocatedItem, purchase: Purchase) => void
  onMove?: (item: LocatedItem) => void
  onSale?: (item: LocatedItem) => void
}) {
  const { viewer, item: editor } = useDialogs()

  return (
    <Dialog controller={viewer} presentation="auto">
      <DialogBackdrop className="tui-backdrop" />
      <DialogContent<ViewerPayload> keepMounted className="viewer tui-sheet">
        {(state) => {
          const item = items.find((entry) => entry.id === state.payload?.itemId)
          if (!item) {
            return <DialogTitle className="sr-only">Card viewer</DialogTitle>
          }
          const unit = unitValue(item)
          const total = unit * item.quantity
          const cost = item.purchasePrice === null ? null : costOf(item)
          const gain = cost === null ? null : total - cost
          // The content scrolls inside the frame (which clips it to its rounded corners), so the close
          // button stays put, and on a phone a drag scrolls it first and moves the sheet once at the top.
          return (
            <>
              <DialogClose aria-label="Close" data-variant="pill" className="viewer-close absolute top-4 right-4 z-10">
                <XIcon aria-hidden="true" />
              </DialogClose>
              <div data-viewer-scroll="" className="min-h-0 flex-1 overflow-y-auto">
                <div
                  className={cx(
                    "relative grid",
                    item.kind === "graded"
                      ? "md:grid-cols-[minmax(0,27rem)_1fr]"
                      : "md:grid-cols-[minmax(0,22rem)_1fr]",
                  )}
                >
                  <div className="grid place-items-center bg-black/40 px-10 py-10 md:px-8">
                    <div
                      className={
                        item.kind === "card"
                          ? "w-full max-w-64"
                          : item.kind === "graded"
                            ? "w-full max-w-80"
                            : "w-full max-w-72"
                      }
                    >
                      {item.kind === "graded" ? <Slab3D item={item} /> : <HoloCard item={item} />}
                    </div>
                  </div>

                  <div className="flex flex-col gap-6 p-6 md:p-8">
                    <div className="flex flex-col gap-1 pe-10">
                      <span className="text-xs font-medium tracking-wide text-muted-fg uppercase">
                        {KIND_LABELS[item.kind]}
                        {item.location && (
                          <>
                            {" · "}
                            <Link
                              href={`/p/${item.portfolioId}`}
                              className="text-muted-fg underline-offset-2 hover:text-fg"
                            >
                              {item.location}
                            </Link>
                          </>
                        )}
                      </span>
                      <DialogTitle>{item.name}</DialogTitle>
                      <DialogDescription>{itemDetail(item) || "No details yet"}</DialogDescription>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-fg">Market value</span>
                      <span className="text-4xl font-semibold tracking-tight tabular-nums">{formatMoney(total)}</span>
                      <Change
                        className="text-sm"
                        amount={gain === null ? undefined : formatMoney(Math.abs(gain))}
                        percent={gain === null || !cost ? null : (gain / cost) * 100}
                      />
                    </div>

                    <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 sm:grid-cols-3">
                      <Figure label="Market (each)">
                        {item.marketValue === null ? "—" : formatMoney(item.marketValue)}
                      </Figure>
                      <Figure label={item.quantity > 1 ? "Avg cost" : "Paid"}>
                        {item.purchasePrice === null ? "—" : formatMoney(item.purchasePrice)}
                      </Figure>
                      <Figure label="Cost basis">{cost === null ? "—" : formatMoney(cost)}</Figure>
                      {item.kind === "graded" && (
                        <Figure label="Grade">{[item.grader, item.grade].filter(Boolean).join(" ") || "—"}</Figure>
                      )}
                      {item.kind === "graded" && item.certNumber && <Figure label="Cert">{item.certNumber}</Figure>}
                      {item.kind === "card" && <Figure label="Condition">{item.condition || "—"}</Figure>}
                      <Figure label="Language">{item.language || "English"}</Figure>
                    </dl>

                    <PurchaseList
                      key={item.id}
                      item={item}
                      onMove={onMovePurchase ? (purchase) => onMovePurchase(item, purchase) : undefined}
                      moveFrom="from this card"
                    />

                    {item.market && <MarketPanel item={item} />}

                    {item.notes && <p className="m-0 text-sm text-muted-fg">{item.notes}</p>}

                    <div className="mt-auto flex flex-wrap items-center justify-end gap-3">
                      <div className="flex flex-wrap gap-2">
                        {onMove && (
                          <Button
                            aria-label={`Move ${item.name} from this card`}
                            onClick={() => {
                              viewer.close()
                              onMove(item)
                            }}
                          >
                            Move
                          </Button>
                        )}
                        {onSale && (
                          <Button
                            aria-label={`Sell ${item.name} from this card`}
                            onClick={() => {
                              viewer.close()
                              onSale(item)
                            }}
                          >
                            Sell
                          </Button>
                        )}
                        <Button
                          onClick={() => {
                            viewer.close()
                            editor.open({ payload: { item } })
                          }}
                        >
                          <PencilIcon aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          data-variant="danger"
                          data-agent-confirm={`Removes ${item.name} from your collection`}
                          onClick={() => {
                            viewer.close()
                            return removeWithUndo(item)
                          }}
                        >
                          <Trash2Icon aria-hidden="true" />
                          Remove
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )
        }}
      </DialogContent>
    </Dialog>
  )
}
