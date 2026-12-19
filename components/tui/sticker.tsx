"use client"

import { useId } from "react"
import { STICKER_OUTLINES, inStickerSpace, isTape } from "@/lib/stickers"
import type { BinderSticker, StickerFinish } from "@/lib/types"

// Half the die-cut border, in art units (the art is 32 wide; the sticker box is 40).
const B = 2.6

const SPECTRUM = ["#ff7ab8", "#ffe27a", "#8dffa0", "#7ae6ff", "#a590ff", "#ff7ab8"]
const SPECTRUM_AT = [0, 0.18, 0.36, 0.56, 0.78, 1]
const BRUSHED = ["#fdfdfd", "#b9bcc4", "#f3f4f6", "#8f939c", "#e6e8ec", "#a4a8b1"]
const BRUSHED_AT = [0, 0.18, 0.36, 0.55, 0.74, 1]

type Paint = { fill?: string; stroke?: string; width: number }

// The die line, filled and stroked fat so the border follows every point and notch evenly.
function Silhouette({ stickerId, fill, stroke, width }: { stickerId: string } & Paint) {
  if (stickerId === "first-edition") {
    const scale = 0.4
    return (
      <g transform="translate(-4 -2.8) scale(0.4)" fill={fill} stroke={stroke} strokeWidth={width / scale} strokeLinejoin="round">
        <EditionWord fill={fill ?? "none"} />
        <circle cx={50} cy={58} r={21} />
      </g>
    )
  }
  return <path d={STICKER_OUTLINES[stickerId] ?? STICKER_OUTLINES.pokeball} fill={fill} stroke={stroke} strokeWidth={width} strokeLinejoin="round" />
}

export function StickerMark({
  sticker,
  className = "",
  fit = false,
  style,
}: {
  sticker: BinderSticker
  className?: string
  // Fill its box (a tile in the sticker sheet) instead of sitting on a cover.
  fit?: boolean
  style?: React.CSSProperties
}) {
  const place: React.CSSProperties = fit ? {} : { left: `${sticker.x * 100}%`, top: `${sticker.y * 100}%`, rotate: `${sticker.rotation}deg` }
  if (isTape(sticker.stickerId)) {
    return (
      <span className={`binder-sticker is-tape ${fit ? "is-fit" : ""} ${className}`} style={{ ...place, ["--s" as string]: sticker.scale, ...style }}>
        <span className="binder-tape-text">{sticker.label || "LABEL"}</span>
      </span>
    )
  }
  return (
    <span
      className={`binder-sticker is-die-cut is-${sticker.finish ?? "gloss"} ${fit ? "is-fit" : ""} ${className}`}
      style={{ ...place, ["--s" as string]: sticker.scale, ...style }}
    >
      <DieCut sticker={sticker} />
    </span>
  )
}

