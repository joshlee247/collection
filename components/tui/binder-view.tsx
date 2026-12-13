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
}: {
  portfolio: Portfolio
  cards: LocatedItem[]
  singles: LocatedItem[]
  onInspect: (id: string) => void
}) {
  const binder = portfolio.binder
  if (!binder) return null
  return <BinderDesk key={portfolio.id} portfolio={portfolio} binder={binder} cards={cards} singles={singles} onInspect={onInspect} />
}

function BinderDesk({
  portfolio,
  binder,
  cards,
  singles,
  onInspect,
}: {
  portfolio: Portfolio
  binder: BinderConfig
  cards: LocatedItem[]
  singles: LocatedItem[]
  onInspect: (id: string) => void
}) {
  const ordered = orderedCards(cards, binder.slots)
  const perPage = pocketsOf(binder.grid)
  const sheets = pocketPages(ordered.length, perPage)
  const [index, setIndex] = useState(0)
  const [narrow, setNarrow] = useState(false)
  const [adding, setAdding] = useState(false)
  const [customizing, setCustomizing] = useState(false)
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

  function go(next: number) {
    setIndex(Math.min(maxIndex, Math.max(0, next)))
  }

  const leftSheet = index === 0 ? -1 : (index - 1) * spread
  const rightSheet = index === 0 ? -1 : leftSheet + (narrow ? 0 : 1)

  return (
    <section className="binder-desk" aria-label={`${portfolio.name} binder`} onKeyDown={(event) => {
      if (event.key === "ArrowRight") go(index + 1)
      if (event.key === "ArrowLeft") go(index - 1)
    }}>
      <header className="tui-panel-head binder-desk-bar">
        <div>
          <h2>{portfolio.name.toLowerCase()}</h2>
          <p className="tui-dim">
            {binder.style} · {binder.grid} · {ordered.length} cards
            {index === 0 ? " · cover" : ` · page ${leftSheet + 1}`}
          </p>
        </div>
        <div className="binder-desk-actions">
          <Button className="tui-text-btn" aria-label="Previous page" onClick={() => go(index - 1)} disabled={index === 0}>
            [← prev]
          </Button>
          <Button className="tui-text-btn" aria-label="Next page" onClick={() => go(index + 1)} disabled={index >= maxIndex}>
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
        index={index}
        maxIndex={maxIndex}
        onIndex={go}
        binder={binder}
        name={portfolio.name}
        showCover={index === 0}
        left={leftSheet >= 0 ? <PocketPage binder={binder} cards={pageCards(ordered, perPage, leftSheet)} page={leftSheet} onInspect={onInspect} onAdd={() => setAdding(true)} /> : null}
        right={!narrow && rightSheet >= 0 && rightSheet < sheets && rightSheet !== leftSheet ? <PocketPage binder={binder} cards={pageCards(ordered, perPage, rightSheet)} page={rightSheet} onInspect={onInspect} onAdd={() => setAdding(true)} /> : null}
      />
      <p className="sr-only" aria-live="polite">
        {index === 0 ? "Cover" : `Page ${leftSheet + 1} of ${sheets}`}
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

function FlipStage({
  index,
  maxIndex,
  onIndex,
  binder,
  name,
  showCover,
  left,
  right,
}: {
  index: number
  maxIndex: number
  onIndex: (index: number) => void
  binder: BinderConfig
  name: string
  showCover: boolean
  left: React.ReactNode
  right: React.ReactNode
}) {
  const [drag, setDrag] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const [live, setLive] = useState(false)
  const origin = useRef({ x: 0, t: 0 })

  function pointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    const forward = event.clientX > bounds.left + bounds.width / 2
    if (forward && index >= maxIndex) return
    if (!forward && index <= 0) return
    origin.current = { x: event.clientX, t: performance.now() }
    setDir(forward ? 1 : -1)
    setDrag(0)
    setLive(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function pointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!live) return
    const width = event.currentTarget.getBoundingClientRect().width || 1
    const delta = (event.clientX - origin.current.x) / width
    const amount = dir === 1 ? Math.min(1, Math.max(0, -delta)) : Math.min(1, Math.max(0, delta))
    setDrag(amount)
  }

  function pointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!live) return
    const dt = Math.max(1, performance.now() - origin.current.t)
    const velocity = drag / dt
    setLive(false)
    if (drag > 0.42 || velocity > 0.0015) onIndex(index + dir)
    setDrag(0)
  }

  const angle = dir * -180 * drag
  return (
    <div
      className={`binder-stage ${binder.style === "toploader" ? "is-toploader" : ""}`}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerUp}
      onPointerCancel={() => { setLive(false); setDrag(0) }}
    >
      <div className="binder-book">
        <div className={`binder-stack is-left ${binder.style === "toploader" ? "is-thick" : ""}`} />
        <div className="binder-gutter" />
        <div className={`binder-stack is-right ${binder.style === "toploader" ? "is-thick" : ""}`} />
        {showCover ? (
          <div className="binder-open-cover">
            <BinderCover name={name} binder={binder} />
          </div>
        ) : (
          <div className={`binder-spread ${right ? "" : "is-single"}`}>
            <div className="binder-leaf-static">{left}</div>
            <div className="binder-leaf-static">{right}</div>
          </div>
        )}
        {live && (
          <div className="binder-leaf" style={{ transform: `rotateY(${angle}deg)`, ["--turn" as string]: String(drag) }}>
            <div className="binder-face">{dir === 1 ? (showCover ? <BinderCover name={name} binder={binder} /> : right) : left}</div>
            <div className="binder-face is-back binder-shade" />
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
