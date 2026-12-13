"use client"

import type { BinderConfig, BinderSticker } from "@/lib/types"

export function BinderCover({
  name,
  binder,
  face = "front",
  className = "",
}: {
  name: string
  binder: BinderConfig
  face?: "front" | "spine"
  className?: string
}) {
  if (face === "spine") {
    return (
      <span className={`binder-spine-face binder-tex binder-tex-${binder.texture} ${binder.style === "toploader" ? "is-thick" : ""} ${className}`} style={{ backgroundColor: binder.coverColor }}>
        <span>{binder.spine || name}</span>
      </span>
    )
  }
  return (
    <div className={`binder-cover binder-tex binder-tex-${binder.texture} ${binder.style === "toploader" ? "is-toploader" : ""} ${className}`} style={{ backgroundColor: binder.coverColor }}>
      <span className="binder-cover-title">{binder.spine || name}</span>
      <span className="binder-grid-badge">{binder.grid}</span>
      {binder.stickers.map((sticker) => (
        <StickerMark key={sticker.id} sticker={sticker} />
      ))}
    </div>
  )
}

export function StickerMark({ sticker, className = "" }: { sticker: BinderSticker; className?: string }) {
  const tape = sticker.stickerId.startsWith("tape")
  return (
    <span
      className={`binder-sticker ${tape ? "is-tape" : ""} binder-sticker-${sticker.stickerId} ${className}`}
      style={{
        left: `${sticker.x * 100}%`,
        top: `${sticker.y * 100}%`,
        transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg) scale(${sticker.scale})`,
      }}
    >
      {tape ? sticker.label || "LABEL" : <StickerArt id={sticker.stickerId} />}
    </span>
  )
}

function StickerArt({ id }: { id: string }) {
  if (id === "pokeball") {
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="14" fill="#fff" stroke="#111" strokeWidth="2" />
        <path d="M2 16h28" stroke="#111" strokeWidth="2" />
        <path d="M4 16a12 12 0 0 1 24 0" fill="#e11d2e" />
        <circle cx="16" cy="16" r="4" fill="#fff" stroke="#111" strokeWidth="2" />
      </svg>
    )
  }
  if (id === "star" || id === "crown" || id === "grail") {
    const label = id === "star" ? "★" : id === "crown" ? "♛" : "◆"
    return <span className="binder-glyph">{label}</span>
  }
  const colors: Record<string, string> = { fire: "#f97316", water: "#38bdf8", grass: "#4ade80", electric: "#facc15", psychic: "#e879f9" }
  return <span className="binder-type" style={{ background: colors[id] ?? "#fff" }} />
}
