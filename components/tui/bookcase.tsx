"use client"

import { Button } from "@ui-sdk/react/button"
import Link from "next/link"
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react"
import { formatCount } from "@/lib/format"
import type { DirectoryNode } from "@/lib/directory"
import { coverTone, grainAlpha, isLightCover } from "@/lib/stickers"
import type { BinderConfig } from "@/lib/types"
import { BinderCover } from "./binder-cover"

// The page-flip reader for a binder, when the page can show one in place (the terminal app
// provides it). Without it, opening a binder goes to its own page.
// How a binder taken off the shelf is shown: opened to its pages, or shut, to decorate its cover.
export type ReaderMode = "open" | "stickers"
export type BinderReader = (binderId: string, onBack: () => void, mode: ReaderMode) => React.ReactNode
export const BinderReaderContext = createContext<BinderReader | null>(null)

// Sizes, in px. A binder stands on the shelf showing its spine; picked, it turns to face you and
// grows to `lift` times its height, and the books beside it slide apart to make room.
const GAP = 2
const PAD = 16
const ASPECT = 0.74 // cover width / height

type Metrics = { height: number; cover: number; lift: number; room: number; info: number }

function metricsFor(width: number): Metrics {
  const height = width < 520 ? 132 : width < 900 ? 156 : 176
  const cover = Math.round(height * ASPECT)
  // The open cover and its padding must fit the shelf's width, and not tower over a phone.
  const lift = Math.max(1.4, Math.min(2.1, (width - 2 * PAD - 56) / cover, 330 / height))
  return { height, cover, lift, room: 40, info: 96 }
}

const spineWidth = (binder: BinderConfig) => (binder.style === "toploader" ? 50 : 34)

