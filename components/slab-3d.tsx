"use client"

import dynamic from "next/dynamic"
import { useRef, useSyncExternalStore } from "react"
import { cx } from "./card"
import {
  Barcode,
  CardWindow,
  SLAB_CASE,
  SlabCase,
  slabStyle,
  useIsSlabPhoto,
  type SlabStyle,
  type VisualItem,
} from "./item-visuals"
import { RealSlab, realSlabStyle, slabAspect } from "./real-slab"
import { useSlabMotion, type Motion } from "./slab-motion"

// The modelled slab (three.js), loaded only in the browser and only when it's shown.
const SlabCanvas = dynamic(() => import("./slab-gl"), { ssr: false })

let webglSupport: boolean | undefined
function hasWebGL() {
  if (webglSupport === undefined) {
    try {
      webglSupport = Boolean(document.createElement("canvas").getContext("webgl2"))
    } catch {
      webglSupport = false
    }
  }
  return webglSupport
}
const noSubscribe = () => () => {}

// Whether this browser can draw the modelled slab (false while server rendering).
function useWebGL() {
  return useSyncExternalStore(noSubscribe, hasWebGL, () => false)
}

const label = (item: VisualItem) =>
  `${item.grader || "Graded"} ${item.grade} ${item.name}. Drag or use the arrow keys to turn it; Enter flips it, Home sets it straight.`

// A slab you can pick up and turn over. With WebGL it's modelled in 3D: clear acrylic that
// refracts and reflects a studio's lights, with the label and a holographic card sealed inside.
export function Slab3D({ item }: { item: VisualItem }) {
  const webgl = useWebGL()
  const photo = useIsSlabPhoto(item.imageUrl)
  const kind = slabStyle(item.grader)
  // Only PSA and TAG photos have a known card window to cut the card out of.
  const usable = !photo || kind !== "clear"
  if (webgl && usable) return <ModelledSlab item={item} kind={kind} photo={photo} />
  return <FlatSlab3D item={item} />
}

function ModelledSlab({ item, kind, photo }: { item: VisualItem; kind: SlabStyle; photo: boolean }) {
  const { motion, handlers } = useSlabMotion()
  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div
        data-style={kind}
        role="group"
        tabIndex={0}
        aria-roledescription="3D slab"
        aria-label={label(item)}
        {...handlers}
        className="slab-gl relative -my-[6%] aspect-[3/4] w-[118%] max-w-none cursor-grab touch-none rounded-3xl outline-none select-none focus-visible:ring-2 focus-visible:ring-white/60 active:cursor-grabbing"
      >
        <SlabCanvas item={item} kind={kind} photo={photo} motion={motion as React.RefObject<Motion>} />
      </div>
      <p aria-hidden="true" className="m-0 text-xs text-muted-fg">
        Drag to turn it over
      </p>
    </div>
  )
}

// Without WebGL: the slab drawn in CSS 3D.
function FlatSlab3D({ item }: { item: VisualItem }) {
  const ref = useRef<HTMLDivElement>(null)
  const { handlers } = useSlabMotion((m) => {
    const el = ref.current
    if (!el) return
    // Which side faces you decides the light: the shine sweeps across as it turns.
    const turn = ((((m.y + 180) % 360) + 360) % 360) - 180
    const facing = Math.abs(turn) > 90 ? turn - Math.sign(turn) * 180 : turn
    el.style.setProperty("--rx", `${m.x.toFixed(2)}deg`)
    el.style.setProperty("--ry", `${m.y.toFixed(2)}deg`)
    el.style.setProperty("--shine", `${(50 - facing * 1.4 + m.x * 0.6).toFixed(1)}%`)
    el.style.setProperty("--turn", `${(m.y * 2 + m.x * 3).toFixed(1)}deg`)
    el.style.setProperty("--shade", `${(Math.abs(facing) / 90).toFixed(3)}`)
  })
  const photo = useIsSlabPhoto(item.imageUrl)
  const style = slabStyle(item.grader)
  // PSA and TAG slabs use a real photographed case; a photo of the whole slab keeps its proportions.
  const real = realSlabStyle(item.grader)
  const aspect = real ? slabAspect(real) : 0.6

  const edge =
    style === "tag"
      ? "bg-[linear-gradient(90deg,oklch(0.12_0_0),oklch(0.34_0_0)_45%,oklch(0.2_0_0)_55%,oklch(0.1_0_0))]"
      : real === "psa"
        ? "bg-[linear-gradient(90deg,oklch(0.55_0_0/0.75),oklch(0.92_0_0/0.85)_45%,oklch(0.75_0_0/0.8)_55%,oklch(0.5_0_0/0.75))]"
        : "bg-[linear-gradient(90deg,oklch(0.78_0_0/0.95),oklch(0.98_0_0/0.95)_45%,oklch(0.9_0_0/0.95)_55%,oklch(0.72_0_0/0.95))]"

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div
        ref={ref}
        data-style={style}
        data-real={real ?? undefined}
        role="group"
        tabIndex={0}
        aria-roledescription="3D slab"
        aria-label={label(item)}
        {...handlers}
        className="slab-3d w-full cursor-grab touch-none rounded-[2.5cqw] outline-none select-none [container-type:inline-size] focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-8 focus-visible:ring-offset-black active:cursor-grabbing"
      >
        <div
          className="slab-3d__scene relative w-full"
          style={{ aspectRatio: String(aspect), ["--half-h" as string]: `${(50 / aspect).toFixed(3)}cqw` }}
        >
          <div className="slab-3d__body absolute inset-0">
            {/* Front */}
            <div className="slab-3d__face slab-3d__front">
              {photo ? (
                <img src={item.imageUrl} alt="" draggable={false} className="block h-full w-full object-fill" />
              ) : real ? (
                <RealSlab item={item} style={real} />
              ) : (
                <SlabCase item={item} fixed />
              )}
              <span aria-hidden="true" className="slab-3d__shine" />
            </div>
            {/* Back */}
            <div className="slab-3d__face slab-3d__back">
              {real ? (
                <RealSlab item={item} style={real} side="back" window={<CardBack />} />
              ) : (
                <SlabBack item={item} style={style} />
              )}
              <span aria-hidden="true" className="slab-3d__shine" />
            </div>
            {/* Edges */}
            <div className={cx("slab-3d__edge slab-3d__edge--left", edge)} />
            <div className={cx("slab-3d__edge slab-3d__edge--right", edge)} />
            <div className={cx("slab-3d__edge slab-3d__edge--top", edge)} />
            <div className={cx("slab-3d__edge slab-3d__edge--bottom", edge)} />
          </div>
        </div>
      </div>
      <p aria-hidden="true" className="m-0 text-xs text-muted-fg">
        Drag to turn it over
      </p>
    </div>
  )
}

