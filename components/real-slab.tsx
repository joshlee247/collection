"use client"

import QRCode from "qrcode"
import { useMemo } from "react"
import { cx } from "./card"
import { Barcode, CardFace, gradeName, type VisualItem } from "./slab-parts"

// Empty slabs cut from real photos (scripts/make-slab-templates.py): the card shows through the
// window and the label is printed on top. Boxes are percentages of the template's width and height.
type Box = [left: number, top: number, width: number, height: number]
type Template = { src: string; width: number; height: number; card: Box; label: Box; logo?: Box }

export const SLAB_TEMPLATES = {
  psa: {
    src: "/images/slab-templates/psa.webp",
    width: 829,
    height: 1400,
    card: [11.626, 27.636, 76.845, 63.532],
    label: [10.709, 5.487, 79.112, 11.032],
    logo: [43.657, 13.432, 13.265, 4.573],
  },
  tag: {
    src: "/images/slab-templates/tag.webp",
    width: 508,
    height: 837,
    card: [11.22, 26.523, 77.559, 64.994],
    label: [11.811, 7.885, 75.984, 15.173],
  },
} satisfies Record<string, Template>

export type RealSlabStyle = keyof typeof SLAB_TEMPLATES

export const realSlabStyle = (grader: string): RealSlabStyle | null =>
  grader === "PSA" ? "psa" : grader === "TAG" ? "tag" : null

const place = ([left, top, width, height]: Box): React.CSSProperties => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  height: `${height}%`,
})

export const slabAspect = (style: RealSlabStyle) => SLAB_TEMPLATES[style].width / SLAB_TEMPLATES[style].height

export function RealSlab({
  item,
  style,
  side = "front",
  window: windowContent,
  className,
}: {
  item: VisualItem
  style: RealSlabStyle
  side?: "front" | "back"
  window?: React.ReactNode
  className?: string
}) {
  const template: Template = SLAB_TEMPLATES[style]
  return (
    <span
      className={cx("relative block w-full select-none [container-type:inline-size]", className)}
      style={{ aspectRatio: `${template.width} / ${template.height}` }}
    >
      <span className="absolute overflow-hidden rounded-[4.6%/3.3%] bg-black" style={place(template.card)}>
        {windowContent ?? <CardFace item={item} />}
        {/* The acrylic over the card: a soft sheen and a little haze. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(118deg,oklch(1_0_0/16%)_0%,oklch(1_0_0/4%)_22%,transparent_38%,transparent_70%,oklch(1_0_0/7%)_86%,oklch(1_0_0/12%)_100%)]"
        />
      </span>
      <img
        src={template.src}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      <span className="absolute" style={place(template.label)}>
        {side === "back" ? <BackLabel item={item} style={style} /> : style === "psa" ? <PsaLabel item={item} /> : <TagLabel item={item} />}
      </span>
    </span>
  )
}

const seedOf = (item: VisualItem) => item.certNumber || `${item.name}${item.set}${item.number}`
const cardNumber = (item: VisualItem) => (item.number ? `#${item.number.split("/")[0]}` : "")

// PSA prints in plain uppercase Helvetica-like type: set, name and number on the left, the
// card number, grade name and grade on the right, and a barcode underneath.
function PsaLabel({ item }: { item: VisualItem }) {
  const logo = SLAB_TEMPLATES.psa.logo
  const label = SLAB_TEMPLATES.psa.label
  // The logo's left edge, as a share of the label's width, so text and barcode stop before it.
  const logoStart = ((logo[0] - label[0]) / label[2]) * 100
  return (
    <span className="absolute inset-0 flex flex-col px-[2.2%] pt-[2.4%] text-[4.05cqw] leading-[1.18] tracking-[0.005em] text-[#1d1d1d] uppercase [font-family:'Helvetica_Neue',Arial,sans-serif]">
      <span className="flex justify-between gap-[3cqw]">
        <span className="min-w-0">
          <span className="block truncate">Pokemon {item.set}</span>
          <span className="block truncate">{item.name}</span>
        </span>
        <span className="shrink-0 text-end">
          <span className="block">{cardNumber(item) || " "}</span>
          <span className="block">{gradeName(item.grader, item.grade).toUpperCase() || " "}</span>
          <span className="block leading-[1.05]">{item.grade || "—"}</span>
        </span>
      </span>
      {/* A short barcode, as PSA prints it, clipped so it always stops before the logo. */}
      <span className="mt-auto mb-[3.2%] flex shrink-0 overflow-hidden" style={{ width: `min(26cqw, ${logoStart - 4}%)` }}>
        <Barcode seed={seedOf(item)} className="h-[2.7cqw] shrink-0 text-[#1d1d1d]" />
      </span>
      {item.certNumber && (
        <span className="absolute right-[2.2%] bottom-[3.2%] text-[2.4cqw] leading-none tabular-nums">{item.certNumber}</span>
      )}
    </span>
  )
}

