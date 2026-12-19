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
import { COVER_COLORS, orderedCards, pageCards, pocketPages, pocketsOf } from "@/lib/binder"
import type { LocatedItem } from "@/lib/queries"
import type { BinderConfig, BinderSticker, CoverTexture, Portfolio } from "@/lib/types"
import { COVER_TEXTURES } from "@/lib/types"
import { BinderCover, BinderLiner } from "./binder-cover"
import { BookStage, type Leaf, type Opening, type Turn } from "./binder-book"
import { BinderTable } from "./binder-table"
import { StickerStudio } from "./sticker-studio"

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
  // Decorating the shut cover: the look being decorated (the saved one, or one carried over
  // unsaved from the cover dialog), or null when not decorating.
  const [decorating, setDecorating] = useState<BinderConfig | null>(stickers ? binder : null)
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
    if (next === "table") setDecorating(null)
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
    live ? (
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

  function decorate(look: BinderConfig = binder) {
    if (layout === "table") chooseLayout("book")
    setTurn(null)
    setIndex(0)
    setDecorating(look)
  }

  async function saveStickers(look: BinderConfig, next: BinderSticker[]) {
    const result = await saveBinder(portfolio, { ...look, stickers: next })
    if (!result.ok) {
      toast.error("Couldn't save the stickers", { description: result.error })
      return false
    }
    toast("Stickers saved")
    setDecorating(null)
    return true
  }

  return (
    <section
      ref={desk}
      tabIndex={-1}
      className={`binder-desk ${decorating ? "is-decorating" : ""}`}
      aria-label={`${portfolio.name} binder`}
      style={{ ["--cover" as string]: binder.coverColor }}
      onKeyDown={(event) => {
        // Keys pressed in its dialogs (rendered elsewhere in the page) aren't for the pages.
        if (!event.currentTarget.contains(event.target as Node) || adding || customizing || decorating) return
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
              Bookcase
            </Button>
          )}
          <Button className="tui-text-btn" aria-label="Decorate the cover with stickers" onClick={() => decorate()} disabled={Boolean(decorating)}>
            Stickers
          </Button>
          <Button className="tui-text-btn" aria-label="Customize cover" onClick={() => setCustomizing(true)}>
            Edit cover
          </Button>
          <Button className="tui-text-btn" aria-label="Add cards" onClick={() => setAdding(true)}>
            Add cards
          </Button>
          <Button className="tui-text-btn" aria-label="Add all singles" onClick={() => file(portfolio.id, singles.map((card) => card.id))}>
            Add all singles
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
      ) : decorating ? (
        <StickerStudio
          name={portfolio.name}
          binder={decorating}
          stage={(board) => (
            <BookStage
              narrow={narrow}
              thick={decorating.style === "toploader"}
              index={0}
              maxIndex={0}
              turn={null}
              opening={() => ({ left: null, right: board })}
              leaf={leaf}
              locked
              onBegin={() => {}}
              onSettle={() => {}}
            />
          )}
          onSave={(next) => saveStickers(decorating, next)}
          onCancel={() => setDecorating(null)}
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
        onBegin={setTurn}
        onSettle={settle}
      />
      <nav className="binder-pager" aria-label="Pages">
        <Button className="tui-text-btn" aria-label="Previous page" onClick={() => turnTo(shown - 1)} disabled={shown === 0}>
          Previous
        </Button>
        <span className="tui-dim" aria-hidden="true">{label.toLowerCase()}</span>
        <Button className="tui-text-btn" aria-label="Next page" onClick={() => turnTo(shown + 1)} disabled={shown >= maxIndex}>
          Next
        </Button>
      </nav>
      <p className="binder-hint tui-dim">
        {shown === 0 ? "tap the cover to open it · [stickers] to decorate it" : narrow ? "swipe a page to turn it" : "drag a page to turn it · ← → keys"}
      </p>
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
          onDecorate={(look) => {
            setCustomizing(false)
            decorate(look)
          }}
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

const TEXTURE_LABELS: Record<CoverTexture, string> = {
  leather: "Exo-Tec",
  vinyl: "Vinyl",
  nylon: "Nylon",
  carbon: "Carbon",
  linen: "Linen",
  holo: "Holo",
}

// The cover's look: grid, style, material, colour and spine. Stickers are placed on the cover
// itself, so this hands over to that rather than editing them here.
function CustomizeCover({
  portfolio,
  binder,
  onClose,
  onDecorate,
}: {
  portfolio: Portfolio
  binder: BinderConfig
  onClose: () => void
  onDecorate: (look: BinderConfig) => void
}) {
  const [draft, setDraft] = useState(binder)
  const [pending, setPending] = useState(false)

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
        <DialogDescription>Grid, style, material, colour and spine stay on this binder.</DialogDescription>
        <div className="binder-customize">
          <div className="binder-customize-cover">
            <BinderCover name={portfolio.name} binder={draft} />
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
              <FieldLabel>Cover material</FieldLabel>
              <SegmentedControl
                className="binder-materials"
                value={draft.texture}
                onValueChange={(value) => value && setDraft({ ...draft, texture: value as CoverTexture })}
              >
                <SegmentedControlIndicator />
                {COVER_TEXTURES.map((texture) => (
                  <SegmentedControlItem key={texture} value={texture} aria-label={TEXTURE_LABELS[texture]}>
                    <span className={`material-swatch cover-${texture}`} style={{ ["--cover" as string]: draft.coverColor }} aria-hidden="true" />
                    <span className="material-swatch-label">{TEXTURE_LABELS[texture]}</span>
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
            </Field>
            <Field>
              <FieldLabel>Cover color</FieldLabel>
              <div className="binder-colors">
                {COVER_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className="binder-color-chip"
                    style={{ background: color }}
                    aria-label={`Cover color ${color}`}
                    aria-pressed={draft.coverColor.toLowerCase() === color}
                    onClick={() => setDraft({ ...draft, coverColor: color })}
                  />
                ))}
                <input aria-label="Cover color" type="color" value={draft.coverColor} onChange={(event) => setDraft({ ...draft, coverColor: event.target.value })} />
              </div>
            </Field>
            <Field>
              <FieldLabel>Spine label</FieldLabel>
              <input aria-label="Spine label" value={draft.spine} onChange={(event) => setDraft({ ...draft, spine: event.target.value.slice(0, 24) })} />
            </Field>
            <div className="binder-customize-actions">
              <Button className="tui-text-btn" aria-label="Decorate with stickers" onClick={() => onDecorate(draft)}>
                [decorate with stickers]
              </Button>
              <Button data-variant="solid" aria-label="Save cover" disabled={pending} onClick={() => save()}>
                {pending ? "Saving…" : "Save cover"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
