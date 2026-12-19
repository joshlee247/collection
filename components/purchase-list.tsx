"use client"

import { Button } from "@ui-sdk/react/button"
import { DateInput } from "@ui-sdk/react/date-input"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { toast } from "@ui-sdk/react/toast"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { useState, useTransition } from "react"
import { deletePurchase, restorePurchase, savePurchase } from "@/app/actions"
import { formatCount, formatMoney } from "@/lib/format"
import { costOf } from "@/lib/lots"
import type { Item, Purchase } from "@/lib/types"
import { MoneyField, QuantityField } from "./fields"

export function purchaseDate(date: string) {
  return date
    ? new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    : "Date unknown"
}

// Two lots bought the same day, for the same price, need different names.
export function purchaseMoveName(name: string, purchase: Purchase, purchases: Purchase[]) {
  const price = purchase.price === null ? "no price" : formatMoney(purchase.price)
  const same = purchases.filter(
    (entry) =>
      entry.date === purchase.date &&
      entry.quantity === purchase.quantity &&
      entry.price === purchase.price &&
      entry.note === purchase.note,
  )
  const which = same.length > 1 ? ` (${same.findIndex((entry) => entry.id === purchase.id) + 1})` : ""
  const note = purchase.note ? `, ${purchase.note}` : ""
  return `Move the ${purchaseDate(purchase.date)} purchase of ${name}, ${purchase.quantity} at ${price}${note}${which}`
}

const today = () => new Date().toLocaleDateString("en-CA")

function PurchaseForm({
  item,
  purchase,
  onDone,
}: {
  item: Item
  purchase?: Purchase
  onDone: () => void
}) {
  const [error, setError] = useState("")
  const [pending, startTransition] = useTransition()
  const last = item.purchases[item.purchases.length - 1]

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    startTransition(async () => {
      const result = await savePurchase(item.id, purchase?.id ?? null, data)
      if (!result.ok) {
        setError(result.error)
        return
      }
      toast.success(purchase ? "Purchase updated" : "Purchase added", {
        description: `${item.name}: ${result.data.quantity} at ${
          result.data.purchasePrice === null ? "no price yet" : `${formatMoney(result.data.purchasePrice)} average`
        }`,
      })
      onDone()
    })
  }

  return (
    <form
      onSubmit={submit}
      aria-label={purchase ? `Edit purchase from ${purchaseDate(purchase.date)}` : "Add a purchase"}
      className="tui-lot-form"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel>Date bought</FieldLabel>
          <DateInput name="date" locale="en-US" defaultValue={purchase ? purchase.date || null : today()} max={today()} />
        </Field>
        <QuantityField label="Copies bought" defaultValue={purchase?.quantity ?? 1} min={1} />
        <MoneyField label="Price paid (each)" name="price" defaultValue={purchase ? purchase.price : (last?.price ?? null)} />
      </div>
      <Field>
        <FieldLabel>Note</FieldLabel>
        <Input name="note" defaultValue={purchase?.note} placeholder="Where or how it was bought" autoComplete="off" />
      </Field>
      {error && (
        <p role="alert" className="m-0 text-sm text-loss">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" data-variant="solid" disabled={pending}>
          {pending ? "Saving…" : purchase ? "Save purchase" : "Add purchase"}
        </Button>
      </div>
    </form>
  )
}

// Every time the item was bought, with what was paid. The item's quantity and average paid
// follow from these.
export function PurchaseList({
  item,
  onMove,
  moveFrom,
}: {
  item: Item
  onMove?: (purchase: Purchase) => void
  moveFrom?: string
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const priced = item.purchases.filter((p) => p.price !== null && p.quantity > 0)
  const unpriced = item.purchases.reduce((sum, p) => sum + (p.price === null ? p.quantity : 0), 0)

  function remove(purchase: Purchase) {
    startTransition(async () => {
      const result = await deletePurchase(item.id, purchase.id)
      if (!result.ok) {
        toast.error("Couldn't remove it", { description: result.error })
        return
      }
      toast(`Removed the purchase from ${purchaseDate(purchase.date)}`, {
        id: `purchase-${item.id}`,
        duration: 8000,
        action: {
          label: "Undo",
          onAction: async () => {
            const undo = await restorePurchase(item.id, result.data)
            if (!undo.ok) toast.error("Couldn't undo", { description: undo.error })
          },
        },
      })
    })
  }

  return (
    <section aria-labelledby={`purchases-${item.id}`} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`purchases-${item.id}`} className="m-0 text-sm font-medium">
          Purchases <span className="text-muted-fg tabular-nums">({item.purchases.length})</span>
        </h3>
        {editing !== "new" && (
          <Button data-variant="ghost" onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden="true" />
            Add purchase
          </Button>
        )}
      </div>

      {editing === "new" && <PurchaseForm item={item} onDone={() => setEditing(null)} />}

      <ul className="m-0 flex list-none flex-col p-0">
        {[...item.purchases].reverse().map((purchase) =>
          editing === purchase.id ? (
            <li key={purchase.id} className="py-2">
              <PurchaseForm item={item} purchase={purchase} onDone={() => setEditing(null)} />
            </li>
          ) : (
            <li key={purchase.id} className="tui-purchase">
              <div className="tui-lot-meta">
                <div className="text-sm">{purchaseDate(purchase.date)}</div>
                <div className="text-xs text-muted-fg tabular-nums">
                  {purchase.quantity} × {purchase.price === null ? "no price" : formatMoney(purchase.price)}
                  {purchase.note && <span className="ms-1.5">· {purchase.note}</span>}
                </div>
              </div>
              <div className="text-end text-sm font-medium tabular-nums">
                {purchase.price === null ? "—" : formatMoney(purchase.price * purchase.quantity)}
              </div>
              <div className="tui-purchase-actions">
                {onMove && (
                  <Button
                    className="tui-text-btn"
                    aria-label={`${purchaseMoveName(item.name, purchase, item.purchases)}${moveFrom ? ` ${moveFrom}` : ""}`}
                    onClick={() => onMove(purchase)}
                  >
                    Move
                  </Button>
                )}
                <Button
                  data-variant="ghost"
                  aria-label={`Edit purchase from ${purchaseDate(purchase.date)}`}
                  className="purchase-action"
                  onClick={() => setEditing(purchase.id)}
                >
                  <PencilIcon aria-hidden="true" />
                </Button>
                {item.purchases.length > 1 && (
                  <Button
                    data-variant="ghost"
                    aria-label={`Remove purchase from ${purchaseDate(purchase.date)}`}
                    data-agent-confirm={`Removes this purchase of ${item.name}`}
                    className="purchase-action hover:text-loss"
                    onClick={() => remove(purchase)}
                  >
                    <Trash2Icon aria-hidden="true" />
                  </Button>
                )}
              </div>
            </li>
          )
        )}
      </ul>

      <p className="m-0 text-xs text-muted-fg tabular-nums">
        {formatCount(item.quantity, "copy", "copies")}
        {priced.length > 0 && (
          <>
            {" · "}
            {formatMoney(item.purchasePrice ?? 0)} {item.quantity > 1 ? "average" : "each"}
            {" · "}
            {formatMoney(costOf(item))} in all
          </>
        )}
        {unpriced > 0 && priced.length > 0 && ` · ${unpriced} without a price`}
      </p>
    </section>
  )
}
