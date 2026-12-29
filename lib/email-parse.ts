export const EMAIL_TEXT_LIMIT = 200_000

export const RETAILERS = ["pokemon-center", "target", "amazon", "tcgplayer"] as const
export type Retailer = (typeof RETAILERS)[number]

export const RETAILER_LABELS: Record<Retailer, string> = {
  "pokemon-center": "Pokémon Center",
  target: "Target",
  amazon: "Amazon",
  tcgplayer: "TCGplayer",
}

export type EmailPayload = {
  subject: string
  sender: string
  receivedAt: string
  text: string
}

export type ParsedLine = {
  name: string
  quantity: number
  unitPrice: number | null
  lineTotal: number | null
  merchandise: number
}

export type AllocatedLine = ParsedLine & {
  paidEach: number | null
  pokemon: boolean
  skip: "single" | "slab" | "not-pokemon" | null
}

export type ParsedOrder = {
  retailer: Retailer
  orderId: string
  orderKey: string
  orderIdFallback: boolean
  orderedOn: string
  tax: number | null
  shipping: number | null
  discount: number | null
  orderTotal: number | null
  lines: AllocatedLine[]
}

export type ParseFailure = {
  ok: false
  status: "skipped" | "failed"
  http: 200 | 422
  message: string
}

export type ParseSuccess = { ok: true; order: ParsedOrder }

const round = (n: number) => Math.round(n * 100) / 100

const MONTHS: Record<string, string> = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  sept: "09",
  oct: "10",
  nov: "11",
  dec: "12",
}

export function plainText(raw: string) {
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|h[1-6]|li|table|section)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#36;/g, "$")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function money(text: string | undefined) {
  if (!text) return null
  const n = Number(text.replace(/[$,\s]/g, ""))
  return Number.isFinite(n) && n >= 0 ? round(n) : null
}

function firstMoney(text: string, label: RegExp) {
  const match = label.exec(text)
  return match ? money(match[1]) : null
}

function isoDate(text: string) {
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(text)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const us = /\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/.exec(text)
  if (us) {
    const year = us[3].length === 2 ? `20${us[3]}` : us[3]
    return `${year}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`
  }
  const named = /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(
    text
  )
  if (named) {
    const month = MONTHS[named[1].toLowerCase()]
    if (month) return `${named[3]}-${month}-${named[2].padStart(2, "0")}`
  }
  return ""
}

export function detectRetailer(sender: string, subject: string, text: string): Retailer | null {
  const hay = `${sender}\n${subject}\n${text}`.toLowerCase()
  if (/pokemoncenter\.com|pokémon center|pokemon center/.test(hay)) return "pokemon-center"
  if (/target\.com|\btarget\b/.test(hay) && /order|thanks for shopping|here's your order/.test(hay)) return "target"
  if (/amazon\.com|\bamazon\b/.test(hay)) return "amazon"
  if (/tcgplayer\.com|\btcgplayer\b/.test(hay)) return "tcgplayer"
  return null
}

function unsupportedRetailer(sender: string, subject: string, text: string) {
  const hay = `${sender}\n${subject}\n${text}`.toLowerCase()
  return /walmart\.com|bestbuy\.com|gamestop\.com|ebay\.com/.test(hay)
}

function looksLikeShipping(subject: string, text: string) {
  const hay = `${subject}\n${text}`.toLowerCase()
  return (
    /has shipped|out for delivery|shipping confirmation|on its way|your package|delivery update|has been delivered/.test(hay) &&
    !/thank you for your order|order confirmation|here's your order|thanks for your order|your amazon\.com order/.test(hay)
  )
}

function looksLikeMarketing(subject: string, text: string) {
  const hay = `${subject}\n${text}`.toLowerCase()
  const promo = /% off|shop now|new arrivals|limited time|don't miss|view in browser|unsubscribe/.test(hay)
  const order = /order number|order #|order id|thank you for your order|order confirmation/.test(hay)
  return promo && !order
}

function looksLikeOrder(subject: string, text: string) {
  const hay = `${subject}\n${text}`.toLowerCase()
  const orderish = /thank you for your order|order confirmation|here's your order|thanks for (your order|shopping)|your amazon\.com order|order number|order #|order id/.test(
    hay
  )
  return orderish && /\$\d/.test(text)
}

