export const ITEM_KINDS = ["card", "graded", "sealed"] as const
export type ItemKind = (typeof ITEM_KINDS)[number]

export const KIND_LABELS: Record<ItemKind, string> = {
  card: "Raw card",
  graded: "Graded",
  sealed: "Sealed",
}

export const CONDITIONS = [
  "Mint",
  "Near Mint",
  "Lightly Played",
  "Moderately Played",
  "Heavily Played",
  "Damaged",
] as const

export const GRADERS = ["PSA", "BGS", "CGC", "SGC", "TAG", "Other"] as const

export const SEALED_TYPES = [
  "Booster Box",
  "Elite Trainer Box",
  "Booster Bundle",
  "Booster Pack",
  "Collection Box",
  "Tin",
  "Blister",
  "Ultra Premium Collection",
  "Case",
  "Other",
] as const

export const BINDER_GRIDS = ["2x2", "3x3", "4x4"] as const
export type BinderGrid = (typeof BINDER_GRIDS)[number]

export const BINDER_STYLES = ["regular", "toploader"] as const
export type BinderStyle = (typeof BINDER_STYLES)[number]

export const COVER_TEXTURES = ["leather", "vinyl", "nylon", "carbon", "linen", "holo"] as const
export type CoverTexture = (typeof COVER_TEXTURES)[number]

export const STICKER_FINISHES = ["gloss", "matte", "holo", "foil", "puffy", "clear"] as const
export type StickerFinish = (typeof STICKER_FINISHES)[number]

export type BinderSticker = {
  id: string
  stickerId: string
  label: string
  x: number
  y: number
  scale: number
  rotation: number
  // Missing on stickers saved before finishes existed; they render as gloss.
  finish?: StickerFinish
}

export type BinderConfig = {
  grid: BinderGrid
  style: BinderStyle
  coverColor: string
  texture: CoverTexture
  spine: string
  stickers: BinderSticker[]
  slots: string[]
}

export type Portfolio = {
  id: string
  name: string
  description: string
  parentId: string | null
  createdAt: string
  binder?: BinderConfig
}

export type Item = {
  id: string
  portfolioId: string
  kind: ItemKind
  name: string
  set: string
  number: string
  language: string
  quantity: number
  condition: string
  grader: string
  grade: string
  certNumber: string
  sealedType: string
  purchasePrice: number | null
  marketValue: number | null
  imageUrl: string
  notes: string
  cardId: string
  priceVariant: string
  livePrice: boolean
  market: MarketQuote | null
  priceHistory: PricePoint[]
  // What was paid, one entry per purchase. `quantity` is their total and `purchasePrice` the
  // average paid for the priced ones.
  purchases: Purchase[]
  createdAt: string
  updatedAt: string
}

// One purchase of an item: when (YYYY-MM-DD, or "" when it isn't known), how many and the price
// paid for each (null when it isn't known).
export type Purchase = {
  id: string
  date: string
  quantity: number
  price: number | null
  note: string
}

export type MarketQuote = {
  source: "tcgplayer"
  variant: string
  variants: string[]
  market: number | null
  low: number | null
  mid: number | null
  high: number | null
  updatedAt: string
  fetchedAt: string
  url: string
}

export type PricePoint = { date: string; market: number }

// `bought` is the date of the first purchase (today when it's left out).
export type ItemInput = Omit<Item, "id" | "createdAt" | "updatedAt" | "market" | "priceHistory" | "purchases"> & {
  bought?: string
}

// What you pay: your sales tax rate (a percent, like 8.25) and MSRP by product type.
export type PurchaseSettings = { taxRate: number; msrp: Record<string, number> }

// One successful email import. Duplicate protection keys off `id` (retailer + on-device order hash).
export type EmailImport = {
  id: string
  retailer: string
  orderHash: string
  orderedOn: string
  createdAt: string
  itemIds: string[]
  shipping: number | null
  tax: number | null
  subject: string
  productCount: number
  cost: number
  names: string[]
}

export type Collection = {
  portfolios: Portfolio[]
  items: Item[]
  pricesRefreshedAt: string | null
  settings: PurchaseSettings
  emailImports: EmailImport[]
}

export type Totals = {
  count: number
  cost: number
  value: number
  byKind: Record<ItemKind, number>
}

export type PortfolioSummary = Portfolio & {
  totals: Totals
  childCount: number
}

export type TreeNode = {
  id: string
  name: string
  count: number
  children: TreeNode[]
}
