"use client"

import { PackageIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { KIND_DOT } from "@/lib/kinds"
import { KIND_LABELS, type Item, type ItemKind } from "@/lib/types"
import { Badge, cx } from "./card"
import { RealSlab, realSlabStyle } from "./real-slab"
import {
  Barcode,
  CardFace,
  DotCode,
  gradeName,
  slabStyle,
  useIsSlabPhoto,
  type SlabStyle,
  type VisualItem,
} from "./slab-parts"

export { Barcode, CardFace, gradeName, slabStyle, useIsSlabPhoto, type SlabStyle, type VisualItem }


export function KindBadge({ kind }: { kind: ItemKind }) {
  return (
    <Badge>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${KIND_DOT[kind]}`} />
      {KIND_LABELS[kind]}
    </Badge>
  )
}

export function Toploader({ item, lift = true }: { item: VisualItem; lift?: boolean }) {
  return (
    <span className="group/visual relative flex aspect-[5/7] w-full items-center justify-center [container-type:inline-size]">
      <span
        className={cx(
          "absolute top-[3.5%] left-[8.5%] aspect-[63/88] w-[83%] transition-transform duration-300",
          lift && "group-hover/visual:-translate-y-[12%]"
        )}
      >
        <CardFace item={item} />
      </span>
      <img
        src="/images/toploader.webp"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 z-10 h-full w-full object-contain"
      />
    </span>
  )
}

function SlabLabel({ item, style }: { item: VisualItem; style: SlabStyle }) {
  const grader = item.grader && item.grader !== "Other" ? item.grader : "Graded"
  const name = gradeName(item.grader, item.grade)
  const number = item.number ? `#${item.number.split("/")[0]}` : ""
  const lines = [item.set ? `Pokémon ${item.set}` : "Pokémon", item.name].filter(Boolean)
  const seed = item.certNumber || `${item.name}${item.set}${item.number}`

  if (style === "tag") {
    return (
      <span className="relative block border-[0.5cqw] border-[oklch(0.75_0_0)] bg-black px-[4cqw] pt-[5cqw] pb-[3.5cqw] text-white">
        <span className="absolute -top-[2.6cqw] left-1/2 -translate-x-1/2 bg-black px-[2cqw] text-[3.6cqw] leading-none font-black tracking-[0.18em] text-[oklch(0.9_0_0)] [font-family:Georgia,serif]">
          {grader}
        </span>
        <span className="flex items-center gap-[3cqw]">
          <span className="min-w-0 flex-1 text-[3.1cqw] leading-[1.3] font-semibold uppercase">
            {lines.map((line) => (
              <span key={line} className="line-clamp-2">
                {line}
              </span>
            ))}
            {number && <span className="block truncate">{number}</span>}
          </span>
          <span className="w-[12cqw] shrink-0">
            <DotCode seed={seed} />
          </span>
          {item.certNumber && (
            <span className="shrink-0 text-[2cqw] leading-none font-medium text-[oklch(0.7_0_0)] [writing-mode:vertical-rl] rotate-180">
              {item.certNumber}
            </span>
          )}
          <span className="flex shrink-0 flex-col items-center">
            <span className="text-[13cqw] leading-[0.9] font-bold tabular-nums">{item.grade || "—"}</span>
            {name && <span className="text-[2.4cqw] font-bold whitespace-nowrap uppercase">{name}</span>}
          </span>
        </span>
      </span>
    )
  }

  const psa = style === "psa"
  return (
    <span
      className={cx(
        "flex flex-col gap-[2cqw] border-[2cqw] px-[3cqw] pt-[2cqw] pb-[1.5cqw] text-black",
        psa ? "border-[oklch(0.55_0.21_27)] bg-white" : "border-[oklch(0.86_0_0)] bg-[oklch(0.97_0_0)]"
      )}
    >
      <span className="flex gap-[3cqw] text-[3.6cqw] leading-[1.25] uppercase">
        <span className="min-w-0 flex-1">
          {lines.map((line) => (
            <span key={line} className="line-clamp-2">
              {line}
            </span>
          ))}
        </span>
        <span className="shrink-0 text-end">
          <span className="block">{number || "\u00a0"}</span>
          <span className="block whitespace-nowrap">{name || "\u00a0"}</span>
          <span className="block font-medium tabular-nums">{item.grade || "—"}</span>
        </span>
      </span>
      <span className="flex items-end justify-between gap-[3cqw]">
        <span className="flex min-w-0 flex-col gap-[0.6cqw]">
          <Barcode seed={seed} className="h-[3.4cqw]" />
          {item.certNumber && <span className="truncate text-[2.2cqw] leading-none tabular-nums">{item.certNumber}</span>}
        </span>
        <span
          className={cx(
            "-mb-[1.5cqw] px-[2cqw] py-[0.6cqw] text-[3.6cqw] leading-none font-black tracking-tight italic",
            psa ? "bg-[oklch(0.94_0_0)] text-[oklch(0.42_0.17_260)]" : "bg-black text-white not-italic"
          )}
        >
          {grader}
        </span>
      </span>
    </span>
  )
}

export function Slab({ item }: { item: VisualItem }) {
  const photo = useIsSlabPhoto(item.imageUrl)
  const real = realSlabStyle(item.grader)
  if (photo) {
    return (
      <span className="block w-full">
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          draggable={false}
          className="block w-full transition-transform duration-300 group-hover/tile:-translate-y-1"
        />
      </span>
    )
  }
  if (real) {
    return <RealSlab item={item} style={real} className="transition-transform duration-300 group-hover/tile:-translate-y-1" />
  }
  return (
    <span className="block w-full [container-type:inline-size]">
      <SlabCase item={item} className="transition-transform duration-300 group-hover/tile:-translate-y-1" />
    </span>
  )
}

export const SLAB_CASE = {
  tag: "bg-[linear-gradient(160deg,oklch(0.24_0_0),oklch(0.1_0_0)_45%,oklch(0.17_0_0))] shadow-[inset_0_0_0_0.6cqw_oklch(0.4_0_0),inset_0_0_0_2.2cqw_oklch(0.14_0_0),inset_0_0_0_2.6cqw_oklch(0.32_0_0)]",
  light:
    "bg-[linear-gradient(160deg,oklch(0.98_0_0),oklch(0.88_0_0)_50%,oklch(0.95_0_0))] shadow-[inset_0_0_0_0.6cqw_oklch(1_0_0),inset_0_0_0_2.2cqw_oklch(0.9_0_0),inset_0_0_0_2.6cqw_oklch(0.78_0_0)]",
}

export function CardWindow({ style, children }: { style: SlabStyle; children: React.ReactNode }) {
  return (
    <span
      className={cx(
        "relative mx-auto block w-[92%] rounded-[2cqw] p-[2.5cqw]",
        style === "tag" ? "bg-black/60 shadow-[inset_0_0_0_0.5cqw_oklch(0.3_0_0)]" : "bg-white/70 shadow-[inset_0_0_0_0.5cqw_oklch(0.85_0_0)]"
      )}
    >
      <span className="block aspect-[63/88] [container-type:inline-size]">{children}</span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(125deg,oklch(1_0_0/18%),transparent_30%,transparent_70%,oklch(1_0_0/8%))]"
      />
    </span>
  )
}

// The front of a drawn slab. Sizes are in cqw, so it needs an inline-size container around it.
export function SlabCase({ item, fixed = false, className }: { item: VisualItem; fixed?: boolean; className?: string }) {
  const style = slabStyle(item.grader)
  return (
    <span
      className={cx(
        "relative flex w-full flex-col gap-[5cqw] p-[4cqw]",
        fixed ? "h-full justify-between overflow-hidden rounded-[2.5cqw] pb-[6cqw]" : "rounded-[4cqw] pb-[7cqw]",
        SLAB_CASE[style === "tag" ? "tag" : "light"],
        className
      )}
    >
      <SlabLabel item={item} style={style} />
      <CardWindow style={style}>
        <CardFace item={item} />
      </CardWindow>
    </span>
  )
}

export function SealedBox({ item }: { item: VisualItem }) {
  if (item.imageUrl) {
    return (
      <span className="grid aspect-square w-full place-items-center">
        <img
          src={item.imageUrl}
          alt=""
          loading="lazy"
          draggable={false}
          className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover/tile:-translate-y-1"
        />
      </span>
    )
  }
  return (
    <span className="grid aspect-square w-full place-items-center">
      <span className="relative flex aspect-[4/3] w-[86%] flex-col justify-between overflow-hidden rounded-lg border border-[oklch(1_0_0/12%)] bg-[linear-gradient(150deg,oklch(0.26_0.03_250),oklch(0.14_0.012_250))] p-[7%] text-start shadow-[0_20px_40px_-20px_black] [container-type:inline-size] transition-transform duration-300 group-hover/tile:-translate-y-1">
        <span className="absolute inset-y-0 right-[18%] w-[6%] bg-[oklch(1_0_0/6%)]" />
        <PackageIcon aria-hidden="true" className="size-[16cqw] text-muted-fg" strokeWidth={1.5} />
        <span className="block truncate text-[clamp(0.5rem,5.5cqw,0.8rem)] tracking-wide text-muted-fg uppercase">
          {item.sealedType || "Sealed"}
        </span>
      </span>
    </span>
  )
}

export function ItemVisual({ item }: { item: VisualItem }) {
  if (item.kind === "graded") return <Slab item={item} />
  if (item.kind === "sealed") return <SealedBox item={item} />
  return <Toploader item={item} />
}

export function ItemThumb({ item }: { item: VisualItem }) {
  return (
    <span aria-hidden="true" className="block w-10 shrink-0 [container-type:inline-size]">
      {item.kind === "sealed" ? (
        <span className="grid aspect-square place-items-center rounded-md border border-[oklch(1_0_0/10%)] bg-muted">
          {item.imageUrl ? (
            <img src={item.imageUrl} alt="" className="max-h-full max-w-full object-contain" />
          ) : (
            <PackageIcon className="size-4 text-muted-fg" />
          )}
        </span>
      ) : item.kind === "graded" ? (
        <Slab item={item} />
      ) : (
        <span className="block aspect-[63/88]">
          <CardFace item={item} />
        </span>
      )}
    </span>
  )
}

export function HoloCard({ item }: { item: VisualItem }) {
  const ref = useRef<HTMLDivElement>(null)

  function move(event: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current
    if (!el) return
    const box = el.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    el.dataset.active = ""
    el.style.setProperty("--ry", `${(x - 0.5) * 24}deg`)
    el.style.setProperty("--rx", `${-(y - 0.5) * 24}deg`)
    el.style.setProperty("--px", `${x * 100}%`)
    el.style.setProperty("--py", `${y * 100}%`)
    el.style.setProperty("--glare", "0.6")
    el.style.setProperty("--foil", item.kind === "card" ? "0.45" : "0.2")
  }

  function reset() {
    const el = ref.current
    if (!el) return
    delete el.dataset.active
    for (const name of ["--rx", "--ry", "--px", "--py", "--glare", "--foil"]) {
      el.style.removeProperty(name)
    }
  }

  return (
    <div
      ref={ref}
      onPointerMove={move}
      onPointerLeave={reset}
      onPointerUp={reset}
      onPointerCancel={reset}
      className="holo-card relative w-full touch-none [transform-style:preserve-3d]"
    >
      <div className="relative overflow-hidden rounded-xl shadow-2xl">
        {item.kind === "card" ? (
          <span className="block aspect-[63/88] [container-type:inline-size]">
            <CardFace item={item} />
          </span>
        ) : (
          <ItemVisual item={item} />
        )}
        {item.kind === "card" && (
          <span aria-hidden="true" className="holo-card__foil pointer-events-none absolute inset-0 rounded-[inherit]" />
        )}
        <span aria-hidden="true" className="holo-card__glare pointer-events-none absolute inset-0 rounded-[inherit]" />
      </div>
    </div>
  )
}
