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
import { toast } from "@ui-sdk/react/toast"
import { useEffect, useRef, useState } from "react"
import { addCardsToBinder, savePortfolio } from "@/app/actions"
import { STICKER_PRESETS, orderedCards, pageCards, pocketPages, pocketsOf } from "@/lib/binder"
import type { LocatedItem } from "@/lib/queries"
import type { BinderConfig, BinderSticker, Portfolio } from "@/lib/types"
import { BinderCover, StickerMark } from "./binder-cover"

export function BinderView({
  portfolio,
  cards,
  singles,
  onInspect,
  onBack,
  opening = false,
  customize = false,
}: {
  portfolio: Portfolio
  cards: LocatedItem[]
  singles: LocatedItem[]
  onInspect: (id: string) => void
  // Back to the bookcase this binder was opened from: [bookcase] and Escape.
  onBack?: () => void
  // Opened from the shelf: the cover turns open onto the first spread.
  opening?: boolean
  // Start with the cover customizer open.
  customize?: boolean
}) {
  const binder = portfolio.binder
  if (!binder) return null
  return (
    <BinderDesk
      key={portfolio.id}
      portfolio={portfolio}
      binder={binder}
      cards={cards}
      singles={singles}
      onInspect={onInspect}
      onBack={onBack}
      opening={opening && !customize}
      customize={customize}
    />
  )
}

type Turn = { from: number; to: number; p: number; dragging: boolean }

