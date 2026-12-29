// @vitest-environment node
import { describe, expect, test } from "vitest"
import { parseOrderPayload } from "./order-import"

const hash = "a".repeat(64)
const valid = {
  retailer: "Target",
  purchasedOn: "2026-12-28",
  orderHash: hash,
  items: [{ name: "151 Elite Trainer Box", quantity: 1, costEach: 54.43 }],
}

describe("parseOrderPayload", () => {
  test("accepts the structured purchase fields", () => {
    const parsed = parseOrderPayload(valid)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.order.retailer).toBe("target")
    expect(parsed.order.items[0].costEach).toBe(54.43)
  })

  test("rejects raw email fields and unknown keys", () => {
    expect(parseOrderPayload({ ...valid, text: "secret email" }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, orderId: "1020" }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, items: [{ ...valid.items[0], address: "x" }] }).ok).toBe(false)
  })

  test("rejects an oversized name, a bad hash, and an impossible date", () => {
    expect(parseOrderPayload({ ...valid, items: [{ ...valid.items[0], name: "x".repeat(181) }] }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, orderHash: "not-a-hash" }).ok).toBe(false)
    expect(parseOrderPayload({ ...valid, purchasedOn: "2026-02-31" }).ok).toBe(false)
  })

  test("accepts confirm as the string true", () => {
    const parsed = parseOrderPayload({ ...valid, confirm: "true" })
    expect(parsed.ok && parsed.order.confirm).toBe(true)
  })
})
