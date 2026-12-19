"use client"

import { confirm } from "@ui-sdk/react/alert-dialog"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/react/slider"
import { Toolbar, ToolbarButton, ToolbarSeparator } from "@ui-sdk/react/toolbar"
import { useEffect, useRef, useState } from "react"
import { STICKER_PRESETS } from "@/lib/binder"
import { FINISH_LABELS, clampToPanel, duplicateSticker, isTape, newSticker, reorder, type LayerMove } from "@/lib/stickers"
import type { BinderConfig, BinderSticker, StickerFinish } from "@/lib/types"
import { STICKER_FINISHES } from "@/lib/types"
import { BinderCover } from "./binder-cover"
import { StickerMark } from "./sticker"

export const MAX_STICKERS = 24
const SCALE_STEP = 0.15
const clampScale = (scale: number) => Math.min(2.4, Math.max(0.4, Math.round(scale * 100) / 100))
const wrapAngle = (deg: number) => {
  const turned = ((((deg + 180) % 360) + 360) % 360) - 180
  return Math.round(turned * 10) / 10
}
const nameOf = (sticker: BinderSticker) => sticker.label || sticker.stickerId

type History = { past: BinderSticker[][]; present: BinderSticker[]; future: BinderSticker[][] }

// Undo keeps whole drafts. A gesture (a drag, a slider) keeps one entry: the draft as it was
// before it started, saved on its first change.
function useDraftHistory(initial: BinderSticker[]) {
  const [history, setHistory] = useState<History>({ past: [], present: initial, future: [] })
  const open = useRef(false)
  return {
    draft: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    commit(next: BinderSticker[]) {
      setHistory((h) => (next === h.present ? h : { past: [...h.past, h.present].slice(-100), present: next, future: [] }))
    },
    // Changes during a gesture: the first saves an undo step, the rest replace the draft.
    live(next: BinderSticker[]) {
      setHistory((h) => (open.current ? { ...h, present: next } : { past: [...h.past, h.present].slice(-100), present: next, future: [] }))
      open.current = true
    },
    settle() {
      open.current = false
    },
    undo() {
      open.current = false
      setHistory((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past.at(-1)!, future: [h.present, ...h.future] } : h))
    },
    redo() {
      open.current = false
      setHistory((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h))
    },
  }
}

type Gesture =
  | { kind: "drag"; id: string; pointer: number; x0: number; y0: number; sx: number; sy: number; moved: boolean }
  | { kind: "turn"; id: string; pointer: number; cx: number; cy: number; v0: [number, number]; s0: number; r0: number }
  | { kind: "pinch"; id: string; d0: number; a0: number; s0: number; r0: number }
  | { kind: "peel"; id: string; pointer: number }

const angleOf = (x: number, y: number) => (Math.atan2(y, x) * 180) / Math.PI

function snapAngle(deg: number, shift: boolean) {
  if (shift) return wrapAngle(Math.round(deg / 15) * 15)
  for (const target of [-180, -90, 0, 90, 180]) if (Math.abs(deg - target) <= 4) return wrapAngle(target)
  return wrapAngle(deg)
}