function BinderDesk({
  portfolio,
  binder,
  cards,
  singles,
  onInspect,
  onBack,
  opening,
  customize,
}: {
  portfolio: Portfolio
  binder: BinderConfig
  cards: LocatedItem[]
  singles: LocatedItem[]
  onInspect: (id: string) => void
  onBack?: () => void
  opening: boolean
  customize: boolean
}) {
  const ordered = orderedCards(cards, binder.slots)
  const perPage = pocketsOf(binder.grid)
  const sheets = pocketPages(ordered.length, perPage)
  const [index, setIndex] = useState(0)
  const [turn, setTurn] = useState<Turn | null>(null)
  const [narrow, setNarrow] = useState(false)
  const [adding, setAdding] = useState(false)
  const [customizing, setCustomizing] = useState(customize)
  const desk = useRef<HTMLElement>(null)
  const spread = narrow ? 1 : 2
  const maxIndex = Math.max(1, Math.ceil(sheets / spread))

  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 720px)")
    if (!media) return
    const apply = () => setNarrow(media.matches)
    apply()
    media.addEventListener("change", apply)
    return () => media.removeEventListener("change", apply)
  }, [])

  // Opened from the shelf: show the closed cover for a beat, then turn it.
  useEffect(() => {
    if (!opening) return
    desk.current?.focus({ preventScroll: true })
    const timer = setTimeout(() => turnTo(1), 160)
    return () => clearTimeout(timer)
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

  function turnTo(next: number) {
    if (turn?.dragging) return
    // A turn still in the air lands at once, and the next starts from where it was going.
    const from = turn ? turn.to : index
    const to = Math.min(maxIndex, Math.max(0, next))
    if (to === from) return
    if (reduced() || typeof window.requestAnimationFrame !== "function") {
      setTurn(null)
      setIndex(to)
      return
    }
    if (turn) setIndex(from)
    setTurn({ from, to, p: 0, dragging: false })
    // Next frame, so the leaf starts flat and the transition runs.
    requestAnimationFrame(() => requestAnimationFrame(() => setTurn((t) => (t ? { ...t, p: 1 } : t))))
  }

  // transitionend is the cue, but it never comes when the leaf is already where it was let go (or in tests).
  useEffect(() => {
    if (!turn || turn.dragging) return
    const timer = window.setTimeout(settle, 750)
    return () => window.clearTimeout(timer)
  }, [turn])

  function settle() {
    setTurn((t) => {
      if (!t || t.dragging) return t
      if (t.p >= 1) setIndex(t.to)
      return null
    })
  }

  const page = (sheet: number) =>
    sheet >= 0 && sheet < sheets ? (
      <PocketPage binder={binder} cards={pageCards(ordered, perPage, sheet)} page={sheet} onInspect={onInspect} onAdd={() => setAdding(true)} />
    ) : (
      <div className="binder-page is-blank" />
    )
  const cover = <BinderCover name={portfolio.name} binder={binder} />
  // What lies open at a given index: the cover alone at 0, then two pockets pages (one on a phone).
  const halves = (at: number): { left: React.ReactNode; right: React.ReactNode } => {
    if (at === 0) return { left: null, right: cover }
    const first = (at - 1) * spread
    return narrow ? { left: null, right: page(first) } : { left: page(first), right: page(first + 1) }
  }

  const shown = turn ? turn.to : index
  const label = shown === 0 ? "Cover" : `Page ${(shown - 1) * spread + 1} of ${sheets}`

  return (
    <section
      ref={desk}
      tabIndex={-1}
      className="binder-desk"
      aria-label={`${portfolio.name} binder`}
      onKeyDown={(event) => {
        // Keys pressed in its dialogs (rendered elsewhere in the page) aren't for the pages.
        if (!event.currentTarget.contains(event.target as Node) || adding || customizing) return
        if (event.key === "ArrowRight") turnTo(shown + 1)
        if (event.key === "ArrowLeft") turnTo(shown - 1)
        if (event.key === "Escape" && onBack) {
          event.preventDefault()
          onBack()
        }
      }}
    >
      <header className="tui-panel-head binder-desk-bar">
        <div>
          <h2>{portfolio.name.toLowerCase()}</h2>
          <p className="tui-dim">
            {binder.style} · {binder.grid.replace("x", "×")} · {ordered.length} cards · {label.toLowerCase()}
          </p>
        </div>
        <div className="binder-desk-actions">
          {onBack && (
            <Button className="tui-text-btn" aria-label="Back to the bookcase" onClick={onBack}>
              [bookcase]
            </Button>
          )}
          <Button className="tui-text-btn" aria-label="Previous page" onClick={() => turnTo(shown - 1)} disabled={shown === 0}>
            [← prev]
          </Button>
          <Button className="tui-text-btn" aria-label="Next page" onClick={() => turnTo(shown + 1)} disabled={shown >= maxIndex}>
            [next →]
          </Button>
          <Button className="tui-text-btn" aria-label="Customize cover" onClick={() => setCustomizing(true)}>
            [cover]
          </Button>
          <Button className="tui-text-btn" aria-label="Add cards" onClick={() => setAdding(true)}>
            [+ add cards]
          </Button>
          <Button className="tui-text-btn" aria-label="Add all singles" onClick={() => file(portfolio.id, singles.map((card) => card.id))}>
            [+ add all singles]
          </Button>
        </div>
      </header>
      <FlipStage
        binder={binder}
        narrow={narrow}
        index={index}
        maxIndex={maxIndex}
        turn={turn}
        halves={halves}
        onDrag={setTurn}
        onSettle={settle}
      />
      <p className="sr-only" aria-live="polite">
        {label}
      </p>
      {adding && (
        <AddCards
          singles={singles}
          onClose={() => setAdding(false)}
          onAdd={async (ids) => {
            await file(portfolio.id, ids)
            setAdding(false)
          }}
        />
      )}
      {customizing && (
        <CustomizeCover
          portfolio={portfolio}
          binder={binder}
          onClose={() => setCustomizing(false)}
        />
      )}
    </section>
  )
}

async function file(binderId: string, ids: string[]) {
  if (ids.length === 0) {
    toast("No singles outside this binder")
    return
  }
  const result = await addCardsToBinder(binderId, ids)
  if (!result.ok) {
    toast.error("Couldn't add cards", { description: result.error })
    return
  }
  toast(`Filed ${result.data.filed} into the binder`)
}

function PocketPage({
  binder,
  cards,
  page,
  onInspect,
  onAdd,
}: {
  binder: BinderConfig
  cards: LocatedItem[]
  page: number
  onInspect: (id: string) => void
  onAdd: () => void
}) {
  const side = Number(binder.grid[0])
  const slots = Array.from({ length: side * side }, (_, index) => cards[index] ?? null)
  return (
    <div className={`binder-page ${binder.style === "toploader" ? "is-toploader" : "is-sleeve"}`} style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))` }}>
      {slots.map((card, index) =>
        card ? (
          <button key={card.id} type="button" className="binder-pocket" aria-label={`Open ${card.name}`} onClick={() => onInspect(card.id)}>
            {card.imageUrl ? <img src={card.imageUrl} alt="" /> : <span>{card.name}</span>}
          </button>
        ) : (
          <button key={`empty-${page}-${index}`} type="button" className="binder-pocket is-empty" aria-label={`Add a card to pocket ${page * side * side + index + 1}`} onClick={onAdd}>
            +
          </button>
        ),
      )}
    </div>
  )
}

// The open binder. A page turns on the spine: forward, the right-hand page lifts and lays over
// to the left, showing the next spread's left page on its back; back, the reverse. On a phone,
// one page shows and turns away to the left. Drag a page to turn it by hand.
function FlipStage({
  binder,
  narrow,
  index,
  maxIndex,
  turn,
  halves,
  onDrag,
  onSettle,
}: {
  binder: BinderConfig
  narrow: boolean
  index: number
  maxIndex: number
  turn: Turn | null
  halves: (at: number) => { left: React.ReactNode; right: React.ReactNode }
  onDrag: (turn: Turn | null) => void
  onSettle: () => void
}) {
  const origin = useRef<{ x: number; t: number; width: number; forward: boolean } | null>(null)

  // A drag only becomes a page turn once it has moved, so a tap on a pocket still opens the card.
  function pointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (turn) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const forward = narrow || event.clientX > bounds.left + bounds.width / 2
    origin.current = { x: event.clientX, t: performance.now(), width: narrow ? bounds.width : bounds.width / 2, forward }
  }

  function pointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const start = origin.current
    if (!start) return
    const dx = event.clientX - start.x
    if (!turn) {
      if (Math.abs(dx) < 10) return
      const forward = narrow ? dx < 0 : start.forward
      const to = index + (forward ? 1 : -1)
      if (to < 0 || to > maxIndex) {
        origin.current = null
        return
      }
      event.currentTarget.setPointerCapture(event.pointerId)
      onDrag({ from: index, to, p: 0, dragging: true })
      return
    }
    if (!turn.dragging) return
    const delta = dx / start.width / (narrow ? 1 : 2)
    const p = Math.min(1, Math.max(0, turn.to > turn.from ? -delta : delta))
    onDrag({ ...turn, p })
  }

  function pointerUp() {
    const start = origin.current
    origin.current = null
    if (!start || !turn?.dragging) return
    const dt = Math.max(1, performance.now() - start.t)
    const done = turn.p > 0.4 || turn.p / dt > 0.0012
    if (turn.p === 0) {
      onDrag(null)
      return
    }
    onDrag({ ...turn, dragging: false, p: done ? 1 : 0 })
  }

  const forward = turn ? turn.to > turn.from : true
  // Forward from i: the left page stays, the next spread's right page lies under the turning
  // page, which shows this right page on its front and the next left page on its back. Back from
  // i is the mirror image.
  const earlier = halves(turn ? Math.min(turn.from, turn.to) : index)
  const later = turn ? halves(Math.max(turn.from, turn.to)) : earlier
  // On a phone, the page turning forward uncovers the next; turning back, the earlier page swings in over this one.
  const under = turn && narrow ? halves(forward ? turn.to : turn.from).right : null
  const leafFront = turn ? (narrow ? (forward ? halves(turn.from).right : halves(turn.to).right) : forward ? earlier.right : later.left) : null
  const leafBack = turn && !narrow ? (forward ? later.left : earlier.right) : null
  const angle = turn ? (narrow ? -180 * (forward ? turn.p : 1 - turn.p) : (forward ? -180 : 180) * turn.p) : 0

  return (
    <div
      className={`binder-stage ${binder.style === "toploader" ? "is-toploader" : ""} ${narrow ? "is-narrow" : ""}`}
      style={{ ["--n" as string]: binder.grid[0] }}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerUp}
      onPointerCancel={() => turn?.dragging && onDrag({ ...turn, dragging: false, p: 0 })}
    >
      <div className={`binder-book ${index === 0 && !turn ? "is-closed" : ""}`}>
        {!narrow && (
          <>
            <div className={`binder-stack is-left ${binder.style === "toploader" ? "is-thick" : ""}`} />
            <div className={`binder-stack is-right ${binder.style === "toploader" ? "is-thick" : ""}`} />
          </>
        )}
        {!narrow && <div className="binder-half is-left">{earlier.left}</div>}
        <div className="binder-half is-right">{narrow ? (turn ? under : earlier.right) : later.right}</div>
        {!narrow && (earlier.left || turn) && <div className="binder-gutter" />}
        {turn && (
          <div
            className={`binder-leaf ${narrow ? "is-whole" : forward ? "is-right" : "is-left"} ${turn.dragging ? "is-dragging" : ""}`}
            style={{ transform: `rotateY(${angle}deg)`, ["--turn" as string]: String(turn.p) }}
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && event.propertyName === "transform") onSettle()
            }}
          >
            <div className="binder-face">{leafFront}</div>
            <div className="binder-face is-back">{leafBack}</div>
          </div>
        )}
      </div>
    </div>
  )
}

function AddCards({
  singles,
  onClose,
  onAdd,
}: {
  singles: LocatedItem[]
  onClose: () => void
  onAdd: (ids: string[]) => Promise<void>
}) {
  const [picked, setPicked] = useState<string[]>([])
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogBackdrop className="tui-backdrop" />
      <DialogContent className="tui-sheet">
        <DialogTitle>add singles</DialogTitle>
        <DialogDescription>Move singles into this binder. Sealed product stays on the shelf.</DialogDescription>
        {singles.length === 0 ? (
          <p className="tui-empty">No singles outside this binder.</p>
        ) : (
          <ul className="binder-pick">
            {singles.map((card) => (
              <li key={card.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={picked.includes(card.id)}
                    onChange={(event) => setPicked((current) => (event.target.checked ? [...current, card.id] : current.filter((id) => id !== card.id)))}
                  />
                  {card.name}
                </label>
              </li>
            ))}
          </ul>
        )}
        <div className="tui-sale-actions">
          <DialogClose>Cancel</DialogClose>
          <Button data-variant="solid" aria-label="Add selected singles" disabled={picked.length === 0} onClick={() => onAdd(picked)}>
            add selected
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function CustomizeCover({ portfolio, binder, onClose }: { portfolio: Portfolio; binder: BinderConfig; onClose: () => void }) {
  const [draft, setDraft] = useState(binder)
  const [pending, setPending] = useState(false)
  const cover = useRef<HTMLDivElement>(null)

  function moveSticker(id: string, event: React.PointerEvent<HTMLButtonElement>) {
    const bounds = cover.current?.getBoundingClientRect()
    if (!bounds) return
    const x = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width))
    const y = Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height))
    setDraft((current) => ({
      ...current,
      stickers: current.stickers.map((sticker) => (sticker.id === id ? { ...sticker, x, y } : sticker)),
    }))
  }

  function patch(id: string, next: Partial<BinderSticker>) {
    setDraft((current) => ({
      ...current,
      stickers: current.stickers.map((sticker) => (sticker.id === id ? { ...sticker, ...next } : sticker)),
    }))
  }

  async function save() {
    const data = new FormData()
    data.set("id", portfolio.id)
    data.set("name", portfolio.name)
    data.set("description", portfolio.description)
    data.set("parentId", portfolio.parentId ?? "root")
    data.set("place", "binder")
    data.set("grid", draft.grid)
    data.set("style", draft.style)
    data.set("texture", draft.texture)
    data.set("coverColor", draft.coverColor)
    data.set("spine", draft.spine)
    data.set("stickers", JSON.stringify(draft.stickers))
    data.set("slots", JSON.stringify(draft.slots))
    setPending(true)
    const result = await savePortfolio(data)
    setPending(false)
    if (!result.ok) {
      toast.error("Couldn't save the cover", { description: result.error })
      return
    }
    toast("Cover saved")
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogBackdrop className="tui-backdrop" />
      <DialogContent className="tui-sheet tui-sheet-wide">
        <DialogTitle>customize cover</DialogTitle>
        <DialogDescription>Color, texture, spine, and stickers stay on this binder.</DialogDescription>
        <div className="binder-customize">
          <div ref={cover} className="binder-customize-cover">
            <BinderCover name={portfolio.name} binder={{ ...draft, stickers: [] }} />
            {draft.stickers.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                className="binder-drag"
                style={{ left: `${sticker.x * 100}%`, top: `${sticker.y * 100}%` }}
                aria-label={`Drag ${sticker.label || sticker.stickerId}`}
                onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
                onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && moveSticker(sticker.id, event)}
              >
                <StickerMark sticker={{ ...sticker, x: 0.5, y: 0.5 }} />
              </button>
            ))}
          </div>
          <div className="binder-customize-fields">
            <Field>
              <FieldLabel>Grid</FieldLabel>
              <select aria-label="Grid" value={draft.grid} onChange={(event) => setDraft({ ...draft, grid: event.target.value as BinderConfig["grid"] })}>
                <option value="2x2">2x2</option>
                <option value="3x3">3x3</option>
                <option value="4x4">4x4</option>
              </select>
            </Field>
            <Field>
              <FieldLabel>Binder style</FieldLabel>
              <select aria-label="Binder style" value={draft.style} onChange={(event) => setDraft({ ...draft, style: event.target.value as BinderConfig["style"] })}>
                <option value="regular">Regular sleeves</option>
                <option value="toploader">Toploader</option>
              </select>
            </Field>
            <Field>
              <FieldLabel>Cover texture</FieldLabel>
              <select aria-label="Cover texture" value={draft.texture} onChange={(event) => setDraft({ ...draft, texture: event.target.value as BinderConfig["texture"] })}>
                <option value="leather">leather</option>
                <option value="vinyl">vinyl</option>
                <option value="nylon">nylon</option>
                <option value="carbon">carbon</option>
                <option value="linen">linen</option>
                <option value="holo">holo</option>
              </select>
            </Field>
            <Field>
              <FieldLabel>Cover color</FieldLabel>
              <input aria-label="Cover color" type="color" value={draft.coverColor} onChange={(event) => setDraft({ ...draft, coverColor: event.target.value })} />
            </Field>
            <Field>
              <FieldLabel>Spine label</FieldLabel>
              <input aria-label="Spine label" value={draft.spine} onChange={(event) => setDraft({ ...draft, spine: event.target.value.slice(0, 24) })} />
            </Field>
            <div className="binder-sticker-tools">
              {STICKER_PRESETS.map((preset) => (
                <Button
                  key={preset.id}
                  className="tui-text-btn"
                  aria-label={`Add ${preset.label} sticker`}
                  onClick={() =>
                    setDraft((current) => ({
                      ...current,
                      stickers: [
                        ...current.stickers,
                        { id: `s${current.stickers.length + 1}-${preset.id}`, stickerId: preset.id, label: preset.label, x: 0.3 + (current.stickers.length % 4) * 0.15, y: 0.35, scale: 1, rotation: preset.id.startsWith("tape") ? -8 : 0 },
                      ],
                    }))
                  }
                >
                  {preset.label}
                </Button>
              ))}
            </div>
            <ul className="binder-sticker-list">
              {draft.stickers.map((sticker) => (
                <li key={sticker.id}>
                  <span>{sticker.label || sticker.stickerId}</span>
                  <Button className="tui-text-btn" aria-label={`Enlarge ${sticker.label || sticker.stickerId}`} onClick={() => patch(sticker.id, { scale: Math.min(2.4, sticker.scale + 0.2) })}>
                    [+]
                  </Button>
                  <Button className="tui-text-btn" aria-label={`Shrink ${sticker.label || sticker.stickerId}`} onClick={() => patch(sticker.id, { scale: Math.max(0.4, sticker.scale - 0.2) })}>
                    [−]
                  </Button>
                  <Button className="tui-text-btn" aria-label={`Rotate ${sticker.label || sticker.stickerId}`} onClick={() => patch(sticker.id, { rotation: Math.max(-180, Math.min(180, sticker.rotation + 15)) })}>
                    [rotate]
                  </Button>
                  <Button className="tui-text-btn" aria-label={`Delete ${sticker.label || sticker.stickerId}`} onClick={() => setDraft((current) => ({ ...current, stickers: current.stickers.filter((entry) => entry.id !== sticker.id) }))}>
                    [delete]
                  </Button>
                </li>
              ))}
            </ul>
            <Button data-variant="solid" aria-label="Save cover" disabled={pending} onClick={() => save()}>
              {pending ? "Saving…" : "Save cover"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
