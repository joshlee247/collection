// @vitest-environment node
import { describe, expect, test } from "vitest"
import { classifyOrderName, parseOrderPayload } from "./order-import"

const hash = "a".repeat(64)
const text = [
  "retailer: Target",
  "date: 2026-12-28",
  "taxRate: 8.25",
  "item: 151 Elite Trainer Box | 1 | $49.99 | sealed",
].join("\n")
const valid = { text, orderHash: hash }

describe("parseOrderPayload", () => {
  test("accepts the extracted lines and applies the tax rate", () => {
    const parsed = parseOrderPayload(valid, "2026-12-29")
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.order.retailer).toBe("Target")
    expect(parsed.order.items[0].costEach).toBe(54.11)
  })

  test("accepts Walmart and a short generic store name", () => {
    const walmart = parseOrderPayload({ ...valid, text: text.replace("Target", "Walmart") }, "2026-12-29")
    const local = parseOrderPayload({ ...valid, text: text.replace("Target", "Card Shop") }, "2026-12-29")
    expect(walmart.ok && walmart.order.retailer).toBe("Walmart")
    expect(local.ok && local.order.retailer).toBe("Card Shop")
  })

  test("rejects raw email fields, an order number, and unknown lines", () => {
    expect(parseOrderPayload({ ...valid, subject: "Order" }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, text: `order: 1020\n${text}` }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, text: `${text}\nsubtotal: 49.99` }).ok).toBe(false)
  })

  test("rejects empty quantity or price and accepts a leading dollar sign", () => {
    expect(parseOrderPayload({ ...valid, text: text.replace("| 1 |", "|  |") }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, text: text.replace("$49.99", "") }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, text: text.replace("$49.99", "null") }).ok).toBe(false)
    const priced = parseOrderPayload(valid, "2026-12-29")
    expect(priced.ok && priced.order.items[0].costEach).toBe(54.11)
  })

  test("a missing date falls back to today", () => {
    const parsed = parseOrderPayload({ ...valid, text: text.replace("date: 2026-12-28", "date: none") }, "2026-12-29")
    expect(parsed.ok && parsed.order.purchasedOn).toBe("2026-12-29")
  })

  test("rejects a bad hash and an impossible date", () => {
    expect(parseOrderPayload({ ...valid, orderHash: "not-a-hash" }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, text: text.replace("2026-12-28", "2026-02-31") }).ok).toBe(false)
  })

  test("accepts confirm as the string true", () => {
    const parsed = parseOrderPayload({ ...valid, confirm: "true" }, "2026-12-29")
    expect(parsed.ok && parsed.order.confirm).toBe(true)
  })
})

describe("classifyOrderName", () => {
  test("accepts sealed collection products", () => {
    for (const name of [
      "151 Poster Collection",
      "Tech Sticker Collection",
      "Binder Collection",
      "Super-Premium Collection",
      "Charizard ex Box",
    ]) {
      expect(classifyOrderName(name)).toBe("sealed")
    }
  })
})