function SlabBack({ item, style }: { item: VisualItem; style: SlabStyle }) {
  const grader = item.grader && item.grader !== "Other" ? item.grader : "Graded"
  const seed = item.certNumber || `${item.name}${item.set}${item.number}`
  const tag = style === "tag"
  return (
    <span
      className={cx(
        "flex h-full w-full flex-col justify-between gap-[5cqw] overflow-hidden rounded-[2.5cqw] p-[4cqw] pb-[6cqw]",
        SLAB_CASE[tag ? "tag" : "light"]
      )}
    >
      <span
        className={cx(
          "flex items-center justify-between gap-[3cqw] px-[4cqw] py-[3.5cqw]",
          tag
            ? "border-[0.5cqw] border-[oklch(0.75_0_0)] bg-black text-white"
            : style === "psa"
              ? "border-[2cqw] border-[oklch(0.55_0.21_27)] bg-white text-black"
              : "border-[2cqw] border-[oklch(0.86_0_0)] bg-[oklch(0.97_0_0)] text-black"
        )}
      >
        <span className="flex min-w-0 flex-col gap-[1.5cqw]">
          <span
            className={cx(
              "text-[7cqw] leading-none font-black tracking-tight",
              style === "psa" && "text-[oklch(0.42_0.17_260)] italic",
              tag && "tracking-[0.18em] [font-family:Georgia,serif]"
            )}
          >
            {grader}
          </span>
          <Barcode seed={`${seed}back`} className="h-[3.4cqw]" />
          {item.certNumber && (
            <span className="truncate text-[2.4cqw] leading-none tabular-nums opacity-70">
              Cert {item.certNumber}
            </span>
          )}
        </span>
        {/* A holographic seal, like the sticker on the back of a real label. */}
        <span
          aria-hidden="true"
          className="aspect-square w-[15cqw] shrink-0 rounded-full border-[0.4cqw] border-white/70 bg-[conic-gradient(from_var(--turn,0deg),oklch(0.8_0.12_330),oklch(0.85_0.12_90),oklch(0.8_0.12_170),oklch(0.75_0.12_255),oklch(0.8_0.12_330))] shadow-[inset_0_0_2cqw_oklch(1_0_0/60%)]"
        />
      </span>
      <CardWindow style={style}>
        <CardBack />
      </CardWindow>
    </span>
  )
}

function CardBack() {
  return (
    <span className="relative grid h-full w-full place-items-center overflow-hidden rounded-[4.5%] border-[3cqw] border-[oklch(0.42_0.1_255)] bg-[radial-gradient(circle_at_50%_45%,oklch(0.5_0.14_255),oklch(0.3_0.1_260)_55%,oklch(0.2_0.07_262))]">
      <span className="absolute inset-0 bg-[repeating-conic-gradient(from_0deg_at_50%_45%,oklch(1_0_0/5%)_0deg_6deg,transparent_6deg_12deg)]" />
      <span className="relative aspect-square w-[46%] rounded-full border-[1.5cqw] border-[oklch(0.85_0.06_255/0.7)] bg-[radial-gradient(circle_at_35%_30%,oklch(0.75_0.1_250),oklch(0.42_0.13_258)_60%)] shadow-[0_0_8cqw_oklch(0.6_0.15_255/45%)]">
        <span className="absolute inset-[22%] rounded-full border-[1.5cqw] border-[oklch(0.9_0.04_255/0.6)]" />
      </span>
    </span>
  )
}