export function Bookcase({ binders: nodes, title = "Binders" }: { binders: DirectoryNode[]; title?: string }) {
  const binders = nodes.filter((node): node is DirectoryNode & { portfolio: { binder: BinderConfig } } => Boolean(node.portfolio.binder))
  const reader = useContext(BinderReaderContext)
  const [picked, setPicked] = useState<string | null>(null)
  const [reading, setReading] = useState<{ id: string; mode: ReaderMode } | null>(null)
  const [metrics, setMetrics] = useState<Metrics>(() => metricsFor(1280))
  const [scroll, setScroll] = useState({ left: 0, width: 1, client: 1 })
  const scroller = useRef<HTMLDivElement>(null)
  const section = useRef<HTMLElement>(null)
  const swipe = useRef<{ x: number; id: string } | null>(null)
  const swiped = useRef(false)

  // Size the shelf to the room it has.
  useLayoutEffect(() => {
    const el = section.current
    if (!el) return
    const apply = () => setMetrics(metricsFor(el.clientWidth))
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(el)
    return () => observer.disconnect()
  }, [reading])

  const measure = useCallback(() => {
    const el = scroller.current
    if (el) setScroll({ left: el.scrollLeft, width: el.scrollWidth, client: el.clientWidth })
  }, [])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    if (el.firstElementChild) observer.observe(el.firstElementChild)
    return () => observer.disconnect()
  }, [measure, reading, binders.length])

  // Coming back from a binder's page (`?binder=id`) shows that binder's cover.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("binder")
    if (!wanted || !binders.some((node) => node.portfolio.id === wanted)) return
    const frame = requestAnimationFrame(() => pick(wanted))
    return () => cancelAnimationFrame(frame)
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const openWidth = Math.round(metrics.cover * metrics.lift) + 2 * 28

  // Scrolls the shelf so the picked binder ends up centred, measured where it will be once the
  // books have moved (every other binder back on its spine).
  const centre = useCallback(
    (id: string | null) => {
      const el = scroller.current
      if (!el || !id) return
      const at = binders.findIndex((node) => node.portfolio.id === id)
      if (at < 0) return
      const before = binders.slice(0, at).reduce((sum, node) => sum + spineWidth(node.portfolio.binder) + GAP, PAD)
      const target = before + openWidth / 2 - el.clientWidth / 2
      el.scrollTo?.({ left: Math.max(0, target), behavior: "smooth" })
    },
    [binders, openWidth]
  )

  function pick(id: string | null) {
    setPicked(id)
    centre(id)
  }

  function open(id: string, mode: ReaderMode = "open") {
    if (!reader) {
      // Only outside the terminal app (no reader to show it in): go to the binder's own page.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/p/${id}`)
      return
    }
    setPicked(id)
    setReading({ id, mode })
  }

  function back() {
    setReading(null)
    requestAnimationFrame(() => {
      centre(picked)
      section.current?.querySelector<HTMLElement>(".book.is-open .book-btn")?.focus()
    })
  }

  if (binders.length === 0) return null
  const current = binders.find((node) => node.portfolio.id === picked) ?? null
  const scrollable = scroll.width > scroll.client + 1

  if (reading && reader) {
    return (
      <section ref={section} className="tui-panel bookcase is-reading" aria-label={`${title}: reading`}>
        <ReaderSlot reader={reader} id={reading.id} mode={reading.mode} onBack={back} />
      </section>
    )
  }

  const stageHeight = metrics.room + Math.round(metrics.height * metrics.lift)
  const thumb = scroll.client / scroll.width
  const by = (direction: 1 | -1) => scroller.current?.scrollBy?.({ left: direction * scroll.client * 0.7, behavior: "smooth" })

  return (
    <section
      ref={section}
      className="tui-panel bookcase"
      aria-labelledby="bookcase-heading"
      style={
        {
          "--spine-h": `${metrics.height}px`,
          "--cover-w": `${metrics.cover}px`,
          "--lift": metrics.lift,
          "--stage-h": `${stageHeight}px`,
          "--info-h": `${metrics.info}px`,
          "--open-w": `${openWidth}px`,
          "--gap": `${GAP}px`,
          "--pad": `${PAD}px`,
        } as React.CSSProperties
      }
      onKeyDown={(event) => {
        if (event.key === "Escape" && picked) {
          event.preventDefault()
          pick(null)
        }
        if ((event.key === "ArrowRight" || event.key === "Enter") && picked && (event.target as HTMLElement).closest(".book.is-open")) {
          event.preventDefault()
          open(picked)
        }
      }}
    >
      <header className="bookcase-head">
        <h2 id="bookcase-heading">
          {title} <span className="tui-dim">{binders.length}</span>
        </h2>
        {scrollable && (
          <div className="bookcase-arrows">
            <Button className="tui-text-btn" aria-label="Scroll the shelf left" disabled={scroll.left <= 1} onClick={() => by(-1)}>
              [←]
            </Button>
            <Button
              className="tui-text-btn"
              aria-label="Scroll the shelf right"
              disabled={scroll.left >= scroll.width - scroll.client - 1}
              onClick={() => by(1)}
            >
              [→]
            </Button>
          </div>
        )}
      </header>

      <div ref={scroller} className="bookcase-scroller" onScroll={measure}>
        <ul className="bookcase-row" aria-label="Binders">
          {binders.map((node) => {
            const binder = node.portfolio.binder
            const isOpen = picked === node.portfolio.id
            const name = node.portfolio.name
            return (
              <li
                key={node.portfolio.id}
                className={`book ${isOpen ? "is-open" : ""} ${binder.style === "toploader" ? "is-thick" : ""}`}
                style={{ "--spine-w": `${spineWidth(binder)}px` } as React.CSSProperties}
              >
                <div className="book-stage">
                  <span className="book-tip" aria-hidden="true">
                    {name}
                  </span>
                  <span className="book-floor" aria-hidden="true" />
                  <button
                    type="button"
                    className="book-btn"
                    aria-expanded={isOpen}
                    aria-label={isOpen ? `Open ${name}` : `${name}, ${formatCount(node.count, "card")}`}
                    onPointerDown={(event) => {
                      swiped.current = false
                      if (isOpen) swipe.current = { x: event.clientX, id: node.portfolio.id }
                    }}
                    onPointerUp={(event) => {
                      const start = swipe.current
                      swipe.current = null
                      if (start && start.id === node.portfolio.id && event.clientX - start.x < -40) {
                        swiped.current = true
                        open(node.portfolio.id)
                      }
                    }}
                    onClick={() => {
                      if (swiped.current) return
                      if (isOpen) open(node.portfolio.id)
                      else pick(node.portfolio.id)
                    }}
                  >
                    <span className="book-lift">
                      <span className="book-body">
                        <span
                          className={`book-face book-spine cover-${binder.texture} ${isLightCover(coverTone(binder)) ? "is-light" : ""}`}
                          style={{ "--cover": binder.coverColor, "--grain-a": grainAlpha(coverTone(binder)).toFixed(2) } as React.CSSProperties}
                        >
                          <span className="book-spine-grain" aria-hidden="true" />
                          <span className="book-spine-title">{binder.spine || name}</span>
                          <span className="book-spine-badge">{binder.grid.replace("x", "×")}</span>
                        </span>
                        <span className="book-face book-front">
                          <span className="book-front-art">
                            <BinderCover name={name} binder={binder} />
                          </span>
                        </span>
                      </span>
                    </span>
                  </button>
                </div>
                <div className="book-info" aria-hidden={!isOpen}>
                  {isOpen && (
                    <>
                      <p className="book-info-title">{name}</p>
                      <p className="tui-dim">
                        {binder.grid.replace("x", "×")} · {binder.style} · {formatCount(node.count, "card")}
                      </p>
                      <div className="book-info-actions">
                        {reader ? (
                          <Button className="tui-text-btn" onClick={() => open(node.portfolio.id)}>
                            Open binder
                          </Button>
                        ) : (
                          <Button className="tui-text-btn" render={<Link href={`/p/${node.portfolio.id}`} />}>
                            Open binder
                          </Button>
                        )}
                        {reader ? (
                          <Button className="tui-text-btn" aria-label={`Decorate the cover of ${name}`} onClick={() => open(node.portfolio.id, "stickers")}>
                            Cover
                          </Button>
                        ) : (
                          <Button className="tui-text-btn" aria-label={`Customize the cover of ${name}`} render={<Link href={`/p/${node.portfolio.id}?cover=1`} />}>
                            Cover
                          </Button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {scrollable && (
        <div className="bookcase-track" aria-hidden="true">
          <span
            className="bookcase-thumb"
            style={{
              width: `${thumb * 100}%`,
              left: `${(scroll.left / scroll.width) * 100}%`,
            }}
          />
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {current ? `${current.portfolio.name}: ${formatCount(current.count, "card")}. Press Enter to open it.` : ""}
      </p>
    </section>
  )
}

function ReaderSlot({ reader, id, mode, onBack }: { reader: BinderReader; id: string; mode: ReaderMode; onBack: () => void }) {
  return reader(id, onBack, mode)
}
