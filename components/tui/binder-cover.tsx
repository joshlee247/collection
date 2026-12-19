"use client"

import { coverTone, grainAlpha, isLightCover } from "@/lib/stickers"
import type { BinderConfig } from "@/lib/types"
import { CoverTrim, ZipCoil, ZipFrame, ZipperPull } from "./cover-trim"
import { StickerMark } from "./sticker"

export { StickerArt, StickerMark } from "./sticker"

// A card binder's front cover, modelled on a Vault X Exo-Tec binder: one padded board wrapped
// round the spine and stitched round its edge, the name heat-debossed tone on tone. A zip binder
// shows its black coil past the board on the right and bottom, and its rubber pull pokes out past
// the top by the spine; a strap binder has an elastic strap instead. The material is a baked
// relief tile (shade and highlight) over the cover colour, lit by one key light from the top left.
// Sizes are in cqw, so it reads the same on the shelf or the desk.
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
  const title = binder.spine || name
  return (
    <div
      className={`binder-cover cover-${binder.texture} ${zip ? "is-toploader" : "is-regular"} ${isLightCover(tone) ? "is-light" : "is-dark"} ${className}`}
      style={{ ["--cover" as string]: binder.coverColor, ["--grain-a" as string]: grainAlpha(tone).toFixed(2) }}
    >
      {/* First, so it tucks under the board's lip. */}
      {zip && (
        <span className="cover-zip-pull" aria-hidden="true">
          <ZipperPull />
        </span>
      )}
      <span className="cover-body">
        {zip && (
          <span className="cover-gusset" aria-hidden="true">
            <ZipCoil />
          </span>
        )}
        <span className="cover-panel cover-mat" aria-hidden="true">
          <span className="cover-grain" />
          <span className="cover-spec" />
        </span>
        <span className="cover-hinge" aria-hidden="true" />
        <CoverTrim zip={zip} />
        <span className="binder-cover-title" style={{ ["--title" as string]: titleSize(title) }}>
          {title}
        </span>
        <span className="binder-grid-badge">{binder.grid.replace("x", "×")}</span>
        <span className="cover-stickers">
          {binder.stickers.map((sticker) => (
            <StickerMark key={sticker.id} sticker={sticker} className={sticker.id === fresh ? "is-new" : ""} />
          ))}
        </span>
        {/* Grain faintly through the vinyl, and the board's light over the stickers too. */}
        <span className="cover-panel-over" aria-hidden="true" />
        {!zip && <span className="cover-strap" aria-hidden="true" />}
        <span className="cover-light" aria-hidden="true" />
      </span>
      {overlay}
    </div>
  )
}

// A short name is pressed in large, like a wordmark; a long one steps down to fit two lines.
function titleSize(text: string) {
  return text.length <= 7 ? "13cqw" : text.length <= 11 ? "10.4cqw" : text.length <= 16 ? "8.6cqw" : "7.4cqw"
}

// The inside of a cover: soft microfibre, stitched round, with the maker's mark pressed in.
export function BinderLiner({ name, binder, side = "front" }: { name: string; binder: BinderConfig; side?: "front" | "back" }) {
  return (
    <div className={`binder-liner is-${side}`} style={{ ["--cover" as string]: binder.coverColor }}>
      {binder.style === "toploader" && <ZipFrame />}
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
