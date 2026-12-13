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
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { toast } from "@ui-sdk/react/toast"
import { useEffect, useRef, useState } from "react"
import { addCardsToBinder, savePortfolio } from "@/app/actions"
import { STICKER_PRESETS, orderedCards, pageCards, pocketPages, pocketsOf } from "@/lib/binder"
import type { LocatedItem } from "@/lib/queries"
import type { BinderConfig, BinderSticker, Portfolio } from "@/lib/types"
import { BinderCover, BinderLiner, StickerMark } from "./binder-cover"
import { BookStage, type Leaf, type Opening, type Turn } from "./binder-book"
import { BinderTable } from "./binder-table"

type Layout = "book" | "table"
const LAYOUT_KEY = "vault-binder-layout"

export function BinderView({
  portfolio,
  cards,
  singles,
  onInspect,
  onEdit,
  onMove,
  onBack,
  opening = false,
  customize = false,
  stickers = false,
}: {
  portfolio: Portfolio
  cards: LocatedItem[]
  singles: LocatedItem[]
  onInspect: (id: string) => void
  // In the table: edit a card, or move cards somewhere else.
  onEdit?: (item: LocatedItem) => void
  onMove?: (items: LocatedItem[]) => void
  // Back to the bookcase this binder was opened from: [bookcase] and Escape.
  onBack?: () => void
  // Opened from the shelf: the shut binder shows its cover for a moment, then opens.
  opening?: boolean
  // Start with the cover customizer open.
  customize?: boolean
  // Start shut, decorating the cover with stickers.
  stickers?: boolean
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
      onEdit={onEdit}
      onMove={onMove}
      onBack={onBack}
      opening={opening && !customize && !stickers}
      customize={customize}
      stickers={stickers && !customize}
    />
  )
}

