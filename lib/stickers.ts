import type { BinderConfig, BinderSticker, StickerFinish } from "./types"

const CIRCLE = "M16 1.5a14.5 14.5 0 1 0 0 29a14.5 14.5 0 1 0 0-29z"

// The die line each sticker is cut along, in the art's 32×32 units. The Edition 1 stamp is cut
// round its lettering, so it draws its own (see sticker.tsx).
export const STICKER_OUTLINES: Record<string, string> = {
  pokeball: CIRCLE,
  fire: CIRCLE,
  water: CIRCLE,
  grass: CIRCLE,
  electric: CIRCLE,
  psychic: CIRCLE,
  star: "M16 2.5l4.1 8.6 9.4 1.2-6.9 6.5 1.8 9.3L16 23.6l-8.4 4.5 1.8-9.3-6.9-6.5 9.4-1.2z",
  crown: "M3.5 24.5l-1.5-15 7.5 6 6.5-11 6.5 11 7.5-6-1.5 15zM3.5 24.5h25v3h-25z",
  grail: "M16 2.5l11.5 11L16 29.5 4.5 13.5z",
}

export const FINISH_LABELS: Record<StickerFinish, string> = {
  gloss: "Gloss",
  matte: "Matte",
  holo: "Holo",
  foil: "Foil",
  puffy: "Puffy",
  clear: "Clear",
}

export const isTape = (stickerId: string) => stickerId.startsWith("tape")

// An offset that is fixed to the cover (the light, a shadow), in a sticker's own units once the
// sticker is turned by rotationDeg and drawn scale times its size.
export function inStickerSpace(rotationDeg: number, scale: number, x: number, y: number): [number, number] {
  const r = (rotationDeg * Math.PI) / 180
  return [(x * Math.cos(r) + y * Math.sin(r)) / scale, (-x * Math.sin(r) + y * Math.cos(r)) / scale]
}

function channels(hex: string): [number, number, number] {
  const value = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#141414"
  return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as [number, number, number]
}

// CIE L* (0-100) of an sRGB colour.
export function lstar(hex: string) {
  const [r, g, b] = channels(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y
}

export function mixHex(a: string, b: string, amountOfA: number) {
  const ca = channels(a)
  const cb = channels(b)
  return `#${ca.map((v, i) => Math.round((v * amountOfA + cb[i] * (1 - amountOfA)) * 255).toString(16).padStart(2, "0")).join("")}`
}

// The colour the cover actually shows: holo is a pale foil tinted by the cover colour.
export function coverTone(binder: Pick<BinderConfig, "coverColor" | "texture">) {
  return binder.texture === "holo" ? mixHex(binder.coverColor, "#cfd3dc", 0.3) : binder.coverColor
}

// Grain shows strongest on dark covers; full strength on a pale one turns it khaki and cracked.
export function grainAlpha(hex: string) {
  return Math.min(1, Math.max(0.45, 1.05 - 0.75 * (lstar(hex) / 100)))
}

export const isLightCover = (hex: string) => lstar(hex) > 60

export type LayerMove = "back" | "backward" | "forward" | "front"

// Stickers paint in array order, so the layer order is the array order.
export function reorder(stickers: BinderSticker[], id: string, move: LayerMove) {
  const from = stickers.findIndex((sticker) => sticker.id === id)
  if (from < 0) return stickers
  const to = move === "back" ? 0 : move === "front" ? stickers.length - 1 : move === "backward" ? Math.max(0, from - 1) : Math.min(stickers.length - 1, from + 1)
  if (to === from) return stickers
  const next = stickers.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

let made = 0
export function stickerKey(stickerId: string) {
  made += 1
  return `s${Date.now().toString(36)}${made.toString(36)}-${stickerId}`.slice(0, 40)
}

// The open panel of the cover, as fractions of the whole cover. Sticker centres dragged anew stay in it.
export function panelBounds(style: BinderConfig["style"]) {
  return style === "toploader"
    ? { left: 0.094 + 0.02, right: 1 - 0.038 - 0.02, top: 0.028 + 0.015, bottom: 1 - 0.028 - 0.015 }
    : { left: 0.11, right: 0.97, top: 0.03, bottom: 0.97 }
}

export function clampToPanel(style: BinderConfig["style"], x: number, y: number) {
  const box = panelBounds(style)
  return { x: Math.min(box.right, Math.max(box.left, x)), y: Math.min(box.bottom, Math.max(box.top, y)) }
}

// A new sticker goes on the clearest bit of the cover, away from the title and the others.
export function newSticker(preset: { id: string; label: string }, existing: BinderSticker[]): BinderSticker {
  const n = existing.length
  const spots = [0.3, 0.5, 0.7].flatMap((x) => [0.38, 0.52, 0.66, 0.8].map((y) => ({ x, y })))
  const room = (spot: { x: number; y: number }) => Math.min(1, ...existing.map((sticker) => Math.hypot(sticker.x - spot.x, (sticker.y - spot.y) * 1.35)))
  const spot = spots.reduce((best, candidate) => (room(candidate) > room(best) + 0.001 ? candidate : best))
  return {
    id: stickerKey(preset.id),
    stickerId: preset.id,
    label: preset.label,
    x: spot.x,
    y: spot.y,
    scale: 1,
    rotation: isTape(preset.id) ? -8 : ((n * 37) % 21) - 10,
    ...(isTape(preset.id) ? {} : { finish: "gloss" as const }),
  }
}

export function duplicateSticker(sticker: BinderSticker, style: BinderConfig["style"]): BinderSticker {
  return { ...sticker, id: stickerKey(sticker.stickerId), ...clampToPanel(style, sticker.x + 0.05, sticker.y + 0.04) }
}
