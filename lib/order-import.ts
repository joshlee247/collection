export const ORDER_BODY_LIMIT = 16_000
export const ORDER_ITEM_LIMIT = 12
export const ORDER_NAME_LIMIT = 180
export const RETAILER_LIMIT = 40
export const ORDER_TEXT_LIMIT = 4_000

const KNOWN_RETAILERS: Record<string, string> = {
  "pokemon center": "Pokémon Center",
  "pokémon center": "Pokémon Center",
  "pokemon-center": "Pokémon Center",
  target: "Target",
  amazon: "Amazon",
  tcgplayer: "TCGplayer",
  walmart: "Walmart",
  "best buy": "Best Buy",
  bestbuy: "Best Buy",
  gamestop: "GameStop",
  "game stop": "GameStop",
  ebay: "eBay",
}

export type OrderItem = {
  name: string
  quantity: number
  costEach: number
}

export type OrderPayload = {
  retailer: string
  purchasedOn: string
  orderHash: string
  items: OrderItem[]
  confirm: boolean
}

export type OrderFailure = { ok: false; status: number; message: string }
export type OrderSuccess = { ok: true; order: OrderPayload }

const TOP_KEYS = new Set(["text", "orderHash", "confirm"])
const SLAB = /\b(psa|cgc|bgs|tag|sgc)\b|\bgraded\b|\bslab\b/i
const SINGLE =
  /\b(near mint|lightly played|moderately played|heavily played|damaged|holofoil|reverse holo|illustration rare|special illustration|\d{1,3}\/\d{1,3})\b/i
const SEALED =
  /\b(etb|elite trainer box|booster bundle|booster box|booster pack|ultra[- ]premium(?: collection)?|super[- ]premium(?: collection)?|sleeved booster|collection box|poster collection|tech sticker collection|binder collection|ex box|tins?|blister|build\s*&\s*battle|premium collection)\b/i
const NOT_SEALED = /\b(plush|figure|poster|apparel|t-shirt|hoodie|socks|mug|keychain)\b/i

const round = (n: number) => Math.round(n * 100) / 100

function fail(message: string, status = 422): OrderFailure {
  return { ok: false, status, message }
}

