"use client"

import { useLayoutEffect, useRef } from "react"
import { ZipFrame, ZipperPull } from "./cover-trim"

// One turn of a leaf, from one opening of the book to the next. `drag` while a hand holds it.
export type Turn = { from: number; to: number; drag: boolean }

// What lies open at an index: the left and right halves (left is null while the book is shut).
export type Opening = { left: React.ReactNode | null; right: React.ReactNode }

// A leaf: the sheet (or the cover) that turns between two openings. A stiff leaf is the cover
// board, which swings without bending; a page bends as it goes over.
export type Leaf = { front: React.ReactNode; back: React.ReactNode; stiff: boolean }

const COVER_MS = 1250
const PAGE_MS = 820

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeOut = (t: number) => 1 - (1 - t) ** 3
// A cover board is heavy: it comes up slowly, and falls open.
const easeCover = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) * 0.35 + easeInOut(t) * 0.65

// How far a page bends, in degrees from the spine to its edge, partway (e, 0..1) through a turn.
// Lifted by its edge, the edge leads; past upright it floats down and the edge trails.
function curl(e: number) {
  return -58 * Math.sin(2 * Math.PI * e) + 20 * Math.sin(Math.PI * e)
}

export function BookStage({
  narrow,
  thick,
  index,
  maxIndex,
  turn,
  opening,
  leaf,
  locked = false,
  onBegin,
  onSettle,
}: {
  narrow: boolean
  // Toploader pages are rigid, so the stacks of turned and unturned pages are deeper.
  thick: boolean
  index: number
  maxIndex: number
  turn: Turn | null
  opening: (at: number) => Opening
  leaf: (at: number) => Leaf
  // While the cover is being decorated, the pages stay put.
  locked?: boolean
  onBegin: (turn: Turn) => void
  onSettle: (done: boolean) => void
}) {
  const book = useRef<HTMLDivElement>(null)
  const shadow = useRef<HTMLDivElement>(null)
  const strips = useRef<(HTMLDivElement | null)[]>([])
  const shades = useRef<(HTMLSpanElement | null)[]>([])
  const casts = useRef<{ left: HTMLDivElement | null; right: HTMLDivElement | null }>({ left: null, right: null })
  const progress = useRef(0)
  const frame = useRef(0)
  const hand = useRef<{ x: number; startX: number; t: number; v: number; width: number; side: "left" | "right"; id: number; moved: boolean } | null>(null)
  const swallowClick = useRef(false)

  const lo = turn ? Math.min(turn.from, turn.to) : index
  const hi = turn ? Math.max(turn.from, turn.to) : index
  const forward = turn ? turn.to > turn.from : true
  const turning = turn ? leaf(lo) : null
  const count = !turning ? 0 : turning.stiff ? 1 : 9
  // The book slides over as its cover opens, so the shut book sits centred and the open one too.
  const slides = !narrow && lo === 0

  // Lays the leaf, its light, and the shadow it throws, at p (0..1) through the turn.
  function apply(p: number) {
    if (!turning) return
    const e = Math.min(1, Math.max(0, p))
    const angle = forward ? -180 * e : -180 * (1 - e)
    const total = turning.stiff ? 0 : forward ? curl(e) : -curl(e)
    // The bend gathers toward the free edge, as a sheet does when it's lifted by its corner.
    const weights = Array.from({ length: count }, (_, i) => (i === 0 ? 0 : i ** 1.6))
    const sum = weights.reduce((acc, w) => acc + w, 0) || 1
    const nets: number[] = []
    let running = angle
    for (let i = 0; i < count; i++) {
      const bend = (total * weights[i]) / sum
      running += bend
      nets.push(running)
      const strip = strips.current[i]
      if (strip) strip.style.transform = i === 0 ? `translateZ(1px) rotateY(${angle}deg)` : `rotateY(${bend}deg)`
    }
    // Edge-on to you a sheet darkens. Shading runs smoothly across each slice, from the crease
    // before it to the crease after, so the bend reads as a curve rather than facets.
    const shadeAt = (deg: number) => (1 - Math.abs(Math.cos((deg * Math.PI) / 180))) * 0.62
    let tip = 0
    for (let i = 0; i < count; i++) {
      tip += Math.cos((nets[i] * Math.PI) / 180) / count
      const from = shadeAt((nets[Math.max(0, i - 1)] + nets[i]) / 2)
      const to = shadeAt((nets[i] + nets[Math.min(count - 1, i + 1)]) / 2)
      const front = shades.current[i * 2]
      const back = shades.current[i * 2 + 1]
      if (front) front.style.background = `linear-gradient(90deg, rgb(0 0 0 / ${from}), rgb(0 0 0 / ${to}))`
      if (back) back.style.background = `linear-gradient(270deg, rgb(0 0 0 / ${from}), rgb(0 0 0 / ${to}))`
    }
    // The leaf lifted off the page throws a soft shadow just past its edge.
    const lift = Math.sin(Math.PI * e)
    const reach = Math.abs(tip) * 100
    const spread = 6 + 26 * lift
    const strength = (turning.stiff ? 0.55 : 0.42) * lift
    const gradient = (direction: string) =>
      `linear-gradient(${direction}, rgb(0 0 0 / ${strength * 0.5}) 0%, rgb(0 0 0 / ${strength}) ${reach}%, transparent ${Math.min(100, reach + spread)}%)`
    if (casts.current.right) casts.current.right.style.background = tip > 0 ? gradient("to right") : "none"
    if (casts.current.left) casts.current.left.style.background = tip <= 0 ? gradient("to left") : "none"
    if (slides && book.current) {
      const open = forward ? e : 1 - e
      book.current.style.transform = `translateX(${-25 * (1 - open)}%)`
      if (shadow.current) shadow.current.style.left = `${50 - 50 * open}%`
    }
  }

  function run(from: number, to: number, ms: number, ease: (t: number) => number) {
    cancelAnimationFrame(frame.current)
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms)
      progress.current = from + (to - from) * ease(t)
      apply(progress.current)
      if (t < 1) frame.current = requestAnimationFrame(step)
      else onSettle(to === 1)
    }
    frame.current = requestAnimationFrame(step)
  }

  // A new turn: lay the leaf flat where it starts, then (unless a hand is holding it) turn it.
  useLayoutEffect(() => {
    if (!turn) {
      if (book.current) book.current.style.transform = ""
      if (shadow.current) shadow.current.style.left = ""
      return
    }
    progress.current = 0
    apply(0)
    if (!turn.drag) run(0, 1, turning?.stiff ? COVER_MS : PAGE_MS, turning?.stiff ? easeCover : easeInOut)
    return () => cancelAnimationFrame(frame.current)
    // apply and run read the current turn through closure; the turn is the only trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn])

  function pointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (turn || locked || event.button > 0) return
    const bounds = book.current?.getBoundingClientRect()
    if (!bounds) return
    const half = narrow ? "right" : event.clientX > bounds.left + bounds.width / 2 ? "right" : "left"
    hand.current = { x: event.clientX, startX: event.clientX, t: performance.now(), v: 0, width: narrow ? bounds.width : bounds.width, side: half, id: event.pointerId, moved: false }
  }

  function pointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const grip = hand.current
    if (!grip || grip.id !== event.pointerId) return
    const now = performance.now()
    grip.v = (event.clientX - grip.x) / Math.max(1, now - grip.t)
    grip.x = event.clientX
    grip.t = now
    const dx = event.clientX - grip.startX
    if (!turn) {
      if (Math.abs(dx) < 10) return
      // A page goes the way it's pulled: from the right towards the left turns forward.
      const ahead = narrow ? dx < 0 : grip.side === "right" && dx < 0
      const back = narrow ? dx > 0 : grip.side === "left" && dx > 0
      const to = ahead ? index + 1 : back ? index - 1 : -1
      if (to < 0 || to > maxIndex || (!ahead && !back)) {
        hand.current = null
        return
      }
      grip.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
      onBegin({ from: index, to, drag: true })
      return
    }
    if (!turn.drag) return
    // The edge follows the hand across the whole open book (or the one page on a phone).
    progress.current = Math.min(1, Math.max(0, (forward ? -dx : dx) / (grip.width * (narrow ? 0.85 : 0.75))))
    apply(progress.current)
  }

  function release(cancelled: boolean) {
    const grip = hand.current
    hand.current = null
    if (!grip) return
    if (grip.moved) swallowClick.current = true
    if (!turn?.drag) return
    const p = progress.current
    const flick = (forward ? -grip.v : grip.v) > 0.45
    const done = !cancelled && (p > 0.4 || (flick && p > 0.04))
    const target = done ? 1 : 0
    run(p, target, 160 + 520 * Math.abs(target - p), easeOut)
  }

  const shut = index === 0 && !turn
  const left = turn ? opening(lo).left : opening(index).left
  const right = turn ? opening(hi).right : opening(index).right
  const turnedLeaves = turn ? lo : index
  const stacks = {
    left: Math.min(10, Math.max(0, turnedLeaves - 1) * (thick ? 2.2 : 1.3)),
    right: Math.min(10, Math.max(0, maxIndex - (turn ? hi : index)) * (thick ? 2.2 : 1.3)),
  }

  // Each strip is a slice of the leaf, hinged to the one before it, so together they bend.
  function strip(i: number): React.ReactNode {
    if (!turning) return null
    const slice = (side: "front" | "back") => (
      <div className={`binder-face ${side === "back" ? "is-back" : ""}`}>
        <div className="binder-slice" style={{ width: `${count * 100}%`, left: `${-(side === "front" ? i : count - 1 - i) * 100}%` }}>
          {side === "front" ? turning.front : turning.back}
        </div>
        <span className="binder-shade" ref={(el) => void (shades.current[i * 2 + (side === "back" ? 1 : 0)] = el)} />
      </div>
    )
    return (
      <div
        className={`binder-strip ${i === 0 ? "binder-leaf" : ""} ${turning.stiff ? "is-board" : ""}`}
        ref={(el) => void (strips.current[i] = el)}
        style={i === 0 ? { width: `calc(${narrow ? 100 : 50}% / ${count})` } : undefined}
      >
        {slice("front")}
        {slice("back")}
        {turning.stiff && <span className="binder-board-edge" aria-hidden="true" />}
        {i + 1 < count && strip(i + 1)}
      </div>
    )
  }

  return (
    <div
      className={`binder-stage ${narrow ? "is-narrow" : ""} ${thick ? "is-thick" : ""} ${turn ? "is-turning" : ""}`}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={() => release(false)}
      onPointerCancel={() => release(true)}
      onClickCapture={(event) => {
        // The tap that ends a drag isn't a tap on whatever pocket it ended over.
        if (swallowClick.current) {
          swallowClick.current = false
          event.stopPropagation()
          event.preventDefault()
        }
      }}
    >
      <div
        ref={book}
        className={`binder-book ${shut ? "is-closed" : ""}`}
        style={{ ["--stack-l" as string]: `${stacks.left}px`, ["--stack-r" as string]: `${stacks.right}px` }}
      >
        <div ref={shadow} className="binder-shadow" aria-hidden="true" />
        {!narrow && left && (
          <div className="binder-half is-left">
            {thick && <ZipFrame />}
            <span className="binder-stack is-left" aria-hidden="true" />
            {left}
            <div className="binder-cast" ref={(el) => void (casts.current.left = el)} aria-hidden="true" />
          </div>
        )}
        <div className="binder-half is-right">
          {thick && <ZipFrame />}
          {!shut && <span className="binder-stack is-right" aria-hidden="true" />}
          {right}
          <div className="binder-cast" ref={(el) => void (casts.current.right = el)} aria-hidden="true" />
        </div>
        {!narrow && (left || turn) && <div className="binder-gutter" aria-hidden="true" />}
        {thick && (
          <span className="binder-zip-pull" aria-hidden="true">
            <ZipperPull bail />
          </span>
        )}
        {turn && (
          <div className="binder-leaf-root" inert aria-hidden="true">
            {strip(0)}
          </div>
        )}
      </div>
    </div>
  )
}
