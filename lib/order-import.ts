export const ORDER_BODY_LIMIT = 16_000
export const ORDER_ITEM_LIMIT = 12
export const ORDER_NAME_LIMIT = 180

export const RETAILERS = ["pokemon-center", "target", "amazon", "tcgplayer"] as const
export type Retailer = (typeof RETAILERS)[number]

export const RETAILER_LABELS: Record<Retailer, string> = {
  "pokemon-center": "Pokémon Center",
  target: "Target",
  amazon: "Amazon",
  tcgplayer: "TCGplayer",
}

const RETAILER_ALIASES: Record<string, Retailer> = {
  "pokemon-center": "pokemon-center",
  "pokemon center": "pokemon-center",
  "pokémon center": "pokemon-center",
  target: "target",
  amazon: "amazon",
  tcgplayer: "tcgplayer",
}

export type OrderItem = {
  name: string
  quantity: number
  costEach: number
}

export type OrderPayload = {
  retailer: Retailer
  purchasedOn: string
  orderHash: string
  items: OrderItem[]
  confirm: boolean
}

export type OrderFailure = { ok: false; status: number; message: string }
export type OrderSuccess = { ok: true; order: OrderPayload }

const TOP_KEYS = new Set(["retailer", "purchasedOn", "orderHash", "items", "confirm"])
const ITEM_KEYS = new Set(["name", "quantity", "costEach"])
const SLAB = /\b(psa|cgc|bgs|tag|sgc)\b|\bgraded\b|\bslab\b/i
const SINGLE =
  /\b(near mint|lightly played|moderately played|heavily played|damaged|holofoil|reverse holo|illustration rare|special illustration|\d{1,3}\/\d{1,3})\b/i
const SEALED =
  /\b(etb|elite trainer box|booster bundle|booster box|booster pack|ultra[- ]premium(?: collection)?|sleeved booster|collection box|tins?|blister|build\s*&\s*battle|premium collection)\b/i
const NOT_SEALED = /\b(plush|figure|poster|apparel|t-shirt|hoodie|socks|mug|keychain)\b/i

const round = (n: number) => Math.round(n * 100) / 100

function fail(message: string, status = 422): OrderFailure {
  return { ok: false, status, message }
}

function retailerOf(value: unknown): Retailer | null {
  if (typeof value !== "string") return null
  return RETAILER_ALIASES[value.trim().toLowerCase()] ?? null
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function classifyOrderName(name: string): "sealed" | "single" | "slab" | "other" {
  if (SLAB.test(name)) return "slab"
  if (SINGLE.test(name) && !SEALED.test(name)) return "single"
  if (NOT_SEALED.test(name) && !SEALED.test(name)) return "other"
  if (SEALED.test(name)) return "sealed"
  return "other"
}

export function matchTitle(name: string) {
  return name
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^pok[eé]mon\s*tcg\s*[:\-]?\s*/i, "")
    .replace(/^pok[eé]mon\s+trading card game\s*[:\-]?\s*/i, "")
    .trim()
}

export function parseOrderPayload(raw: unknown): OrderSuccess | OrderFailure {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fail("Send the extracted order fields only.")
  }
  const body = raw as Record<string, unknown>
  const unknown = Object.keys(body).filter((key) => !TOP_KEYS.has(key))
  if (unknown.length) return fail("That request included fields the vault does not accept.")
  if ("text" in body || "subject" in body || "sender" in body || "order" in body || "orderId" in body) {
    return fail("That request included fields the vault does not accept.")
  }

  const retailer = retailerOf(body.retailer)
  if (!retailer) return fail("Retailer must be Pokémon Center, Target, Amazon, or TCGplayer.")

  if (typeof body.purchasedOn !== "string" || !isCalendarDate(body.purchasedOn)) {
    return fail("Purchase date must be YYYY-MM-DD.")
  }

  if (typeof body.orderHash !== "string" || !/^[a-f0-9]{64}$/i.test(body.orderHash)) {
    return fail("Duplicate protection needs a SHA-256 hash from the phone.")
  }

  if (!Array.isArray(body.items) || body.items.length === 0) return fail("Add at least one sealed product.")
  if (body.items.length > ORDER_ITEM_LIMIT) return fail("That order has too many products.", 413)

  const items: OrderItem[] = []
  for (const entry of body.items) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return fail("Each product needs a name, quantity, and cost per unit.")
    const item = entry as Record<string, unknown>
    if (Object.keys(item).some((key) => !ITEM_KEYS.has(key))) return fail("That request included fields the vault does not accept.")
    if (typeof item.name !== "string") return fail("Each product needs a name, quantity, and cost per unit.")
    const name = item.name.replace(/\s+/g, " ").trim()
    if (name.length < 3 || name.length > ORDER_NAME_LIMIT) return fail("A product name is missing or too long.")
    const quantity = typeof item.quantity === "number" ? item.quantity : Number(item.quantity)
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return fail("Quantity must be a whole number from 1 to 99.")
    const costEach = typeof item.costEach === "number" ? item.costEach : Number(item.costEach)
    if (!Number.isFinite(costEach) || costEach < 0 || costEach > 100_000) return fail("Cost per unit must be a dollar amount.")
    items.push({ name, quantity, costEach: round(costEach) })
  }

  const confirm = body.confirm === true || body.confirm === "true"
  if (body.confirm !== undefined && body.confirm !== true && body.confirm !== false && body.confirm !== "true" && body.confirm !== "false") {
    return fail("Confirm must be true or false.")
  }

  return {
    ok: true,
    order: {
      retailer,
      purchasedOn: body.purchasedOn,
      orderHash: body.orderHash.toLowerCase(),
      items,
      confirm,
    },
  }
}