function extractOrderId(text: string) {
  const patterns = [
    /order\s*(?:number|no\.?|id|#)\s*[:#]?\s*([A-Z0-9-]{5,})/i,
    /order\s*#\s*([A-Z0-9-]{5,})/i,
    /\b(\d{3}-\d{7}-\d{7})\b/,
  ]
  for (const pattern of patterns) {
    const match = pattern.exec(text)
    if (match) return match[1].replace(/[.#]$/, "")
  }
  return ""
}

function extractOrderedOn(text: string, receivedAt: string) {
  const labeled =
    /(?:order date|ordered on|purchase date|date ordered)\s*[:\-]?\s*([^\n]+)/i.exec(text)?.[1] ?? ""
  return isoDate(labeled) || isoDate(text) || isoDate(receivedAt) || ""
}

const SUMMARY = /^(subtotal|tax|sales tax|estimated tax|shipping|shipping & handling|delivery|discount|promo|promotion|savings|total|order total|grand total|amount paid|payment|visa|mastercard|amex|qty|quantity|item|items|sold by|seller|price|line total)\b/i
const ORDER_SUMMARY = /^(subtotal|tax|sales tax|estimated tax|shipping|shipping & handling|delivery|discount|promo|promotion|savings|total|order total|grand total|amount paid)\b/i

function looksLikeProductName(line: string) {
  const trimmed = line.trim()
  if (trimmed.length < 6 || trimmed.length > 180) return false
  if (SUMMARY.test(trimmed)) return false
  if (/^\$?\d/.test(trimmed) && !/[a-z]/i.test(trimmed)) return false
  if (!/[a-z]/i.test(trimmed)) return false
  if (/^(hi|hello|dear|thank|thanks|order|shipping address|billing|payment method)\b/i.test(trimmed)) return false
  return true
}

function lineWindow(lines: string[], index: number) {
  const window: string[] = []
  for (let i = index; i < Math.min(lines.length, index + 5); i++) {
    if (i > index && (ORDER_SUMMARY.test(lines[i]) || (looksLikeProductName(lines[i]) && !SUMMARY.test(lines[i])))) break
    window.push(lines[i])
  }
  return window
}

function quantityNear(lines: string[], index: number) {
  const window = lineWindow(lines, index).join("\n")
  const qty = /(?:qty|quantity)\s*[:.]?\s*(\d{1,4})/i.exec(window) ?? /\b(\d{1,3})\s*[x×]\s+/i.exec(lines[index])
  if (qty) return Math.max(1, Number(qty[1]))
  const prefix = /^(\d{1,3})\s*[x×]\s+/i.exec(lines[index].trim())
  return prefix ? Math.max(1, Number(prefix[1])) : 1
}

function pricesNear(lines: string[], index: number) {
  const window = lineWindow(lines, index).join(" ")
  const amounts = [...window.matchAll(/\$\s*([0-9,]+\.\d{2})/g)]
    .map((match) => money(match[1]))
    .filter((n): n is number => n !== null && n > 0)
  if (amounts.length === 0) return { unitPrice: null, lineTotal: null }
  if (amounts.length === 1) {
    if (/line total/i.test(window)) return { unitPrice: null, lineTotal: amounts[0] }
    return { unitPrice: amounts[0], lineTotal: null }
  }
  return { unitPrice: amounts[0], lineTotal: amounts[1] }
}

function cleanName(line: string) {
  return line
    .replace(/^\d{1,3}\s*[x×]\s+/i, "")
    .replace(/\s+qty\s*[:.]?\s*\d+.*$/i, "")
    .replace(/\s+\$\s*[0-9,]+\.\d{2}.*$/, "")
    .replace(/\s+/g, " ")
    .trim()
}

export function extractLines(text: string): ParsedLine[] {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean)
  const found: ParsedLine[] = []
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]
    if (!looksLikeProductName(raw)) continue
    const { unitPrice, lineTotal } = pricesNear(lines, i)
    const quantity = quantityNear(lines, i)
    const name = cleanName(raw)
    if (!name || SUMMARY.test(name)) continue
    if (unitPrice === null && lineTotal === null && !/(qty|quantity)/i.test(lines.slice(i, i + 4).join(" "))) continue
    const merchandise = lineTotal ?? (unitPrice !== null ? round(unitPrice * quantity) : 0)
    const unit = unitPrice ?? (lineTotal !== null && quantity > 0 ? round(lineTotal / quantity) : null)
    if (found.some((line) => line.name === name && line.quantity === quantity && line.merchandise === merchandise)) continue
    found.push({ name, quantity, unitPrice: unit, lineTotal, merchandise })
  }
  return found
}