function BinderDesk({
  portfolio,
  binder,
  cards,
  singles,
  onInspect,
  onEdit,
  onMove,
  onBack,
  opening,
  customize,
  stickers,
}: {
  portfolio: Portfolio
  binder: BinderConfig
  cards: LocatedItem[]
  singles: LocatedItem[]
  onInspect: (id: string) => void
  onEdit?: (item: LocatedItem) => void
  onMove?: (items: LocatedItem[]) => void
  onBack?: () => void
  opening: boolean
  customize: boolean
  stickers: boolean
}) {
  const ordered = orderedCards(cards, binder.slots)
  const perPage = pocketsOf(binder.grid)
  const sheets = pocketPages(ordered.length, perPage)
  const [index, setIndex] = useState(0)
  const [turn, setTurn] = useState<Turn | null>(null)
  const [narrow, setNarrow] = useState(false)
  const [adding, setAdding] = useState(false)
  const [customizing, setCustomizing] = useState(customize)
  // The stickers being placed on the shut cover, or null when not decorating.
  const [draft, setDraft] = useState<BinderSticker[] | null>(stickers ? binder.stickers : null)
  const [chosen, setChosen] = useState<string | null>(null)
  // The pages as a book, or the pockets as a table for quick edits; remembered on this device.
  const [layout, setLayout] = useState<Layout>("book")
  const desk = useRef<HTMLElement>(null)
  // Two pages side by side open out of the cover; a phone shows one page at a time.
  const maxIndex = narrow ? sheets : Math.floor(sheets / 2) + 1

  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 720px)")
    if (!media) return
    const apply = () => setNarrow(media.matches)
    apply()
    media.addEventListener("change", apply)
    return () => media.removeEventListener("change", apply)
  }, [])

  useEffect(() => {
    if (opening || customize || stickers) return
    let saved: string | null = null
    try {
      saved = window.localStorage.getItem(LAYOUT_KEY)
    } catch {}
    if (saved === "table") requestAnimationFrame(() => setLayout("table"))
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function chooseLayout(next: Layout) {
    setLayout(next)
    if (next === "table") setDraft(null)
    try {
      window.localStorage.setItem(LAYOUT_KEY, next)
    } catch {}
  }

  // Opened from the shelf: the shut binder sits for a moment, so you see its cover, then opens.
  useEffect(() => {
    desk.current?.focus({ preventScroll: true })
    if (!opening) return
    const timer = setTimeout(() => turnTo(1), 550)
    return () => clearTimeout(timer)
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false

  function turnTo(next: number) {
    if (turn?.drag) return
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
    setTurn({ from, to, drag: false })
  }

  function settle(done: boolean) {
    if (turn && done) setIndex(turn.to)
    setTurn(null)
  }

  // Animation frames don't run in every environment (tests, a tab in the background); a turn
  // still lands after it should have finished.
  useEffect(() => {
    if (!turn || turn.drag) return
    const timer = window.setTimeout(() => settle(true), 1600)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn])

  const sheet = (n: number) =>
    n >= 0 && n < sheets ? (
      <div className="binder-sheet">
        <PocketPage binder={binder} cards={pageCards(ordered, perPage, n)} page={n} onInspect={onInspect} onAdd={() => setAdding(true)} />
      </div>
    ) : (
      <div className="binder-sheet">
        <div className={`binder-page is-blank ${binder.style === "toploader" ? "is-toploader" : "is-sleeve"}`} />
      </div>
    )
  const liner = (side: "front" | "back") => <BinderLiner name={portfolio.name} binder={binder} side={side} />
  const cover = (live: boolean) =>
    live && draft ? (
      <StickerBoard portfolio={portfolio} binder={binder} draft={draft} chosen={chosen} onChoose={setChosen} onChange={setDraft} />
    ) : live ? (
      <button type="button" className="binder-cover-btn" aria-label={`Open ${portfolio.name}`} onClick={() => turnTo(1)}>
        <BinderCover name={portfolio.name} binder={binder} />
      </button>
    ) : (
      <BinderCover name={portfolio.name} binder={binder} />
    )
  // Wide, the inside reads: front liner, page 1, page 2 … then the back liner.
  const leafSide = (k: number) => (k === 0 ? liner("front") : k <= sheets ? sheet(k - 1) : liner("back"))
  const opening_ = (at: number): Opening => {
    if (at === 0) return { left: null, right: cover(true) }
    if (narrow) return { left: null, right: sheet(at - 1) }
    return { left: leafSide(2 * at - 2), right: leafSide(2 * at - 1) }
  }
  const leaf = (at: number): Leaf => {
    if (narrow) return { front: at === 0 ? cover(false) : sheet(at - 1), back: at === 0 ? liner("front") : <div className="binder-sheet is-back" />, stiff: at === 0 }
    return { front: at === 0 ? cover(false) : leafSide(2 * at - 1), back: leafSide(2 * at), stiff: at === 0 }
  }

  const shown = turn ? turn.to : index
  const pagesAt = (at: number) => {
    if (at === 0) return []
    if (narrow) return [at]
    return [2 * at - 2, 2 * at - 1].filter((k) => k >= 1 && k <= sheets)
  }
  const visible = pagesAt(shown)
  const label = shown === 0 ? "Cover" : visible.length === 2 ? `Pages ${visible[0]}–${visible[1]} of ${sheets}` : `Page ${visible[0] ?? sheets} of ${sheets}`

  function decorate() {
    if (layout === "table") chooseLayout("book")
    setDraft(binder.stickers)
    turnTo(0)
  }

  return (
    <section
      ref={desk}
      tabIndex={-1}
      className={`binder-desk ${draft ? "is-decorating" : ""}`}
      aria-label={`${portfolio.name} binder`}
      style={{ ["--cover" as string]: binder.coverColor }}
      onKeyDown={(event) => {
        // Keys pressed in its dialogs (rendered elsewhere in the page) aren't for the pages.
        if (!event.currentTarget.contains(event.target as Node) || adding || customizing) return
        if (draft) {
          if (event.key === "Escape") {
            event.preventDefault()
            setDraft(null)
          }
          return
        }
        if (layout === "table") return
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
            {binder.style} · {binder.grid.replace("x", "×")} · {ordered.length} cards
          </p>
        </div>
        <div className="binder-desk-actions">
          <SegmentedControl aria-label="Binder layout" value={layout} onValueChange={(value) => value && chooseLayout(value as Layout)}>
            <SegmentedControlIndicator />
            <SegmentedControlItem value="book">book</SegmentedControlItem>
            <SegmentedControlItem value="table">table</SegmentedControlItem>
          </SegmentedControl>
          {onBack && (
            <Button className="tui-text-btn" aria-label="Back to the bookcase" onClick={onBack}>
              [bookcase]
            </Button>
          )}
          <Button className="tui-text-btn" aria-label="Decorate the cover with stickers" onClick={decorate} disabled={Boolean(draft)}>
            [stickers]
          </Button>
          <Button className="tui-text-btn" aria-label="Customize cover" onClick={() => setCustomizing(true)}>
            [cover]
          </Button>
          <Button className="tui-text-btn" aria-label="Add cards" onClick={() => setAdding(true)}>
            [+ add cards]
          </Button>
          <Button className="tui-text-btn" aria-label="Add all singles" onClick={() => file(portfolio.id, singles.map((card) => card.id))}>
            [+ all singles]
          </Button>
        </div>
      </header>
      {layout === "table" ? (
        <BinderTable
          cards={ordered}
          perPage={perPage}
          homeId={portfolio.parentId}
          onInspect={onInspect}
          onEdit={onEdit}
          onMove={onMove}
        />
      ) : (
      <>
      <BookStage
        narrow={narrow}
        thick={binder.style === "toploader"}
        index={index}
        maxIndex={maxIndex}
        turn={turn}
        opening={opening_}
        leaf={leaf}
        locked={Boolean(draft)}
        onBegin={setTurn}
        onSettle={settle}
      />
      <nav className="binder-pager" aria-label="Pages">
        <Button className="tui-text-btn" aria-label="Previous page" onClick={() => turnTo(shown - 1)} disabled={shown === 0 || Boolean(draft)}>
          [← prev]
        </Button>
        <span className="tui-dim" aria-hidden="true">{label.toLowerCase()}</span>
        <Button className="tui-text-btn" aria-label="Next page" onClick={() => turnTo(shown + 1)} disabled={shown >= maxIndex || Boolean(draft)}>
          [next →]
        </Button>
      </nav>
      {draft ? (
        <StickerTray
          portfolio={portfolio}
          binder={binder}
          draft={draft}
          chosen={chosen}
          onChoose={setChosen}
          onChange={setDraft}
          onDone={() => setDraft(null)}
        />
      ) : (
        <p className="binder-hint tui-dim">
          {shown === 0 ? "tap the cover to open it · [stickers] to decorate it" : narrow ? "swipe a page to turn it" : "drag a page to turn it · ← → keys"}
        </p>
      )}
      <p className="sr-only" aria-live="polite">
        {label}
      </p>
      </>
      )}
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

// Saves a binder's look (everything but which cards are in it, which the slots carry as they are).
async function saveBinder(portfolio: Portfolio, binder: BinderConfig) {
  const data = new FormData()
  data.set("id", portfolio.id)
  data.set("name", portfolio.name)
  data.set("description", portfolio.description)
  data.set("parentId", portfolio.parentId ?? "root")
  data.set("place", "binder")
  data.set("grid", binder.grid)
  data.set("style", binder.style)
  data.set("texture", binder.texture)
  data.set("coverColor", binder.coverColor)
  data.set("spine", binder.spine)
  data.set("stickers", JSON.stringify(binder.stickers))
  data.set("slots", JSON.stringify(binder.slots))
  return savePortfolio(data)
}

// A new sticker goes on the clearest bit of the cover, away from the title and the others.
function newSticker(preset: (typeof STICKER_PRESETS)[number], existing: BinderSticker[]): BinderSticker {
  const n = existing.length
  const spots = [0.3, 0.5, 0.7].flatMap((x) => [0.38, 0.52, 0.66, 0.8].map((y) => ({ x, y })))
  const room = (spot: { x: number; y: number }) => Math.min(1, ...existing.map((sticker) => Math.hypot(sticker.x - spot.x, (sticker.y - spot.y) * 1.35)))
  const spot = spots.reduce((best, candidate) => (room(candidate) > room(best) + 0.001 ? candidate : best))
  return {
    id: `s${Date.now().toString(36)}-${preset.id}`,
    stickerId: preset.id,
    label: preset.label,
    x: spot.x,
    y: spot.y,
    scale: 1,
    rotation: preset.id.startsWith("tape") ? -8 : ((n * 37) % 21) - 10,
  }
}

// The shut cover, with its stickers loose to drag about. Arrow keys nudge the one in focus.
function StickerBoard({
  portfolio,
  binder,
  draft,
  chosen,
  onChoose,
  onChange,
}: {
  portfolio: Portfolio
  binder: BinderConfig
  draft: BinderSticker[]
  chosen: string | null
  onChoose: (id: string) => void
  onChange: (next: BinderSticker[]) => void
}) {
  const board = useRef<HTMLDivElement>(null)

  function place(id: string, clientX: number, clientY: number) {
    const bounds = board.current?.getBoundingClientRect()
    if (!bounds) return
    const x = Math.min(0.97, Math.max(0.03, (clientX - bounds.left) / bounds.width))
    const y = Math.min(0.97, Math.max(0.03, (clientY - bounds.top) / bounds.height))
    onChange(draft.map((sticker) => (sticker.id === id ? { ...sticker, x, y } : sticker)))
  }

  return (
    <div ref={board} className="binder-sticker-board">
      <BinderCover name={portfolio.name} binder={{ ...binder, stickers: [] }}>
        {draft.map((sticker) => (
          <button
            key={sticker.id}
            type="button"
            className={`binder-drag ${sticker.id === chosen ? "is-chosen" : ""}`}
            style={{ left: `${sticker.x * 100}%`, top: `${sticker.y * 100}%` }}
            aria-pressed={sticker.id === chosen}
            onFocus={() => onChoose(sticker.id)}
            aria-label={`Move ${sticker.label || sticker.stickerId}`}
            onPointerDown={(event) => {
              event.stopPropagation()
              event.currentTarget.setPointerCapture(event.pointerId)
              event.currentTarget.focus()
            }}
            onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && place(sticker.id, event.clientX, event.clientY)}
            onKeyDown={(event) => {
              const step = event.shiftKey ? 0.08 : 0.02
              const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
              const move = moves[event.key]
              if (!move) return
              event.preventDefault()
              event.stopPropagation()
              onChange(
                draft.map((entry) =>
                  entry.id === sticker.id
                    ? { ...entry, x: Math.min(0.97, Math.max(0.03, entry.x + move[0])), y: Math.min(0.97, Math.max(0.03, entry.y + move[1])) }
                    : entry,
                ),
              )
            }}
          >
            <StickerMark sticker={{ ...sticker, x: 0.5, y: 0.5 }} />
          </button>
        ))}
      </BinderCover>
    </div>
  )
}

// Under the shut cover while decorating: the sticker sheet to peel from, and the last sticker's tools.
function StickerTray({
  portfolio,
  binder,
  draft,
  chosen,
  onChoose,
  onChange,
  onDone,
}: {
  portfolio: Portfolio
  binder: BinderConfig
  draft: BinderSticker[]
  chosen: string | null
  onChoose: (id: string | null) => void
  onChange: (next: BinderSticker[]) => void
  onDone: () => void
}) {
  const [pending, setPending] = useState(false)
  // The sticker the tools work on: the one last touched, or the newest.
  const last = draft.find((sticker) => sticker.id === chosen) ?? draft.at(-1) ?? null
  const patch = (next: Partial<BinderSticker>) => last && onChange(draft.map((sticker) => (sticker.id === last.id ? { ...sticker, ...next } : sticker)))
  const name = last ? last.label || last.stickerId : ""

  async function save() {
    setPending(true)
    const result = await saveBinder(portfolio, { ...binder, stickers: draft })
    setPending(false)
    if (!result.ok) {
      toast.error("Couldn't save the stickers", { description: result.error })
      return
    }
    toast("Stickers saved")
    onDone()
  }

  return (
    <div className="binder-tray" role="group" aria-label="Stickers">
      <p className="tui-dim">tap a sticker to stick it on, then drag it where you want it</p>
      <ul className="binder-tray-sheet">
        {STICKER_PRESETS.map((preset) => (
          <li key={preset.id}>
            <button
              type="button"
              className={`binder-tray-item ${preset.id.startsWith("tape") ? "is-tape" : ""}`}
              aria-label={`Add ${preset.label} sticker`}
              disabled={draft.length >= 24}
              onClick={() => {
                const sticker = newSticker(preset, draft)
                onChange([...draft, sticker])
                onChoose(sticker.id)
              }}
            >
              <span className="binder-tray-art">
                <StickerMark sticker={{ id: preset.id, stickerId: preset.id, label: preset.label, x: 0.5, y: 0.5, scale: 1, rotation: 0 }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="binder-tray-tools">
        {last && (
          <>
            <span className="tui-dim">{name}</span>
            <Button className="tui-text-btn" aria-label={`Shrink ${name}`} onClick={() => patch({ scale: Math.max(0.4, last.scale - 0.15) })}>
              [−]
            </Button>
            <Button className="tui-text-btn" aria-label={`Enlarge ${name}`} onClick={() => patch({ scale: Math.min(2.4, last.scale + 0.15) })}>
              [+]
            </Button>
            <Button className="tui-text-btn" aria-label={`Turn ${name} left`} onClick={() => patch({ rotation: Math.max(-180, last.rotation - 15) })}>
              [↺]
            </Button>
            <Button className="tui-text-btn" aria-label={`Turn ${name} right`} onClick={() => patch({ rotation: Math.min(180, last.rotation + 15) })}>
              [↻]
            </Button>
            <Button className="tui-text-btn" aria-label={`Peel off ${name}`} onClick={() => {
                onChange(draft.filter((sticker) => sticker.id !== last.id))
                onChoose(null)
              }}>
              [peel off]
            </Button>
          </>
        )}
        <span className="binder-tray-spacer" />
        <Button className="tui-text-btn" aria-label="Cancel stickers" onClick={onDone}>
          [cancel]
        </Button>
        <Button data-variant="solid" aria-label="Save stickers" disabled={pending} onClick={() => save()}>
          {pending ? "saving…" : "done"}
        </Button>
      </div>
    </div>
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

// The toploader and penny sleeve photographed for joshlee.io/cards, laid over each card.
const TOPLOADER_ART = "/images/binder/toploader.webp"
const SLEEVE_ART = "/images/binder/sleeve.webp"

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
  const toploader = binder.style === "toploader"
  return (
    <div className={`binder-page ${toploader ? "is-toploader" : "is-sleeve"}`} style={{ gridTemplateColumns: `repeat(${side}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${side}, minmax(0, 1fr))` }}>
      {slots.map((card, index) =>
        card ? (
          <button key={card.id} type="button" className="binder-pocket" aria-label={`Open ${card.name}`} onClick={() => onInspect(card.id)}>
            <span className="binder-case">
              {card.imageUrl ? <img className="binder-case-card" src={card.imageUrl} alt="" /> : <span className="binder-case-name">{card.name}</span>}
              <img className="binder-case-plastic" src={toploader ? TOPLOADER_ART : SLEEVE_ART} alt="" draggable={false} />
            </span>
          </button>
        ) : (
          <button key={`empty-${page}-${index}`} type="button" className="binder-pocket is-empty" aria-label={`Add a card to pocket ${page * side * side + index + 1}`} onClick={onAdd}>
            {toploader ? (
              <span className="binder-case">
                <img className="binder-case-plastic" src={TOPLOADER_ART} alt="" draggable={false} />
              </span>
            ) : null}
            <span className="binder-pocket-plus">+</span>
          </button>
        ),
      )}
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
        <DialogDescription>Move raw singles into this binder. Graded cards and sealed product stay out of binders.</DialogDescription>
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
    setPending(true)
    const result = await saveBinder(portfolio, draft)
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
