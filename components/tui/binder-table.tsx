"use client"

import { Button } from "@ui-sdk/react/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { toast } from "@ui-sdk/react/toast"
import { CheckIcon, MinusIcon } from "lucide-react"
import { useState } from "react"
import { deleteItems, moveItems, undoDeleteItems } from "@/app/actions"
import { formatMoney } from "@/lib/format"
import type { LocatedItem } from "@/lib/queries"
import { figuresOf, formatPercent } from "@/lib/tui"
import { removeWithUndo } from "../item-row"

export type BinderTableActions = {
  onInspect: (id: string) => void
  onEdit?: (item: LocatedItem) => void
  onMove?: (items: LocatedItem[]) => void
}

// Where a card sits: page, then its pocket on that page, counting across and down.
export function pocketLabel(index: number, perPage: number) {
  return `p${Math.floor(index / perPage) + 1} · ${(index % perPage) + 1}`
}

async function removeAll(items: LocatedItem[]) {
  if (items.length === 1) return removeWithUndo(items[0])
  const result = await deleteItems(items.map((item) => item.id))
  if (!result.ok) {
    toast.error("Couldn't remove them", { description: result.error })
    return
  }
  toast(`Removed ${items.length} cards`, {
    duration: 8000,
    action: {
      label: "Undo",
      onAction: async () => {
        const undo = await undoDeleteItems(result.data)
        if (!undo.ok) toast.error("Couldn't undo", { description: undo.error })
      },
    },
  })
}

// Out of the binder, back to the place it sits in.
async function takeOut(items: LocatedItem[], homeId: string) {
  const result = await moveItems(items.map((item) => ({ id: item.id, quantity: item.quantity })), homeId)
  if (!result.ok) {
    toast.error("Couldn't take them out", { description: result.error })
    return
  }
  toast(`Took ${result.data.moved} out to ${result.data.destination}`)
}

// The binder as a list of its pockets, in order, for quick edits, moves and removals.
export function BinderTable({
  cards,
  perPage,
  homeId,
  onInspect,
  onEdit,
  onMove,
}: BinderTableActions & {
  cards: LocatedItem[]
  perPage: number
  // The place the binder sits in, where [take out] puts cards. None for a binder at the top.
  homeId: string | null
}) {
  const [checked, setChecked] = useState<string[]>([])
  const live = checked.filter((id) => cards.some((card) => card.id === id))
  const chosen = cards.filter((card) => live.includes(card.id))
  const all = cards.length > 0 && live.length === cards.length
  const total = cards.reduce((sum, card) => sum + figuresOf(card).value, 0)

  if (cards.length === 0) return <p className="tui-empty binder-table-empty">No cards in this binder yet. [+ add cards] files singles into it.</p>

  return (
    <div className="binder-table">
      <div className="binder-table-tools" role="toolbar" aria-label="Selected cards">
        <Checkbox
          checked={all ? true : live.length > 0 ? "indeterminate" : false}
          onCheckedChange={(value) => setChecked(value === true ? cards.map((card) => card.id) : [])}
          aria-label="Select every card"
        >
          <CheckboxIndicator>
            {(state) => (state.indeterminate ? <MinusIcon aria-hidden="true" /> : <CheckIcon aria-hidden="true" />)}
          </CheckboxIndicator>
        </Checkbox>
        {live.length > 0 ? (
          <>
            <span>{live.length} selected</span>
            {onMove && (
              <Button className="tui-text-btn" aria-label="Move selected cards" onClick={() => onMove(chosen)}>
                [move]
              </Button>
            )}
            {homeId && (
              <Button
                className="tui-text-btn"
                aria-label="Take selected cards out of the binder"
                onClick={async () => {
                  await takeOut(chosen, homeId)
                  setChecked([])
                }}
              >
                [take out]
              </Button>
            )}
            <Button
              className="tui-text-btn tui-danger"
              aria-label="Remove selected cards"
              onClick={async () => {
                await removeAll(chosen)
                setChecked([])
              }}
            >
              [remove]
            </Button>
            <Button className="tui-text-btn" aria-label="Clear the selection" onClick={() => setChecked([])}>
              [clear]
            </Button>
          </>
        ) : (
          <span className="tui-dim">
            {cards.length} cards · {formatMoney(total)}
          </span>
        )}
      </div>
      <div className="binder-table-row binder-table-head" aria-hidden="true">
        <span />
        <span>pocket</span>
        <span />
        <span>card</span>
        <span className="binder-table-num">qty</span>
        <span className="binder-table-num">value</span>
        <span className="binder-table-num binder-table-gain">gain</span>
        <span />
      </div>
      <ul className="binder-table-list" aria-label="Cards in the binder">
        {cards.map((card, index) => {
          const figures = figuresOf(card)
          const detail = [card.set, card.number && `#${card.number}`, card.condition].filter(Boolean).join(" · ")
          return (
            <li key={card.id} className={`binder-table-row ${live.includes(card.id) ? "is-checked" : ""}`}>
              <Checkbox
                checked={live.includes(card.id)}
                onCheckedChange={(value) => setChecked((current) => (value === true ? [...current, card.id] : current.filter((id) => id !== card.id)))}
                aria-label={`Select ${card.name}`}
              >
                <CheckboxIndicator>
                  <CheckIcon aria-hidden="true" />
                </CheckboxIndicator>
              </Checkbox>
              <span className="binder-table-pocket tui-dim">{pocketLabel(index, perPage)}</span>
              <span className="binder-table-thumb" aria-hidden="true">
                {card.imageUrl ? <img src={card.imageUrl} alt="" loading="lazy" /> : null}
              </span>
              <button type="button" className="binder-table-card" aria-label={`Open ${card.name}`} onClick={() => onInspect(card.id)}>
                <span className="binder-table-name">{card.name}</span>
                {detail && <span className="tui-dim">{detail}</span>}
              </button>
              <span className="binder-table-num binder-table-qty">{card.quantity}</span>
              <span className="binder-table-num">{formatMoney(figures.value)}</span>
              <span className={`binder-table-num binder-table-gain ${figures.gain !== null && figures.gain < 0 ? "tui-loss" : "tui-gain"}`}>
                {formatPercent(figures.percent)}
              </span>
              <span className="binder-table-actions">
                {onEdit && (
                  <Button className="tui-text-btn" aria-label={`Edit ${card.name}`} onClick={() => onEdit(card)}>
                    [edit]
                  </Button>
                )}
                {onMove && (
                  <Button className="tui-text-btn" aria-label={`Move ${card.name}`} onClick={() => onMove([card])}>
                    [move]
                  </Button>
                )}
                {homeId && (
                  <Button className="tui-text-btn" aria-label={`Take ${card.name} out of the binder`} onClick={() => takeOut([card], homeId)}>
                    [take out]
                  </Button>
                )}
                <Button className="tui-text-btn tui-danger" aria-label={`Remove ${card.name}`} onClick={() => removeAll([card])}>
                  [remove]
                </Button>
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
