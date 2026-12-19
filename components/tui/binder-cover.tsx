"use client"

import { useId } from "react"
import type { BinderConfig, BinderSticker } from "@/lib/types"

// A card binder's front cover, built up the way the real thing is: the material (grain or weave
// tinted by the cover colour), the hinge crease by the spine, stitching round a padded edge (or a
// zip round three sides on a toploader binder), the foil-stamped name, stickers, the elastic
// strap that holds it shut, and the light falling across all of it. Sizes are in cqw, so it reads
// the same as a 137px cover on the shelf or a 400px one on the desk.
export function BinderCover({
  name,
  binder,
  face = "front",
  className = "",
  children,
}: {
  name: string
  binder: BinderConfig
  face?: "front" | "spine"
  className?: string
  // Drawn over the stickers but under the strap and light (the sticker editor's handles).
  children?: React.ReactNode
}) {
  const zip = binder.style === "toploader"
  if (face === "spine") {
    return (
      <span className={`binder-spine-face binder-tex binder-tex-${binder.texture} ${zip ? "is-thick" : ""} ${className}`} style={{ backgroundColor: binder.coverColor }}>
        <span>{binder.spine || name}</span>
      </span>
    )
  }
  return (
    <div className={`binder-cover cover-${binder.texture} ${zip ? "is-toploader" : "is-regular"} ${className}`} style={{ ["--cover" as string]: binder.coverColor }}>
      {/* The material sits on its own layer: sizes inside the cover can be relative to the cover. */}
      <span className={`cover-skin binder-tex binder-tex-${binder.texture}`} style={{ backgroundColor: binder.coverColor }} aria-hidden="true" />
      <span className="cover-hinge" aria-hidden="true" />
      {zip ? (
        <span className="cover-zip" aria-hidden="true">
          <span className="cover-zip-pull" />
        </span>
      ) : (
        <span className="cover-stitch" aria-hidden="true" />
      )}
      <span className="binder-cover-title">{binder.spine || name}</span>
      <span className="binder-grid-badge">{binder.grid.replace("x", "×")}</span>
      {binder.stickers.map((sticker) => (
        <StickerMark key={sticker.id} sticker={sticker} />
      ))}
      {children}
      {!zip && <span className="cover-strap" aria-hidden="true" />}
      <span className="cover-light" aria-hidden="true" />
    </div>
  )
}

// The inside of a cover: soft microfibre, stitched round, with the maker's mark pressed in.
export function BinderLiner({ name, binder, side = "front" }: { name: string; binder: BinderConfig; side?: "front" | "back" }) {
  return (
    <div className={`binder-liner is-${side}`} style={{ ["--cover" as string]: binder.coverColor }}>
      <span className="binder-liner-stitch" aria-hidden="true" />
      {side === "front" && (
        <span className="binder-liner-mark" aria-hidden="true">
          <span>vault</span>
          <span>{(binder.spine || name).toLowerCase()}</span>
        </span>
      )}
    </div>
  )
}