export function retailerKey(name: string) {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

function retailerOf(value: string): string | null {
  const trimmed = value.replace(/\s+/g, " ").trim()
  if (trimmed.length < 2 || trimmed.length > RETAILER_LIMIT) return null
  const known = KNOWN_RETAILERS[trimmed.toLowerCase()]
  if (known) return known
  if (!/^[\p{L}\p{N}][\p{L}\p{N} &.'’-]*$/u.test(trimmed)) return null
  return trimmed
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function parseLooseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value !== "string") return null
  const trimmed = value.trim().replace(/^\$/, "").trim()
  if (!trimmed || !/^\d+(?:\.\d+)?$/.test(trimmed)) return null
  const amount = Number(trimmed)
  return Number.isFinite(amount) ? amount : null
}

export function classifyOrderName(name: string): "sealed" | "single" | "slab" | "other" {
  if (SLAB.test(name)) return "slab"
  if (SEALED.test(name)) return "sealed"
  if (SINGLE.test(name)) return "single"
  if (NOT_SEALED.test(name)) return "other"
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

function field(line: string, label: string) {
  const prefix = `${label.toLowerCase()}:`
  if (!line.toLowerCase().startsWith(prefix)) return null
  return line.slice(prefix.length).trim()
}

export function parseOrderText(text: string, today: string): { retailer: string; purchasedOn: string; items: OrderItem[] } | OrderFailure {
  if (text.length > ORDER_TEXT_LIMIT) return fail("That extracted order is too long.", 413)
  const lines = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length < 3) return fail("The model output is missing the order lines.")

  let retailer = ""
  let purchasedOn = ""
  let taxRate: number | null = null
  const items: OrderItem[] = []

  for (const line of lines) {
    const retailerValue = field(line, "retailer")
    const dateValue = field(line, "date")
    const taxValue = field(line, "taxRate") ?? field(line, "taxrate")
    if (retailerValue !== null) {
      if (retailer) return fail("The model output repeated the retailer.")
      const parsed = retailerOf(retailerValue)
      if (!parsed) return fail("Retailer must be a store name of 40 characters or fewer.")
      retailer = parsed
      continue
    }
    if (dateValue !== null) {
      if (purchasedOn) return fail("The model output repeated the date.")
      if (!dateValue || /^none$/i.test(dateValue)) purchasedOn = today
      else if (isCalendarDate(dateValue)) purchasedOn = dateValue
      else return fail("Purchase date must be YYYY-MM-DD.")
      continue
    }
    if (taxValue !== null) {
      if (taxRate !== null) return fail("The model output repeated the tax rate.")
      const rate = parseLooseNumber(taxValue.replace(/%$/, "").trim())
      if (rate === null || rate < 0 || rate > 25) return fail("Tax rate must be a percent from 0 to 25.")
      taxRate = rate
      continue
    }
    if (line.toLowerCase().startsWith("item:")) {
      const parts = line.slice(5).split("|").map((part) => part.trim())
      if (parts.length !== 4) return fail("Each item line needs a name, quantity, unit price, and sealed or other.")
      const [name, quantityText, priceText, kind] = parts
      if (!/^(sealed|other)$/i.test(kind)) return fail("Each item line must end with sealed or other.")
      const cleanName = name.replace(/\s+/g, " ").trim()
      if (cleanName.length < 3 || cleanName.length > ORDER_NAME_LIMIT) return fail("A product name is missing or too long.")
      const quantity = parseLooseNumber(quantityText)
      if (quantity === null || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        return fail("Quantity must be a whole number from 1 to 99.")
      }
      const unitPrice = parseLooseNumber(priceText)
      if (unitPrice === null || unitPrice < 0 || unitPrice > 100_000) return fail("Unit price must be a dollar amount.")
      items.push({ name: cleanName, quantity, costEach: unitPrice })
      continue
    }
    return fail("The model output included a line the vault does not accept.")
  }

  if (!retailer) return fail("The model output is missing the retailer.")
  if (!purchasedOn) purchasedOn = today
  if (taxRate === null) return fail("The model output is missing the tax rate.")
  if (items.length === 0) return fail("Add at least one sealed product.")
  if (items.length > ORDER_ITEM_LIMIT) return fail("That order has too many products.", 413)

  return {
    retailer,
    purchasedOn,
    items: items.map((item) => ({ ...item, costEach: round(item.costEach * (1 + taxRate / 100)) })),
  }
}

export function parseOrderPayload(raw: unknown, today = new Date().toISOString().slice(0, 10)): OrderSuccess | OrderFailure {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return fail("Send the extracted order text and hash only.")
  }
  const body = raw as Record<string, unknown>
  if (Object.keys(body).some((key) => !TOP_KEYS.has(key))) {
    return fail("That request included fields the vault does not accept.")
  }
  if (typeof body.text !== "string" || !body.text.trim()) return fail("Send the extracted order text.")
  if (typeof body.orderHash !== "string" || !/^[a-f0-9]{64}$/i.test(body.orderHash)) {
    return fail("Duplicate protection needs a SHA-256 hash from the phone.")
  }

  const parsed = parseOrderText(body.text, today)
  if ("ok" in parsed) return parsed

  const confirm = body.confirm === true || body.confirm === "true"
  if (body.confirm !== undefined && body.confirm !== true && body.confirm !== false && body.confirm !== "true" && body.confirm !== "false") {
    return fail("Confirm must be true or false.")
  }

  return {
    ok: true,
    order: {
      retailer: parsed.retailer,
      purchasedOn: parsed.purchasedOn,
      orderHash: body.orderHash.toLowerCase(),
      items: parsed.items,
      confirm,
    },
  }
}
