"use client"

import { useEffect, useState } from "react"
import type { Item } from "@/lib/types"
import { cx } from "./card"

export type VisualItem = Pick<Item, "kind" | "name" | "set" | "number" | "imageUrl" | "grader" | "grade" | "certNumber" | "sealedType">

export function CardFace({ item, className }: { item: VisualItem; className?: string }) {
  if (item.imageUrl) {
    return (
      <img
        src={item.imageUrl}
        alt=""
        loading="lazy"
        draggable={false}
        className={cx("block h-full w-full rounded-[4.5%] object-cover", className)}
      />
    )
  }
  return (
    <div
      className={cx(
        "flex h-full w-full flex-col justify-between overflow-hidden rounded-[4.5%] border border-[oklch(1_0_0/10%)] bg-[radial-gradient(120%_80%_at_30%_0%,oklch(0.3_0.03_250),oklch(0.16_0.012_250)_70%)] p-[8%] text-start",
        className
      )}
    >
      <span className="line-clamp-2 text-[clamp(0.6rem,4.5cqw,0.95rem)] leading-tight font-semibold text-fg">
        {item.name}
      </span>
      <span className="grid flex-1 place-items-center">
        <span className="aspect-square w-1/2 rounded-full border border-[oklch(1_0_0/12%)] bg-[conic-gradient(from_200deg,oklch(0.55_0.12_330/0.5),oklch(0.6_0.12_90/0.5),oklch(0.55_0.1_170/0.5),oklch(0.55_0.12_255/0.5),oklch(0.55_0.12_330/0.5))]" />
      </span>
      <span className="truncate text-[clamp(0.5rem,3.4cqw,0.75rem)] text-muted-fg">
        {[item.set, item.number && `#${item.number}`].filter(Boolean).join(" · ") || "Pokémon TCG"}
      </span>
    </div>
  )
}

const GRADE_NAMES: [number, string][] = [
  [10, "Gem Mint"],
  [9.5, "Gem Mint"],
  [9, "Mint"],
  [8, "NM-MT"],
  [7, "Near Mint"],
  [6, "EX-MT"],
  [5, "Excellent"],
  [4, "VG-EX"],
  [3, "Very Good"],
  [2, "Good"],
  [1.5, "Fair"],
  [1, "Poor"],
]

export function gradeName(grader: string, grade: string) {
  const value = Number(grade)
  if (!grade || !Number.isFinite(value)) return ""
  if (grader === "PSA" && value === 10) return "Gem Mt"
  if (grader === "BGS" && value === 10) return "Pristine"
  return GRADE_NAMES.find(([min]) => value >= min)?.[1] ?? ""
}

// Deterministic, so the server and client draw the same barcode.
export function hashBits(text: string, count: number) {
  let h = 2166136261
  for (const ch of text || "vault") h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return Array.from({ length: count }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13) ^ i, 1274126177)
    return (h >>> 7) & 3
  })
}

export function Barcode({ seed, className }: { seed: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cx("flex items-stretch gap-[0.6cqw]", className)}>
      {hashBits(seed, 30).map((bits, i) => (
        <span key={i} className="bg-current" style={{ width: `${0.35 + bits * 0.3}cqw` }} />
      ))}
    </span>
  )
}

export function DotCode({ seed }: { seed: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid aspect-square w-full grid-cols-7 gap-[0.4cqw] bg-white p-[0.8cqw]"
    >
      {hashBits(seed, 49).map((bits, i) => {
        const row = Math.floor(i / 7)
        const col = i % 7
        const finder = (row < 2 && col < 2) || (row < 2 && col > 4) || (row > 4 && col < 2)
        return <span key={i} className={finder || bits > 1 ? "bg-black" : ""} />
      })}
    </span>
  )
}

// A photo of the whole slab is taller than a bare card (about 3:5 against 63:88), so it shows as is.
export function useIsSlabPhoto(url: string) {
  const [shape, setShape] = useState<{ url: string; photo: boolean } | null>(null)
  useEffect(() => {
    if (!url) return
    let active = true
    const image = new Image()
    image.onload = () => {
      if (active && image.naturalHeight) setShape({ url, photo: image.naturalWidth / image.naturalHeight < 0.66 })
    }
    image.src = url
    return () => {
      active = false
    }
  }, [url])
  if (!url) return false
  return shape?.url === url ? shape.photo : /slab/i.test(url)
}

export type SlabStyle = "psa" | "tag" | "clear"
export const slabStyle = (grader: string): SlabStyle => (grader === "PSA" ? "psa" : grader === "TAG" ? "tag" : "clear")