export function StickerMark({ sticker, className = "" }: { sticker: BinderSticker; className?: string }) {
  const tape = sticker.stickerId.startsWith("tape")
  return (
    <span
      className={`binder-sticker ${tape ? "is-tape" : "is-die-cut"} binder-sticker-${sticker.stickerId} ${className}`}
      style={{
        left: `${sticker.x * 100}%`,
        top: `${sticker.y * 100}%`,
        transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg) scale(${sticker.scale})`,
      }}
    >
      {tape ? <span className="binder-tape-text">{sticker.label || "LABEL"}</span> : <StickerArt id={sticker.stickerId} />}
    </span>
  )
}

const TYPE_COLORS: Record<string, [string, string]> = {
  fire: ["#ff8a3d", "#d9480f"],
  water: ["#5cc8ff", "#1971c2"],
  grass: ["#7ee08a", "#2b8a3e"],
  electric: ["#ffe066", "#f08c00"],
  psychic: ["#f78fe0", "#ae3ec9"],
}

// Vector art, so a sticker stays crisp at any size; each has a highlight for the vinyl's gloss.
export function StickerArt({ id }: { id: string }) {
  // Unique per sticker: the same gradient id twice on a page resolves to the first, wherever it is.
  const gid = `g-${id}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  if (id === "pokeball") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <radialGradient id={`${gid}-r`} cx="0.35" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#ff6b6b" />
            <stop offset="1" stopColor="#b3001b" />
          </radialGradient>
          <radialGradient id={`${gid}-w`} cx="0.35" cy="0.2" r="0.9">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#d0d0d0" />
          </radialGradient>
        </defs>
        <circle cx="16" cy="16" r="14.5" fill={`url(#${gid}-w)`} stroke="#111" strokeWidth="1.6" />
        <path d="M1.5 16a14.5 14.5 0 0 1 29 0z" fill={`url(#${gid}-r)`} stroke="#111" strokeWidth="1.6" />
        <path d="M1.5 16h29" stroke="#111" strokeWidth="2.4" />
        <circle cx="16" cy="16" r="4.6" fill="#f5f5f5" stroke="#111" strokeWidth="2" />
        <circle cx="16" cy="16" r="2" fill="none" stroke="#bbb" strokeWidth="0.8" />
        <ellipse cx="10.5" cy="8" rx="5" ry="2.4" fill="#fff" opacity="0.45" transform="rotate(-25 10.5 8)" />
      </svg>
    )
  }
  if (id === "first-edition") return <FirstEditionArt gid={gid} />
  if (id === "star" || id === "crown" || id === "grail") {
    const path =
      id === "star"
        ? "M16 2.5l4.1 8.6 9.4 1.2-6.9 6.5 1.8 9.3L16 23.6l-8.4 4.5 1.8-9.3-6.9-6.5 9.4-1.2z"
        : id === "crown"
          ? "M3.5 24.5l-1.5-15 7.5 6 6.5-11 6.5 11 7.5-6-1.5 15z"
          : "M16 2.5l11.5 11L16 29.5 4.5 13.5z"
    const [light, dark] = id === "grail" ? ["#d6f5ff", "#4aa3c7"] : ["#fff3b0", "#c98a00"]
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={light} />
            <stop offset="0.45" stopColor={dark} />
            <stop offset="0.6" stopColor={light} />
            <stop offset="1" stopColor={dark} />
          </linearGradient>
        </defs>
        <path d={path} fill={`url(#${gid})`} stroke="rgba(0,0,0,0.55)" strokeWidth="1" strokeLinejoin="round" />
        {id === "crown" && (
          <>
            <path d="M3.5 24.5h25v3h-25z" fill={dark} stroke="rgba(0,0,0,0.55)" strokeWidth="1" />
            <circle cx="16" cy="20" r="2" fill="#e03131" />
          </>
        )}
        {id === "grail" && <path d="M4.5 13.5h23M16 2.5l-4 11 4 16 4-16z" fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="0.8" />}
      </svg>
    )
  }
  const [light, dark] = TYPE_COLORS[id] ?? ["#fff", "#999"]
  const glyph: Record<string, string> = {
    fire: "M16 6c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z",
    water: "M16 6c3 5 7 9 7 13a7 7 0 0 1-14 0c0-4 4-8 7-13z",
    grass: "M9 22c0-8 6-13 14-14-1 8-6 14-14 14zm0 0l7-7",
    electric: "M18 5l-9 13h6l-2 9 9-13h-6z",
    psychic: "M16 9a7 7 0 1 0 0 14 4 4 0 1 0 0-8",
  }
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="14.5" fill={`url(#${gid})`} stroke="rgba(0,0,0,0.5)" strokeWidth="1" />
      <path d={glyph[id] ?? ""} fill="#fff" stroke="#fff" strokeWidth={id === "grass" || id === "psychic" ? 2.2 : 0} strokeLinecap="round" fillOpacity={id === "grass" || id === "psychic" ? 0 : 1} />
      <ellipse cx="11" cy="8.5" rx="5.5" ry="2.6" fill="#fff" opacity="0.4" transform="rotate(-25 11 8.5)" />
    </svg>
  )
}

// The Edition 1 stamp: EDITION arched over a black disc holding a serif 1. Each letter stands on
// a ray from the disc's centre, spaced by its width, and the white backing is the same shapes
// stroked fat, so the die cut wraps the whole badge in one outline.
const EDITION_LETTERS = ["E", "D", "I", "T", "I", "O", "N"]
const EDITION_ANGLES = [-78, -48, -24, -3, 19, 44, 77]
const EDITION_FONT = "'Arial Black', 'Archivo Black', 'Helvetica Neue', Arial, sans-serif"

function FirstEditionArt({ gid }: { gid: string }) {
  const cx = 50
  const cy = 58
  const word = (fill: string, stroke: number) => (
    <g fill={fill} stroke={fill} strokeWidth={stroke} strokeLinejoin="round" fontFamily={EDITION_FONT} fontWeight={900} fontSize="20.5" textAnchor="middle">
      {EDITION_LETTERS.map((letter, index) => (
        <text key={index} x={cx} y={cy - 23} transform={`rotate(${EDITION_ANGLES[index]} ${cx} ${cy})`}>
          {letter}
        </text>
      ))}
    </g>
  )
  return (
    <svg viewBox="0 0 100 84" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#2e2e2e" />
          <stop offset="0.35" stopColor="#0a0a0a" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
      </defs>
      {word("#fafafa", 9)}
      <circle cx={cx} cy={cy} r="25.5" fill="#fafafa" />
      {word(`url(#${gid})`, 0.4)}
      <circle cx={cx} cy={cy} r="21" fill={`url(#${gid})`} />
      <text x={cx} y={cy + 12.5} fill="#fff" fontFamily="Georgia, 'Times New Roman', serif" fontWeight={700} fontSize="34" textAnchor="middle">
        1
      </text>
      <ellipse cx="40" cy="44" rx="8" ry="3" fill="#fff" opacity="0.1" transform="rotate(-30 40 44)" />
    </svg>
  )
}
