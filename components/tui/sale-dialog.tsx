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
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input"
import { MinusIcon, PlusIcon } from "lucide-react"
import { useState } from "react"
import { setItemQuantity } from "@/app/actions"
import type { Item } from "@/lib/types"
import { removeWithUndo } from "../item-row"

export function SaleDialog({ item, onDone }: { item: Item | null; onDone: () => void }) {
  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onDone()}>
      <DialogBackdrop className="tui-backdrop" />
      <DialogContent className="tui-sheet tui-sale">
        {item ? <SaleForm key={item.id} item={item} onDone={onDone} /> : <DialogTitle className="sr-only">Log a sale</DialogTitle>}
      </DialogContent>
    </Dialog>
  )
}

function SaleForm({ item, onDone }: { item: Item; onDone: () => void }) {
  const [copies, setCopies] = useState<number | null>(1)
  const sold = copies ?? 0
  const clears = sold >= item.quantity && item.quantity > 0

  async function commit() {
    if (sold < 1) return
    if (clears) {
      await removeWithUndo(item)
      onDone()
      return
    }
    const result = await setItemQuantity(item.id, item.quantity - sold)
    if (result.ok) onDone()
  }

  return (
    <>
      <DialogTitle>Log a sale</DialogTitle>
      <DialogDescription>
        Take copies of {item.name} out of the vault. Selling the last {item.quantity === 1 ? "copy" : "copies"} removes
        the row.
      </DialogDescription>
      <Field>
        <FieldLabel>Copies sold</FieldLabel>
        <NumberInput value={copies} onValueChange={setCopies} min={1} max={item.quantity}>
          <NumberInputGroup>
            <NumberInputDecrement aria-label={`Sell one fewer ${item.name}`}>
              <MinusIcon aria-hidden="true" />
            </NumberInputDecrement>
            <NumberInputControl />
            <NumberInputIncrement aria-label={`Sell one more ${item.name}`}>
              <PlusIcon aria-hidden="true" />
            </NumberInputIncrement>
          </NumberInputGroup>
        </NumberInput>
      </Field>
      <div className="tui-sale-actions">
        <DialogClose>Cancel</DialogClose>
        <Button
          data-variant="solid"
          disabled={sold < 1}
          aria-label={clears ? `Remove the last copies of ${item.name}` : `Confirm sale of ${item.name}`}
          data-agent-confirm={clears ? `Removes ${item.name} from your collection` : undefined}
          onClick={() => commit()}
        >
          {clears ? "Remove the last copies" : "Log sale"}
        </Button>
      </div>
    </>
  )
}
