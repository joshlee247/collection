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
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox"
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input"
import { toast } from "@ui-sdk/react/toast"
import { MinusIcon, PlusIcon } from "lucide-react"
import { useState } from "react"
import { moveItems, movePurchaseTo } from "@/app/actions"
import { fitsBinder } from "@/lib/collection"
import { roleLabel, type DirectoryNode } from "@/lib/directory"
import { purchaseDate } from "@/components/purchase-list"
import type { LocatedItem } from "@/lib/queries"
import type { Purchase } from "@/lib/types"

export function MoveDialog({
  items,
  purchase = null,
  directory,
  onDone,
}: {
  items: LocatedItem[]
  purchase?: Purchase | null
  directory: DirectoryNode[]
  onDone: () => void
}) {
  return (
    <Dialog open={items.length > 0} onOpenChange={(open) => !open && onDone()}>
      <DialogBackdrop className="tui-backdrop" />
      <DialogContent className="tui-sheet">
        {items.length > 0 ? (
          <MoveForm
            key={`${items.map((item) => item.id).join(",")}:${purchase?.id ?? ""}`}
            items={items}
            purchase={purchase}
            directory={directory}
            onDone={onDone}
          />
        ) : (
          <DialogTitle className="sr-only">Move items</DialogTitle>
        )}
      </DialogContent>
    </Dialog>
  )
}

function guideFor(nodes: DirectoryNode[], prefix = ""): { node: DirectoryNode; guide: string }[] {
  return nodes.flatMap((node, index) => {
    const last = index === nodes.length - 1
    const guide = node.depth === 0 ? "" : `${prefix}${last ? "└─ " : "├─ "}`
    const next = node.depth === 0 ? "" : `${prefix}${last ? "   " : "│  "}`
    return [{ node, guide }, ...guideFor(node.children, next)]
  })
}

function MoveForm({
  items,
  purchase,
  directory,
  onDone,
}: {
  items: LocatedItem[]
  purchase: Purchase | null
  directory: DirectoryNode[]
  onDone: () => void
}) {
  const places = guideFor(directory.length > 0 ? directory : [])
  const lotKey = purchase?.id ?? ""
  const [copies, setCopies] = useState<Record<string, number | null>>(() =>
    purchase
      ? { [purchase.id]: purchase.quantity }
      : Object.fromEntries(items.map((item) => [item.id, item.quantity])),
  )
  const [destination, setDestination] = useState<string | null>(places.find((place) => !items.every((item) => item.portfolioId === place.node.portfolio.id))?.node.portfolio.id ?? null)
  const [pending, setPending] = useState(false)
  const single = items.length === 1 ? items[0] : null
  const when = purchase ? purchaseDate(purchase.date) : ""

  async function commit() {
    if (!destination) return
    const lotQuantity = purchase ? Math.min(copies[purchase.id] ?? 0, purchase.quantity) : 0
    const moves = purchase
      ? []
      : items.flatMap((item) => {
          const quantity = copies[item.id] ?? 0
          if (quantity < 1 || item.portfolioId === destination) return []
          return [{ id: item.id, quantity: Math.min(quantity, item.quantity) }]
        })
    if (purchase ? lotQuantity < 1 || single?.portfolioId === destination : moves.length === 0) return
    setPending(true)
    const result =
      purchase && single
        ? await movePurchaseTo(single.id, purchase.id, destination, lotQuantity)
        : await moveItems(moves, destination)
    setPending(false)
    if (!result.ok) {
      toast.error("Couldn't move", { description: result.error })
      return
    }
    toast(`Moved ${result.data.moved} to ${result.data.destination}`)
    onDone()
  }

  return (
    <>
      <DialogTitle>move</DialogTitle>
      <DialogDescription>
        {purchase && single
          ? `Move the ${when} purchase of ${single.name} into a collection, folder, or bin.`
          : single
            ? `Move ${single.name} into a collection, folder, or bin.`
            : `Move ${items.length} items into a collection, folder, or bin.`}
      </DialogDescription>
      {purchase && purchase.quantity > 1 ? (
        <Field>
          <FieldLabel>Copies from {when}</FieldLabel>
          <NumberInput
            value={copies[lotKey] ?? null}
            onValueChange={(value) => setCopies({ [lotKey]: value })}
            min={1}
            max={purchase.quantity}
          >
            <NumberInputGroup>
              <NumberInputDecrement aria-label={`Move one fewer from ${when}`}>
                <MinusIcon aria-hidden="true" />
              </NumberInputDecrement>
              <NumberInputControl />
              <NumberInputIncrement aria-label={`Move one more from ${when}`}>
                <PlusIcon aria-hidden="true" />
              </NumberInputIncrement>
            </NumberInputGroup>
          </NumberInput>
        </Field>
      ) : !purchase && items.some((item) => item.quantity > 1) ? (
        <div className="tui-move-qty">
          {items.filter((item) => item.quantity > 1).map((item) => (
            <Field key={item.id}>
              <FieldLabel>Copies of {item.name}</FieldLabel>
              <NumberInput
                value={copies[item.id] ?? null}
                onValueChange={(value) => setCopies((current) => ({ ...current, [item.id]: value }))}
                min={1}
                max={item.quantity}
              >
                <NumberInputGroup>
                  <NumberInputDecrement aria-label={`Move one fewer ${item.name}`}>
                    <MinusIcon aria-hidden="true" />
                  </NumberInputDecrement>
                  <NumberInputControl />
                  <NumberInputIncrement aria-label={`Move one more ${item.name}`}>
                    <PlusIcon aria-hidden="true" />
                  </NumberInputIncrement>
                </NumberInputGroup>
              </NumberInput>
            </Field>
          ))}
        </div>
      ) : null}
      <Listbox aria-label="Move to" value={destination} onValueChange={setDestination} className="tui-move-list">
        {places.map(({ node, guide }) => {
          const here = items.every((item) => item.portfolioId === node.portfolio.id)
          // Binders hold raw singles only.
          const noFit = node.role === "binder" && items.some((item) => !fitsBinder(item.kind))
          return (
            <ListboxItem key={node.portfolio.id} value={node.portfolio.id} disabled={here || noFit}>
              <span className="tui-tree-guide">{guide}</span>
              <span className="min-w-0 flex-1 truncate">{node.portfolio.name}</span>
              <span className="tui-dim">{roleLabel(node.role)}</span>
            </ListboxItem>
          )
        })}
      </Listbox>
      {places.length === 0 && <p className="tui-empty">Make a collection, folder, or bin first.</p>}
      <div className="tui-sale-actions">
        <DialogClose>Cancel</DialogClose>
        <Button data-variant="solid" aria-label="Confirm move" disabled={!destination || pending} onClick={() => commit()}>
          {pending ? "Moving…" : "Move"}
        </Button>
      </div>
    </>
  )
}
