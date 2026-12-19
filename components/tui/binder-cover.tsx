"use client"

import { coverTone, grainAlpha, isLightCover } from "@/lib/stickers"
import type { BinderConfig } from "@/lib/types"
import { CoverTrim, ZipperPull } from "./cover-trim"
import { StickerMark } from "./sticker"

export { StickerArt, StickerMark } from "./sticker"

// A card binder's front cover, built up the way the real thing is. A toploader binder is two
// padded boards zipped together round the edge: the zip tape shows round the panel, the slider
// parked by the spine. A regular one is a single padded board stitched round, with an elastic
// strap. The material is a baked relief tile (shade and highlight) over the cover colour, lit by
// one key light from the top left. Sizes are in cqw, so it reads the same on the shelf or the desk.
export function BinderCover({
  name,
  binder,
  className = "",
  overlay,
  fresh,
}: {
  name: string
  binder: BinderConfig
  className?: string
  // Drawn over everything (the sticker editor's frame and handles).
  overlay?: React.ReactNode
  // A sticker just pressed on, which settles into place.
  fresh?: string | null
}) {
  const zip = binder.style === "toploader"
  const tone = coverTone(binder)
  return (
    <div
      className={`binder-cover cover-${binder.texture} ${zip ? "is-toploader" : "is-regular"} ${isLightCover(tone) ? "is-light" : "is-dark"} ${className}`}
      style={{ ["--cover" as string]: binder.coverColor, ["--grain-a" as string]: grainAlpha(tone).toFixed(2) }}
    >
      {zip && <span className="cover-gusset" aria-hidden="true" />}
      {zip && (
        <span className="cover-spine cover-mat" aria-hidden="true">
          <span className="cover-grain" />
          <span className="cover-spec" />
        </span>
      )}
      <span className="cover-panel cover-mat" aria-hidden="true">
        <span className="cover-grain" />
        <span className="cover-spec" />
      </span>
      <span className="cover-stickers">
        {binder.stickers.map((sticker) => (
          <StickerMark key={sticker.id} sticker={sticker} className={sticker.id === fresh ? "is-new" : ""} />
        ))}
      </span>
      {/* Grain faintly through the vinyl, and the panel's light over the stickers too. */}
      <span className="cover-panel-over" aria-hidden="true" />
      <span className="cover-hinge" aria-hidden="true" />
      <CoverTrim zip={zip} />
      <span className="binder-cover-title">{binder.spine || name}</span>
      <span className="binder-grid-badge">{binder.grid.replace("x", "×")}</span>
      {zip ? <ZipperPull /> : <span className="cover-strap" aria-hidden="true" />}
      <span className="cover-light" aria-hidden="true" />
      {overlay}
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