// Decorating the shut cover: the stickers come loose on the cover, and a panel beside it (under it
// on a phone) holds the sticker sheet and the tools for the one picked.
export function StickerStudio({
  name,
  binder,
  stage,
  onSave,
  onCancel,
}: {
  name: string
  // The look to decorate; its stickers are where the draft starts.
  binder: BinderConfig
  // Lays the board out on the desk (the shut book).
  stage: (board: React.ReactNode) => React.ReactNode
  onSave: (stickers: BinderSticker[]) => Promise<boolean>
  onCancel: () => void
}) {
  const history = useDraftHistory(binder.stickers)
  const { draft } = history
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const board = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<Gesture | null>(null)
  const selected = draft.find((sticker) => sticker.id === selectedId) ?? null
  const dirty = JSON.stringify(draft) !== JSON.stringify(binder.stickers)

  useEffect(() => {
    if (!fresh) return
    const timer = setTimeout(() => setFresh(null), 220)
    return () => clearTimeout(timer)
  }, [fresh])

  const patchOf = (id: string, next: Partial<BinderSticker>) => draft.map((sticker) => (sticker.id === id ? { ...sticker, ...next } : sticker))
  const patch = (id: string, next: Partial<BinderSticker>) => history.commit(patchOf(id, next))

  function add(preset: { id: string; label: string }) {
    if (draft.length >= MAX_STICKERS) return
    const sticker = newSticker(preset, draft)
    history.commit([...draft, sticker])
    setSelectedId(sticker.id)
    setFresh(sticker.id)
  }

  function peel(id: string) {
    history.commit(draft.filter((sticker) => sticker.id !== id))
    if (selectedId === id) setSelectedId(null)
  }

  function duplicate(id: string) {
    const source = draft.find((sticker) => sticker.id === id)
    if (!source || draft.length >= MAX_STICKERS) return
    const copy = duplicateSticker(source, binder.style)
    const at = draft.indexOf(source)
    history.commit([...draft.slice(0, at + 1), copy, ...draft.slice(at + 1)])
    setSelectedId(copy.id)
    setFresh(copy.id)
  }

  const layer = (id: string, move: LayerMove) => history.commit(reorder(draft, id, move))

  async function cancel() {
    if (dirty && !(await confirm({ title: "Discard your sticker changes?", description: "The cover goes back to how it was.", confirmLabel: "Discard", cancelLabel: "Keep editing" }))) return
    onCancel()
  }

  async function save() {
    setPending(true)
    const ok = await onSave(draft)
    setPending(false)
    if (!ok) return
  }

  function focusSticker(id: string) {
    const hits = board.current?.querySelectorAll<HTMLElement>("[data-sticker]") ?? []
    for (const hit of hits) if (hit.dataset.sticker === id) hit.focus({ preventScroll: true })
  }

  // --- Gestures on the cover: one finger or the mouse moves, the corner handle scales and turns,
  // two fingers pinch and turn the picked sticker.
  function rect() {
    return board.current?.querySelector(".binder-cover")?.getBoundingClientRect() ?? null
  }

  function pointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button > 0) return
    const bounds = rect()
    if (!bounds) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const target = event.target as HTMLElement
    const handle = target.closest<HTMLElement>("[data-handle]")?.dataset.handle
    const hit = target.closest<HTMLElement>("[data-sticker]")?.dataset.sticker
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {}

    if (pointers.current.size === 2 && selected) {
      const [a, b] = [...pointers.current.values()]
      gesture.current = { kind: "pinch", id: selected.id, d0: Math.hypot(b.x - a.x, b.y - a.y), a0: angleOf(b.x - a.x, b.y - a.y), s0: selected.scale, r0: selected.rotation }
      history.settle()
      return
    }
    if (handle && selected) {
      event.preventDefault()
      if (handle === "peel") {
        gesture.current = { kind: "peel", id: selected.id, pointer: event.pointerId }
        return
      }
      const cx = bounds.left + selected.x * bounds.width
      const cy = bounds.top + selected.y * bounds.height
      gesture.current = { kind: "turn", id: selected.id, pointer: event.pointerId, cx, cy, v0: [event.clientX - cx, event.clientY - cy], s0: selected.scale, r0: selected.rotation }
      return
    }
    if (hit) {
      const sticker = draft.find((entry) => entry.id === hit)
      if (!sticker) return
      setSelectedId(hit)
      focusSticker(hit)
      event.preventDefault()
      gesture.current = { kind: "drag", id: hit, pointer: event.pointerId, x0: event.clientX, y0: event.clientY, sx: sticker.x, sy: sticker.y, moved: false }
      return
    }
    gesture.current = null
    setSelectedId(null)
  }

  function pointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const g = gesture.current
    const bounds = rect()
    if (!g || !bounds) return
    if (g.kind === "pinch") {
      const [a, b] = [...pointers.current.values()]
      if (!a || !b) return
      const d = Math.hypot(b.x - a.x, b.y - a.y)
      const scale = clampScale((g.s0 * d) / Math.max(1, g.d0))
      const rotation = snapAngle(g.r0 + angleOf(b.x - a.x, b.y - a.y) - g.a0, false)
      history.live(patchOf(g.id, { scale, rotation }))
      return
    }
    if (g.kind === "turn" && g.pointer === event.pointerId) {
      const v: [number, number] = [event.clientX - g.cx, event.clientY - g.cy]
      const scale = clampScale((g.s0 * Math.hypot(...v)) / Math.max(1, Math.hypot(...g.v0)))
      const rotation = snapAngle(g.r0 + angleOf(...v) - angleOf(...g.v0), event.shiftKey)
      history.live(patchOf(g.id, { scale, rotation }))
      return
    }
    if (g.kind === "drag" && g.pointer === event.pointerId) {
      const dx = event.clientX - g.x0
      const dy = event.clientY - g.y0
      if (!g.moved && Math.hypot(dx, dy) < 3) return
      g.moved = true
      const at = clampToPanel(binder.style, g.sx + dx / bounds.width, g.sy + dy / bounds.height)
      history.live(patchOf(g.id, at))
    }
  }

  function pointerUp(event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) {
    pointers.current.delete(event.pointerId)
    const g = gesture.current
    if (g?.kind === "peel" && g.pointer === event.pointerId && !cancelled) {
      const over = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-handle='peel']")
      if (over) peel(g.id)
    }
    if (g && (g.kind === "pinch" ? pointers.current.size < 2 : "pointer" in g && g.pointer === event.pointerId)) {
      gesture.current = null
      history.settle()
    }
  }

  function stickerKeys(event: React.KeyboardEvent, sticker: BinderSticker) {
    const step = event.shiftKey ? 0.08 : 0.02
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const move = moves[event.key]
    const handled = () => {
      event.preventDefault()
      event.stopPropagation()
    }
    if (move) {
      handled()
      patch(sticker.id, { x: Math.min(0.97, Math.max(0.03, sticker.x + move[0])), y: Math.min(0.97, Math.max(0.03, sticker.y + move[1])) })
    } else if (event.key === "+" || event.key === "=") {
      handled()
      patch(sticker.id, { scale: clampScale(sticker.scale + SCALE_STEP) })
    } else if (event.key === "-" || event.key === "_") {
      handled()
      patch(sticker.id, { scale: clampScale(sticker.scale - SCALE_STEP) })
    } else if (event.key === "[" || event.key === "]") {
      handled()
      layer(sticker.id, event.key === "[" ? "backward" : "forward")
      requestAnimationFrame(() => focusSticker(sticker.id))
    } else if (event.key === "r" || event.key === "R") {
      handled()
      patch(sticker.id, { rotation: wrapAngle(sticker.rotation + (event.key === "R" ? -15 : 15)) })
    } else if (event.key === "Delete" || event.key === "Backspace") {
      handled()
      peel(sticker.id)
      board.current?.focus({ preventScroll: true })
    } else if (event.key === "d" && !event.metaKey && !event.ctrlKey) {
      handled()
      duplicate(sticker.id)
    }
  }

  function studioKeys(event: React.KeyboardEvent) {
    const typing = (event.target as HTMLElement).closest("input[type=text], input:not([type]), textarea")
    const mod = event.metaKey || event.ctrlKey
    if (mod && !typing && (event.key === "z" || event.key === "Z" || event.key === "y")) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === "y" || event.shiftKey) history.redo()
      else history.undo()
      return
    }
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      if (selectedId) {
        setSelectedId(null)
        board.current?.focus({ preventScroll: true })
      } else void cancel()
    }
  }

  const boardNode = (
    <div
      ref={board}
      className="sticker-board"
      tabIndex={-1}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={(event) => pointerUp(event, false)}
      onPointerCancel={(event) => pointerUp(event, true)}
    >
      <BinderCover
        name={name}
        binder={{ ...binder, stickers: draft }}
        fresh={fresh}
        overlay={
          <div className="sticker-hits">
            {draft.map((sticker) => (
              <button
                key={sticker.id}
                type="button"
                data-sticker={sticker.id}
                className={`sticker-hit ${isTape(sticker.stickerId) ? "is-tape" : ""}`}
                style={hitStyle(sticker)}
                aria-label={`Move ${nameOf(sticker)}`}
                aria-pressed={sticker.id === selectedId}
                onFocus={() => setSelectedId(sticker.id)}
                onKeyDown={(event) => stickerKeys(event, sticker)}
              />
            ))}
            {selected && (
              <span className="sticker-frame" style={hitStyle(selected)} aria-hidden="true">
                <span className="sticker-handle is-peel" data-handle="peel" title="Peel off" />
                <span className="sticker-handle is-turn" data-handle="turn" title="Drag to scale and turn" />
              </span>
            )}
          </div>
        }
      />
    </div>
  )

  return (
    <div className="sticker-studio" onKeyDown={studioKeys}>
      <div className="sticker-studio-grid">
        <div className="sticker-studio-stage">{stage(boardNode)}</div>
        <section className={`sticker-panel ${selected ? "has-selection" : ""}`} aria-label="Stickers">
          <span className="sticker-panel-count tui-dim" aria-label={`${draft.length} of ${MAX_STICKERS} stickers`}>
            {draft.length}/{MAX_STICKERS}
          </span>
          <Button className="tui-text-btn sticker-panel-undo" aria-label="Undo" disabled={!history.canUndo} onClick={history.undo}>
            [undo]
          </Button>
          <Button className="tui-text-btn sticker-panel-redo" aria-label="Redo" disabled={!history.canRedo} onClick={history.redo}>
            [redo]
          </Button>

          <div className="sticker-panel-body">
            <ul className="sticker-sheet" aria-label="Sticker sheet">
              {STICKER_PRESETS.map((preset) => (
                <li key={preset.id} className={isTape(preset.id) ? "is-tape" : ""}>
                  <button type="button" className="sticker-tile" aria-label={`Add ${preset.label} sticker`} disabled={draft.length >= MAX_STICKERS} onClick={() => add(preset)}>
                    <StickerMark fit sticker={{ id: preset.id, stickerId: preset.id, label: preset.label, x: 0.42, y: 0.4, scale: 1, rotation: 0 }} />
                  </button>
                </li>
              ))}
            </ul>
            {selected ? (
              <Inspector
                key={selected.id}
                sticker={selected}
                onPatch={(next) => patch(selected.id, next)}
                onLive={(next) => history.live(patchOf(selected.id, next))}
                onSettle={history.settle}
                onLayer={(move) => layer(selected.id, move)}
                onDuplicate={() => duplicate(selected.id)}
                onPeel={() => peel(selected.id)}
                onClose={() => setSelectedId(null)}
                canDuplicate={draft.length < MAX_STICKERS}
                place={draft.indexOf(selected)}
                count={draft.length}
              />
            ) : (
              <p className="sticker-panel-hint tui-dim">tap a sticker to stick it on · drag it about · the corner handle turns and sizes it</p>
            )}
          </div>

          <Button className="tui-text-btn sticker-panel-clear" aria-label="Clear all stickers" disabled={draft.length === 0} onClick={() => {
              history.commit([])
              setSelectedId(null)
            }}>
            [clear all]
          </Button>
          <Button className="tui-text-btn sticker-panel-cancel" aria-label="Cancel stickers" onClick={() => void cancel()}>
            [cancel]
          </Button>
          <Button className="sticker-panel-done" data-variant="solid" aria-label="Save stickers" disabled={pending} onClick={() => void save()}>
            {pending ? "saving…" : "done"}
          </Button>
        </section>
      </div>
    </div>
  )
}

