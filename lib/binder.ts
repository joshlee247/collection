import type { BinderConfig, BinderGrid, BinderSticker, BinderStyle, CoverTexture, Item, StickerFinish } from "./types"
import { BINDER_GRIDS, BINDER_STYLES, COVER_TEXTURES, STICKER_FINISHES } from "./types"

export const COVER_COLORS = ["#141414", "#6e1d2c", "#1c3d6e", "#1d4a32", "#c4b49a", "#4c1d95", "#e0ae16"] as const

export const STICKER_PRESETS = [
  { id: "pokeball", label: "Pokéball" },
  { id: "fire", label: "Fire" },
  { id: "water", label: "Water" },
  { id: "grass", label: "Grass" },
  { id: "electric", label: "Electric" },
  { id: "psychic", label: "Psychic" },
  { id: "star", label: "Star" },
  { id: "crown", label: "Crown" },
  { id: "grail", label: "Grail" },
  { id: "first-edition", label: "1st Edition" },
  { id: "tape-jp", label: "JP" },
  { id: "tape-pc", label: "PC" },
  { id: "tape-grail", label: "GRAIL" },
  { id: "tape-nfs", label: "NFS" },
] as const

export function pocketsOf(grid: BinderGrid) {
  const side = Number(grid[0])
  return side * side
}

export function pocketPages(cardCount: number, perPage: number) {
  if (perPage < 1) return 1
  if (cardCount <= 0) return 1
  const used = Math.ceil(cardCount / perPage)
  return cardCount % perPage === 0 ? used + 1 : used
}

const HEX = /^#[0-9a-fA-F]{6}$/

export function defaultBinder(spine = ""): BinderConfig {
  return {
    grid: "3x3",
    style: "regular",
    coverColor: COVER_COLORS[0],
    texture: "leather",
    spine,
    stickers: [],
    slots: [],
  }
}

function stickerOf(raw: Partial<BinderSticker> | null | undefined, index: number): BinderSticker | null {
  if (!raw || typeof raw.stickerId !== "string") return null
  const known = STICKER_PRESETS.some((preset) => preset.id === raw.stickerId) || raw.stickerId === "tape"
  if (!known) return null
  // The 1st edition sticker used to be a strip of tape; it is now the die-cut Edition 1 stamp.
  const firstEdition = raw.stickerId === "tape" && (raw.label ?? "").trim().toUpperCase() === "1ST ED"
  const num = (value: unknown, fallback: number, min: number, max: number) => {
    const n = Number(value)
    if (!Number.isFinite(n)) return fallback
    return Math.min(max, Math.max(min, n))
  }
  const finish = STICKER_FINISHES.includes(raw.finish as StickerFinish) ? (raw.finish as StickerFinish) : undefined
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 40) : `s${index + 1}`,
    stickerId: firstEdition ? "first-edition" : raw.stickerId,
    label: firstEdition ? "1st Edition" : typeof raw.label === "string" ? raw.label.slice(0, 16) : "",
    x: num(raw.x, 0.5, 0, 1),
    y: num(raw.y, 0.5, 0, 1),
    scale: num(raw.scale, 1, 0.4, 2.4),
    rotation: num(raw.rotation, 0, -180, 180),
    ...(finish ? { finish } : {}),
  }
}

export function normalizeBinder(value: unknown, spineFallback = ""): BinderConfig | undefined {
  if (!value || typeof value !== "object") return undefined
  const raw = value as Partial<BinderConfig>
  const grid = BINDER_GRIDS.includes(raw.grid as BinderGrid) ? (raw.grid as BinderGrid) : "3x3"
  const style = BINDER_STYLES.includes(raw.style as BinderStyle) ? (raw.style as BinderStyle) : "regular"
  const texture = COVER_TEXTURES.includes(raw.texture as CoverTexture) ? (raw.texture as CoverTexture) : "leather"
  const coverColor = typeof raw.coverColor === "string" && HEX.test(raw.coverColor) ? raw.coverColor : COVER_COLORS[0]
  const spine = typeof raw.spine === "string" ? raw.spine.slice(0, 24) : spineFallback.slice(0, 24)
  const stickers = (Array.isArray(raw.stickers) ? raw.stickers : [])
    .slice(0, 24)
    .map((sticker, index) => stickerOf(sticker, index))
    .filter((sticker): sticker is BinderSticker => sticker !== null)
  const slots = (Array.isArray(raw.slots) ? raw.slots : []).filter((id): id is string => typeof id === "string" && id.length > 0).slice(0, 2000)
  return { grid, style, coverColor, texture, spine, stickers, slots }
}

export function binderFromRaw(raw: Record<string, unknown>, fallbackSpine = ""): BinderConfig | undefined {
  if (typeof raw.binder === "string" && raw.binder) {
    try {
      return normalizeBinder(JSON.parse(raw.binder), fallbackSpine)
    } catch {
      return defaultBinder(fallbackSpine)
    }
  }
  if (raw.place !== "binder" && raw.grid == null && raw.binder == null) return undefined
  const parse = (value: unknown) => {
    if (typeof value !== "string" || !value) return value
    try {
      return JSON.parse(value)
    } catch {
      return []
    }
  }
  return normalizeBinder(
    {
      grid: raw.grid as BinderGrid,
      style: raw.style as BinderStyle,
      coverColor: typeof raw.coverColor === "string" ? raw.coverColor : undefined,
      texture: raw.texture as CoverTexture,
      spine: typeof raw.spine === "string" ? raw.spine : fallbackSpine,
      stickers: parse(raw.stickers),
      slots: parse(raw.slots),
    },
    fallbackSpine,
  )
}

export function orderedCards<T extends Pick<Item, "id">>(cards: T[], slots: string[]) {
  const byId = new Map(cards.map((card) => [card.id, card]))
  const ordered = slots.map((id) => byId.get(id)).filter((card): card is T => Boolean(card))
  const seen = new Set(ordered.map((card) => card.id))
  for (const card of cards) if (!seen.has(card.id)) ordered.push(card)
  return ordered
}

export function pageCards<T>(cards: T[], perPage: number, page: number) {
  const start = page * perPage
  return cards.slice(start, start + perPage)
}