const SLAB = /\b(psa|cgc|bgs|tag|sgc)\b|\bgraded\b|\bslab\b/i
const SINGLE =
  /\b(near mint|lightly played|holofoil|reverse holo|illustration rare|special illustration|\d{1,3}\/\d{1,3})\b/i
const SEALED =
  /pok[eé]mon|\betb\b|elite trainer box|booster bundle|booster box|booster pack|ultra[- ]premium|sleeved booster|collection box|\btins?\b|blister|build\s*&\s*battle/i

export function classifyLine(name: string): AllocatedLine["skip"] | "sealed" {
  if (SLAB.test(name)) return "slab"
  if (SINGLE.test(name) && !SEALED.test(name)) return "single"
  if (SEALED.test(name)) return "sealed"
  return "not-pokemon"
}

export function cleanProductName(name: string) {
  return name
    .replace(/^pok[eé]mon\s*tcg\s*[:\-]?\s*/i, "")
    .replace(/^pok[eé]mon\s+/i, "")
    .replace(/\b(new|factory sealed|brand new)\b/gi, " ")
    .replace(/\bscarlet\s*&\s*violet\s*[:\-]?\s*/gi, " ")
    .replace(/\bsword\s*&\s*shield\s*[:\-]?\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function detectCurrency(text: string): "USD" | "other" {
  if (/[€£¥]|(\b(?:CAD|AUD|EUR|GBP|JPY)\b)/.test(text) && !/\$\d/.test(text)) return "other"
  if (/\b(?:CAD|AUD|EUR|GBP)\s*\$/.test(text)) return "other"
  return "USD"
}

function hashKey(parts: string[]) {
  let hash = 2166136261
  const text = parts.join("|")
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, "0")
}

function taxInclusive(lines: ParsedLine[], tax: number | null, shipping: number | null, total: number | null) {
  if (total === null) return false
  const merchandise = round(lines.reduce((sum, line) => sum + line.merchandise, 0))
  const withExtras = round(merchandise + (tax ?? 0) + (shipping ?? 0))
  if (tax && Math.abs(withExtras - total) <= 0.05) return false
  if (Math.abs(merchandise - total) <= 0.05) return true
  if (shipping !== null && Math.abs(merchandise + shipping - total) <= 0.05) return true
  return false
}

export function allocateLines(
  lines: ParsedLine[],
  tax: number | null,
  shipping: number | null,
  discount: number | null,
  orderTotal: number | null
): AllocatedLine[] {
  const merchandise = round(lines.reduce((sum, line) => sum + line.merchandise, 0))
  const inclusive = taxInclusive(lines, tax, shipping, orderTotal)
  const discountAmount = discount && discount > 0 ? discount : 0
  const taxAmount = !inclusive && tax && tax > 0 ? tax : 0
  return lines.map((line) => {
    const share = merchandise > 0 ? line.merchandise / merchandise : 0
    const net = round(line.merchandise - discountAmount * share)
    const allocated = round(net + taxAmount * share)
    const paidEach = line.quantity > 0 && (line.unitPrice !== null || line.lineTotal !== null) ? round(allocated / line.quantity) : null
    const kind = classifyLine(line.name)
    return {
      ...line,
      paidEach,
      pokemon: kind === "sealed",
      skip: kind === "sealed" ? null : kind,
    }
  })
}

function fallbackOrderId(retailer: Retailer, orderedOn: string, lines: ParsedLine[], total: number | null) {
  return hashKey([retailer, orderedOn, ...lines.map((line) => `${line.name}:${line.quantity}:${line.merchandise}`), String(total ?? "")])
}

export function parseEmailOrder(payload: EmailPayload): ParseSuccess | ParseFailure {
  const subject = payload.subject.trim()
  const sender = payload.sender.trim()
  const text = plainText(payload.text)
  if (text.length < 40) {
    return { ok: false, status: "failed", http: 422, message: "No order text to read." }
  }
  if (looksLikeShipping(subject, text)) {
    return { ok: false, status: "skipped", http: 200, message: "This doesn't look like an order confirmation. Shipping and marketing emails are skipped." }
  }
  if (looksLikeMarketing(subject, text)) {
    return { ok: false, status: "skipped", http: 200, message: "This doesn't look like an order confirmation. Shipping and marketing emails are skipped." }
  }
  if (unsupportedRetailer(sender, subject, text) && !detectRetailer(sender, subject, text)) {
    return { ok: false, status: "failed", http: 422, message: "This retailer isn't supported yet. First ship reads Pokémon Center, Target, Amazon, and TCGplayer." }
  }
  const retailer = detectRetailer(sender, subject, text)
  if (!retailer || !looksLikeOrder(subject, text)) {
    return { ok: false, status: "failed", http: 422, message: "This doesn't look like an order confirmation. Shipping and marketing emails are skipped." }
  }
  if (detectCurrency(text) !== "USD") {
    return { ok: false, status: "failed", http: 422, message: "Email import accepts USD orders only." }
  }

  const lines = extractLines(text)
  if (lines.length === 0) {
    return { ok: false, status: "failed", http: 422, message: "Couldn't read product and price from this email. Copy the email text and try Add order from clipboard." }
  }

  const tax = firstMoney(text, /(?:sales tax|estimated tax|tax)\s*[:\-]?\s*\$?\s*([0-9,]+\.\d{2})/i)
  const shipping = firstMoney(text, /(?:shipping(?:\s*&\s*handling)?|delivery)\s*[:\-]?\s*\$?\s*([0-9,]+\.\d{2})/i)
  const discount = firstMoney(text, /(?:discount|promo(?:tion)?|savings)\s*[:\-]?\s*-?\$?\s*([0-9,]+\.\d{2})/i)
  const orderTotal = firstMoney(text, /(?:^|\n)\s*(?:order total|grand total|amount paid|total)\s*[:\-]?\s*\$?\s*([0-9,]+\.\d{2})/i)
  const orderedOn = extractOrderedOn(text, payload.receivedAt)
  const allocated = allocateLines(lines, tax, shipping, discount, orderTotal)
  const pokemon = allocated.filter((line) => line.pokemon)
  if (pokemon.length === 0) {
    const slabs = allocated.filter((line) => line.skip === "slab")
    if (slabs.length) {
      return { ok: false, status: "skipped", http: 200, message: "Graded slabs are skipped. Add the slab by hand." }
    }
    return { ok: false, status: "failed", http: 422, message: "No Pokémon products found in this email." }
  }

  const givenId = extractOrderId(`${subject}\n${text}`)
  const orderId = givenId || fallbackOrderId(retailer, orderedOn, lines, orderTotal)
  return {
    ok: true,
    order: {
      retailer,
      orderId,
      orderKey: `${retailer}:${orderId}`,
      orderIdFallback: !givenId,
      orderedOn,
      tax,
      shipping,
      discount,
      orderTotal,
      lines: allocated,
    },
  }
}

export function quantityMismatch(line: ParsedLine) {
  if (line.unitPrice === null || line.lineTotal === null) return false
  return Math.abs(round(line.unitPrice * line.quantity) - line.lineTotal) > 0.05
}