function DieCut({ sticker }: { sticker: BinderSticker }) {
  const id = `st${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const finish: StickerFinish = sticker.finish ?? "gloss"
  const { rotation: r, scale: s, x, y } = sticker
  const puffy = finish === "puffy"
  const clear = finish === "clear"
  const [ex, ey] = inStickerSpace(r, s, puffy ? 0.5 : 0.165, puffy ? 0.9 : 0.3)
  const [sx, sy] = inStickerSpace(r, 1, 0.05, 0.075)
  const shadow = puffy
    ? `drop-shadow(${sx * 2.2}cqw ${sy * 2.2}cqw .2cqw rgb(0 0 0 / .55)) drop-shadow(0 0 .3cqw rgb(0 0 0 / .3))`
    : clear
      ? `drop-shadow(${sx}cqw ${sy}cqw .05cqw rgb(0 0 0 / .35))`
      : `drop-shadow(${sx}cqw ${sy}cqw .06cqw rgb(0 0 0 / .6)) drop-shadow(0 0 .24cqw rgb(0 0 0 / .28))`
  const band = 0.4 + (x - 0.5) * 0.3 + (y - 0.5) * 0.2
  const phase = (((x * 180 + y * 120 + r * 2) % 360) + 360) % 360
  const turn = `rotate(${-r} 16 16)`
  const all = { x: -12, y: -12, width: 64, height: 64 }
  const masked = (mask: string) => ({ ...all, mask: `url(#${id}-${mask})` })
  const backing = finish === "holo" ? `url(#${id}-holo)` : finish === "foil" ? `url(#${id}-foil)` : clear ? "rgb(255 255 255 / .07)" : "#f7f6f2"
  const bandOpacity = finish === "holo" || finish === "foil" ? 0.7 : 1
  const [rx, ry] = inStickerSpace(r, s, 1.3, 1.7)

  return (
    <svg viewBox="-4 -4 40 40" aria-hidden="true" style={{ filter: shadow }}>
      <defs>
        <mask id={`${id}-m`} maskUnits="userSpaceOnUse" {...all}>
          <Silhouette stickerId={sticker.stickerId} fill="#fff" stroke="#fff" width={B * 2} />
        </mask>
        <mask id={`${id}-rim`} maskUnits="userSpaceOnUse" {...all}>
          <Silhouette stickerId={sticker.stickerId} fill="#fff" stroke="#fff" width={B * 2 + 0.36} />
          {clear && <Silhouette stickerId={sticker.stickerId} fill="#000" stroke="#000" width={B * 2 - 0.3} />}
        </mask>
        <linearGradient id={`${id}-g`} gradientUnits="userSpaceOnUse" x1="-4" y1="-4" x2="36" y2="36" gradientTransform={turn}>
          <stop offset={band - 0.2} stopColor="#fff" stopOpacity="0" />
          <stop offset={band - 0.02} stopColor="#fff" stopOpacity=".22" />
          <stop offset={band} stopColor="#fff" stopOpacity=".62" />
          <stop offset={band + 0.012} stopColor="#fff" stopOpacity=".16" />
          <stop offset={band + 0.22} stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-rimg`} gradientUnits="userSpaceOnUse" x1="4" y1="2" x2="28" y2="30" gradientTransform={turn}>
          <stop offset="0" stopColor="#fff" stopOpacity=".95" />
          <stop offset=".45" stopColor="#fff" stopOpacity="0" />
          <stop offset=".6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".28" />
        </linearGradient>
        {finish === "holo" && (
          <>
            <linearGradient id={`${id}-holo`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="22" y2="9" spreadMethod="repeat" gradientTransform={`rotate(${-r + phase / 6} 16 16) translate(${phase / 12} 0)`}>
              {SPECTRUM.map((color, i) => (
                <stop key={i} offset={SPECTRUM_AT[i]} stopColor={color} />
              ))}
            </linearGradient>
            <pattern id={`${id}-ice`} width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform={`rotate(${-r + 17})`}>
              <path d="M0 0L3.2 0 1.1 1.9z" fill="#fff" fillOpacity=".30" />
              <path d="M0 0L1.1 1.9 0 3.2z" fill="#fff" fillOpacity=".08" />
              <path d="M3.2 0L3.2 3.2 1.1 1.9z" fill="#000" fillOpacity=".10" />
              <path d="M0 3.2L1.1 1.9 3.2 3.2z" fill="#fff" fillOpacity=".18" />
            </pattern>
          </>
        )}
        {finish === "foil" && (
          <linearGradient id={`${id}-foil`} gradientUnits="userSpaceOnUse" x1="-4" y1="0" x2="36" y2="12" gradientTransform={turn}>
            {BRUSHED.map((color, i) => (
              <stop key={i} offset={BRUSHED_AT[i]} stopColor={color} />
            ))}
          </linearGradient>
        )}
      </defs>

      {/* The vinyl's cut edge, showing on the side away from the light. */}
      <g transform={`translate(${ex} ${ey})`}>
        {clear ? (
          <rect {...masked("rim")} fill="rgb(255 255 255 / .16)" />
        ) : (
          <Silhouette stickerId={sticker.stickerId} fill="#b9b6ad" stroke="#b9b6ad" width={B * 2} />
        )}
      </g>
      {!clear && <Silhouette stickerId={sticker.stickerId} fill="#d9d7d0" stroke="#d9d7d0" width={B * 2 + 0.36} />}
      <rect {...masked("rim")} fill={`url(#${id}-rimg)`} opacity={clear ? 0.6 : 1} />
      <rect {...masked("m")} fill={backing} />
      {finish === "holo" && <rect {...masked("m")} fill={`url(#${id}-ice)`} />}
      <g className="sticker-art" opacity={finish === "matte" ? 0.94 : undefined}>
        <StickerArt id={sticker.stickerId} />
      </g>
      {finish === "foil" && <rect {...masked("m")} fill={`url(#${id}-foil)`} opacity=".85" style={{ mixBlendMode: "soft-light" }} />}
      {finish === "matte" ? <rect {...masked("m")} fill="#fff" fillOpacity=".07" /> : <rect {...masked("m")} fill={`url(#${id}-g)`} opacity={bandOpacity} />}
      {puffy && (
        <g mask={`url(#${id}-m)`}>
          <g transform={`translate(${rx} ${ry})`} opacity=".55">
            <Silhouette stickerId={sticker.stickerId} fill="none" stroke="#fff" width={2.2} />
          </g>
          <ellipse cx="16" cy="16" rx="7" ry="3" fill="#fff" fillOpacity=".5" transform={`${turn} translate(-5 -8) rotate(-28 16 16)`} />
        </g>
      )}
    </svg>
  )
}

const TYPE_COLORS: Record<string, [string, string]> = {
  fire: ["#ff8a3d", "#d9480f"],
  water: ["#5cc8ff", "#1971c2"],
  grass: ["#7ee08a", "#2b8a3e"],
  electric: ["#ffe066", "#f08c00"],
  psychic: ["#f78fe0", "#ae3ec9"],
}

// The printed art, in 32×32 units. Gloss isn't printed on: the finish layer lights it, from the cover.
export function StickerArt({ id }: { id: string }) {
  // Unique per sticker: the same gradient id twice on a page resolves to the first, wherever it is.
  const gid = `g-${id}-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  if (id === "pokeball") {
    return (
      <g>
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
      </g>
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
      <g>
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
      </g>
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
  const line = id === "grass" || id === "psychic"
  return (
    <g>
      <defs>
        <radialGradient id={gid} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="14.5" fill={`url(#${gid})`} stroke="rgba(0,0,0,0.5)" strokeWidth="1" />
      <path d={glyph[id] ?? ""} fill="#fff" stroke="#fff" strokeWidth={line ? 2.2 : 0} strokeLinecap="round" fillOpacity={line ? 0 : 1} />
    </g>
  )
}

// The Edition 1 stamp: EDITION arched over a black disc holding a serif 1. Each letter stands on
// a ray from the disc's centre, spaced by its width. Drawn in its own 100×84 units, scaled into
// the sticker's 32-unit box.
const EDITION_LETTERS = ["E", "D", "I", "T", "I", "O", "N"]
const EDITION_ANGLES = [-78, -48, -24, -3, 19, 44, 77]
const EDITION_FONT = "'Arial Black', 'Archivo Black', 'Helvetica Neue', Arial, sans-serif"

function EditionWord({ fill }: { fill: string }) {
  return (
    <g fill={fill} fontFamily={EDITION_FONT} fontWeight={900} fontSize="20.5" textAnchor="middle">
      {EDITION_LETTERS.map((letter, index) => (
        <text key={index} x={50} y={35} transform={`rotate(${EDITION_ANGLES[index]} 50 58)`}>
          {letter}
        </text>
      ))}
    </g>
  )
}

function FirstEditionArt({ gid }: { gid: string }) {
  return (
    <g transform="translate(-4 -2.8) scale(0.4)">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor="#2e2e2e" />
          <stop offset="0.35" stopColor="#0a0a0a" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${gid})`} strokeWidth={0.4} strokeLinejoin="round">
        <EditionWord fill={`url(#${gid})`} />
      </g>
      <circle cx={50} cy={58} r={21} fill={`url(#${gid})`} />
      <text x={50} y={70.5} fill="#fff" fontFamily="Georgia, 'Times New Roman', serif" fontWeight={700} fontSize="34" textAnchor="middle">
        1
      </text>
    </g>
  )
}
