"use client"

import { Button } from "@ui-sdk/react/button"
import { formatMoney } from "@/lib/format"
import type { LocatedItem } from "@/lib/queries"
import { figuresOf, formatPercent } from "@/lib/tui"
import { HoloCard, SealedBox, Slab } from "../item-visuals"

export function GridView({
  items,
  onInspect,
  onMove,
  empty,
}: {
  items: LocatedItem[]
  onInspect: (item: LocatedItem) => void
  onMove: (items: LocatedItem[]) => void
  empty: "none" | "filtered" | null
}) {
  if (empty === "none") return <p className="tui-empty tui-grid-empty">Nothing here yet. Use + Add to put a card, slab, or sealed product in this place.</p>
  if (empty === "filtered") return <p className="tui-empty tui-grid-empty">No matches.</p>

  return (
    <ul className="tui-grid" aria-label="Item grid">
      {items.map((item) => {
        const figures = figuresOf(item)
        return (
          <li key={item.id} className="tui-grid-card">
            <Button
              data-variant="bare"
              className="tui-grid-open"
              aria-label={`Open ${item.name}`}
              onClick={() => onInspect(item)}
            >
              <span className="tui-grid-art">
                {item.kind === "graded" ? <Slab item={item} /> : item.kind === "sealed" ? <SealedBox item={item} /> : <HoloCard item={item} />}
              </span>
              <span className="tui-grid-name">{item.name}</span>
              <span className="tui-dim">{item.location || item.set || "—"}</span>
              <span className="tui-grid-value">
                {formatMoney(figures.value)}
                <span className={figures.gain !== null && figures.gain < 0 ? "tui-loss" : "tui-gain"}>
                  {" "}
                  {formatPercent(figures.percent)}
                </span>
              </span>
            </Button>
            <Button className="tui-text-btn" aria-label={`Move ${item.name}`} onClick={() => onMove([item])}>
              Move
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