// The box a sticker takes up on the cover, turned with it: its hit area, and the frame round it.
function hitStyle(sticker: BinderSticker): React.CSSProperties {
  const place = { left: `${sticker.x * 100}%`, top: `${sticker.y * 100}%`, rotate: `${sticker.rotation}deg` }
  if (isTape(sticker.stickerId)) {
    const chars = Math.max(1, (sticker.label || "LABEL").length)
    return { ...place, fontSize: `calc(3.9cqw * ${sticker.scale})`, width: `${chars * 0.7 + 1.9}em`, height: "1.8em" }
  }
  return { ...place, width: `calc(17.19cqw * ${sticker.scale} * 0.9)`, height: `calc(17.19cqw * ${sticker.scale} * 0.9)` }
}

function Inspector({
  sticker,
  onPatch,
  onLive,
  onSettle,
  onLayer,
  onDuplicate,
  onPeel,
  onClose,
  canDuplicate,
  place,
  count,
}: {
  sticker: BinderSticker
  onPatch: (next: Partial<BinderSticker>) => void
  onLive: (next: Partial<BinderSticker>) => void
  onSettle: () => void
  onLayer: (move: LayerMove) => void
  onDuplicate: () => void
  onPeel: () => void
  onClose: () => void
  canDuplicate: boolean
  place: number
  count: number
}) {
  const name = nameOf(sticker)
  const tape = isTape(sticker.stickerId)
  return (
    <div className="sticker-inspector" role="group" aria-label={`${name} sticker`}>
      <div className="sticker-inspector-head">
        <span>{name}</span>
        <Button className="tui-text-btn" aria-label="Back to the sticker sheet" onClick={onClose}>
          [sheet]
        </Button>
      </div>

      {tape ? (
        <Field>
          <FieldLabel>Label</FieldLabel>
          <input
            className="sticker-label-input"
            value={sticker.label}
            maxLength={16}
            onChange={(event) => onLive({ label: event.target.value.toUpperCase().slice(0, 16) })}
            onBlur={onSettle}
          />
        </Field>
      ) : (
        <Field>
          <FieldLabel>Finish</FieldLabel>
          <SegmentedControl className="sticker-finishes" value={sticker.finish ?? "gloss"} onValueChange={(value) => value && onPatch({ finish: value as StickerFinish })}>
            <SegmentedControlIndicator />
            {STICKER_FINISHES.map((finish) => (
              <SegmentedControlItem key={finish} value={finish} aria-label={FINISH_LABELS[finish]}>
                <span className="sticker-swatch" aria-hidden="true">
                  <StickerMark fit sticker={{ ...sticker, x: 0.35, y: 0.35, scale: 1, rotation: 0, finish }} />
                </span>
                <span className="sticker-swatch-label">{FINISH_LABELS[finish]}</span>
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </Field>
      )}

      <div className="sticker-dials">
        <Field className="sticker-slider">
          <Slider
            value={sticker.scale}
            min={0.4}
            max={2.4}
            step={0.05}
            format={{ style: "percent", maximumFractionDigits: 0 }}
            onValueChange={(value) => onLive({ scale: clampScale(value as number) })}
            onValueCommit={onSettle}
          >
            <div className="sticker-slider-row">
              <FieldLabel>Size</FieldLabel>
              <SliderValue />
              <Button className="tui-text-btn" aria-label={`Shrink ${name}`} onClick={() => onPatch({ scale: clampScale(sticker.scale - SCALE_STEP) })}>
                −
              </Button>
              <Button className="tui-text-btn" aria-label={`Enlarge ${name}`} onClick={() => onPatch({ scale: clampScale(sticker.scale + SCALE_STEP) })}>
                +
              </Button>
            </div>
            <SliderControl>
              <SliderTrack>
                <SliderIndicator />
                <SliderThumb />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </Field>
        <Field className="sticker-slider">
          <Slider
            value={sticker.rotation}
            min={-180}
            max={180}
            step={1}
            format={(value: number) => `${Math.round(value)}°`}
            onValueChange={(value) => onLive({ rotation: value as number })}
            onValueCommit={onSettle}
          >
            <div className="sticker-slider-row">
              <FieldLabel>Turn</FieldLabel>
              <SliderValue />
              <Button className="tui-text-btn" aria-label={`Turn ${name} left`} onClick={() => onPatch({ rotation: wrapAngle(sticker.rotation - 15) })}>
                ↺
              </Button>
              <Button className="tui-text-btn" aria-label={`Turn ${name} right`} onClick={() => onPatch({ rotation: wrapAngle(sticker.rotation + 15) })}>
                ↻
              </Button>
            </div>
            <SliderControl>
              <SliderTrack>
                <SliderIndicator />
                <SliderThumb />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </Field>
      </div>

      <Toolbar className="sticker-tools" aria-label={`Arrange ${name}`}>
        <ToolbarButton className="tui-text-btn" aria-label={`Send ${name} to back`} disabled={place === 0} onClick={() => onLayer("back")}>
          ⇤
        </ToolbarButton>
        <ToolbarButton className="tui-text-btn" aria-label={`Send ${name} backward`} disabled={place === 0} onClick={() => onLayer("backward")}>
          ←
        </ToolbarButton>
        <ToolbarButton className="tui-text-btn" aria-label={`Bring ${name} forward`} disabled={place === count - 1} onClick={() => onLayer("forward")}>
          →
        </ToolbarButton>
        <ToolbarButton className="tui-text-btn" aria-label={`Bring ${name} to front`} disabled={place === count - 1} onClick={() => onLayer("front")}>
          ⇥
        </ToolbarButton>
        <ToolbarSeparator />
        <ToolbarButton className="tui-text-btn" aria-label={`Duplicate ${name}`} disabled={!canDuplicate} onClick={onDuplicate}>
          [copy]
        </ToolbarButton>
        <ToolbarButton className="tui-text-btn tui-danger" aria-label={`Peel off ${name}`} onClick={onPeel}>
          [peel]
        </ToolbarButton>
      </Toolbar>
    </div>
  )
}