function QrCode({ text, className }: { text: string; className?: string }) {
  const path = useMemo(() => {
    const qr = QRCode.create(text, { errorCorrectionLevel: "L" })
    const size = qr.modules.size
    let d = ""
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) if (qr.modules.get(x, y)) d += `M${x} ${y}h1v1h-1z`
    }
    return { d, size }
  }, [text])
  return (
    <svg
      aria-hidden="true"
      viewBox={`-1 -1 ${path.size + 2} ${path.size + 2}`}
      className={cx("block bg-white", className)}
      shapeRendering="crispEdges"
    >
      <path d={path.d} fill="black" />
    </svg>
  )
}

// TAG prints bold white type on black: four lines of details, a QR code, the cert number on its
// side and a large grade.
function TagLabel({ item }: { item: VisualItem }) {
  const lines = [item.name, "Pokémon TCG", [item.set, item.number && `#${item.number}`].filter(Boolean).join(" ")]
  return (
    <span className="absolute inset-0 flex items-center gap-[2.2cqw] px-[4.5%] pt-[2.5%] text-white">
      <span className="min-w-0 flex-1 text-[2.75cqw] leading-[1.32] font-bold tracking-[0.01em] uppercase">
        {lines.filter(Boolean).map((line, index) => (
          <span key={index} className="block truncate">
            {line}
          </span>
        ))}
      </span>
      <QrCode text={item.certNumber ? `TAG ${item.certNumber}` : `${item.name} ${item.set}`} className="w-[10.5cqw] shrink-0" />
      {item.certNumber && (
        <span className="shrink-0 rotate-180 text-[1.9cqw] leading-none font-semibold text-white/85 [writing-mode:vertical-rl]">
          {item.certNumber}
        </span>
      )}
      <span className="flex w-[15cqw] shrink-0 flex-col items-center">
        <span className="text-[12cqw] leading-[0.86] font-bold tracking-[-0.02em] tabular-nums">{item.grade || "—"}</span>
        <span className="mt-[1cqw] text-[2.2cqw] font-bold whitespace-nowrap uppercase">
          {gradeName(item.grader, item.grade) || " "}
        </span>
      </span>
    </span>
  )
}

// The back of the label: the grader, the cert and a holographic seal.
function BackLabel({ item, style }: { item: VisualItem; style: RealSlabStyle }) {
  const psa = style === "psa"
  return (
    <span
      className={cx(
        "absolute flex items-center justify-between gap-[3cqw] px-[4%]",
        psa ? "-inset-x-[0.2%] -top-[1%] -bottom-[45%] bg-[#efefef] text-[#1d1d1d]" : "inset-0 bg-[#0b0b0b] text-white"
      )}
    >
      <span className="flex min-w-0 flex-col gap-[1.4cqw]">
        <span
          className={cx(
            "text-[6.5cqw] leading-none font-black tracking-tight",
            psa ? "text-[oklch(0.42_0.17_260)] italic" : "tracking-[0.18em] [font-family:Georgia,serif]"
          )}
        >
          {psa ? "PSA" : "TAG"}
        </span>
        <Barcode seed={`${seedOf(item)}back`} className="h-[3cqw]" />
        {item.certNumber && <span className="text-[2.4cqw] leading-none tabular-nums opacity-75">Cert {item.certNumber}</span>}
      </span>
      <span
        aria-hidden="true"
        className="aspect-square w-[13cqw] shrink-0 rounded-full border-[0.4cqw] border-white/70 bg-[conic-gradient(from_var(--turn,0deg),oklch(0.8_0.12_330),oklch(0.85_0.12_90),oklch(0.8_0.12_170),oklch(0.75_0.12_255),oklch(0.8_0.12_330))] shadow-[inset_0_0_2cqw_oklch(1_0_0/60%)]"
      />
    </span>
  )
}
