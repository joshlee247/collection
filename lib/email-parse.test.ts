// @vitest-environment node
import { describe, expect, test } from "vitest"
import {
  amazonLongTitle,
  pokemonCenterDiscount,
  pokemonCenterEtb,
  pokemonCenterEuro,
  pokemonCenterHtml,
  pokemonCenterMarketing,
  pokemonCenterQty2,
  pokemonCenterShipped,
  pokemonCenterTwoProducts,
  pokemonCenterUnpriced,
  targetMixedCart,
  tcgplayerSlab,
  tcgplayerTwoProducts,
} from "./email-fixtures"
import { allocateLines, parseEmailOrder } from "./email-parse"

function parsed(fixture: { subject: string; sender: string; receivedAt: string; text: string }) {
  const result = parseEmailOrder(fixture)
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.message)
  return result.order
}

describe("parseEmailOrder", () => {
  test("P1: Pokémon Center ETB adds tax into paid each and leaves shipping out", () => {
    const order = parsed(pokemonCenterEtb)
    const line = order.lines.find((entry) => entry.pokemon)!
    expect(order.orderId).toBe("PC-TEST-1001")
    expect(order.orderedOn).toBe("2026-12-29")
    expect(line.quantity).toBe(1)
    expect(line.paidEach).toBe(65.62)
  })

  test("P2: quantity 2 with a line total splits the unit, then adds the tax share", () => {
    const order = parsed(pokemonCenterQty2)
    const line = order.lines.find((entry) => entry.pokemon)!
    expect(line.quantity).toBe(2)
    expect(line.paidEach).toBe(32.8)
  })

  test("P3: two products split tax by merchandise", () => {
    const order = parsed(pokemonCenterTwoProducts)
    const lines = order.lines.filter((entry) => entry.pokemon)
    expect(lines).toHaveLength(2)
    expect(lines[0].paidEach).toBe(65.62)
    expect(lines[1].paidEach).toBe(65.62)
  })

  test("P4: Target mixed cart keeps the ETB and skips paper towels", () => {
    const order = parsed(targetMixedCart)
    expect(order.lines.filter((entry) => entry.pokemon)).toHaveLength(1)
    expect(order.lines.some((entry) => /paper towels/i.test(entry.name) && entry.skip === "not-pokemon")).toBe(true)
    const etb = order.lines.find((entry) => entry.pokemon)!
    // Tax is spread across the whole cart, so the ETB does not absorb the towels' tax.
    expect(etb.paidEach).toBe(54.43)
  })

  test("P8: Amazon long title stays readable after cleanup", () => {
    const order = parsed(amazonLongTitle)
    expect(order.lines[0].name).toMatch(/151 Elite Trainer Box/i)
    expect(order.orderId).toBe("111-2223334-5556667")
  })

  test("P9: TCGplayer shipping stays off paid each", () => {
    const order = parsed(tcgplayerTwoProducts)
    const lines = order.lines.filter((entry) => entry.pokemon)
    expect(lines).toHaveLength(2)
    expect(order.shipping).toBe(4.99)
    expect(lines[0].paidEach).toBe(56.55)
    expect(lines[1].paidEach).toBe(30.45)
  })

  test("P11: a PSA slab is classified as a skip", () => {
    const result = parseEmailOrder(tcgplayerSlab)
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.message).toMatch(/slab/i)
  })

  test("P12 and P13: shipping and marketing write nothing", () => {
    expect(parseEmailOrder(pokemonCenterShipped)).toMatchObject({ ok: false, status: "skipped" })
    expect(parseEmailOrder(pokemonCenterMarketing)).toMatchObject({ ok: false, status: "skipped" })
  })

  test("P15: an order discount is split before tax", () => {
    const order = parsed(pokemonCenterDiscount)
    const lines = order.lines.filter((entry) => entry.pokemon)
    expect(lines[0].paidEach).toBe(49)
    expect(lines[1].paidEach).toBe(49)
  })

  test("P16: a named line with no price stays unpriced", () => {
    const order = parsed(pokemonCenterUnpriced)
    expect(order.lines.find((entry) => entry.pokemon)?.paidEach).toBeNull()
  })

  test("P17: non-USD totals fail", () => {
    expect(parseEmailOrder(pokemonCenterEuro)).toMatchObject({ ok: false, http: 422 })
  })

  test("HTML receipts parse the same as plain text", () => {
    const order = parsed(pokemonCenterHtml)
    expect(order.lines.find((entry) => entry.pokemon)?.paidEach).toBe(65.62)
  })

  test("tax allocation uses every merchandise line", () => {
    const lines = allocateLines(
      [
        { name: "151 Elite Trainer Box", quantity: 1, unitPrice: 50, lineTotal: 50, merchandise: 50 },
        { name: "Paper Towels", quantity: 1, unitPrice: 50, lineTotal: 50, merchandise: 50 },
      ],
      10,
      5,
      0,
      115
    )
    expect(lines[0].paidEach).toBe(55)
    expect(lines[1].paidEach).toBe(55)
  })
})
