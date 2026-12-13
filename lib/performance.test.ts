import { describe, expect, test } from "vitest"
import { performanceSeries } from "./performance"
import type { Item } from "./types"
import { withPurchases } from "./lots"

function item(fields: Partial<Item>): Item {
  return withPurchases({
    id: "x",
    portfolioId: "p",
    kind: "card",
    name: "",
    set: "",
    number: "",
    language: "English",
    quantity: 1,
    condition: "",
    grader: "",
    grade: "",
    certNumber: "",
    sealedType: "",
    purchasePrice: null,
    marketValue: null,
    imageUrl: "",
    notes: "",
    cardId: "",
    priceVariant: "",
    livePrice: false,
    market: null,
    priceHistory: [],
    createdAt: "2026-03-01T10:00:00.000Z",
    updatedAt: "2026-03-01T10:00:00.000Z",
    ...fields,
  })
}

describe("performanceSeries", () => {
  test("follows each live item's recorded prices, day by day", () => {
    const live = item({
      cardId: "sv3pt5-151",
      livePrice: true,
      quantity: 2,
      purchasePrice: 4,
      marketValue: 7,
      priceHistory: [
        { date: "2026-03-01", market: 5 },
        { date: "2026-03-03", market: 6 },
        { date: "2026-03-04", market: 7 },
      ],
    })
    expect(performanceSeries([live], "2026-03-04")).toEqual([
      { date: "2026-03-01", value: 10, cost: 8 },
      { date: "2026-03-02", value: 10, cost: 8 },
      { date: "2026-03-03", value: 12, cost: 8 },
      { date: "2026-03-04", value: 14, cost: 8 },
    ])
  })

  test("counts items from the day they were added, at their current value", () => {
    const slab = item({ kind: "graded", marketValue: 300, purchasePrice: 250 })
    const box = item({ kind: "sealed", purchasePrice: 140, createdAt: "2026-03-03T08:00:00.000Z" })
    expect(performanceSeries([slab, box], "2026-03-03")).toEqual([
      { date: "2026-03-01", value: 300, cost: 250 },
      { date: "2026-03-02", value: 300, cost: 250 },
      { date: "2026-03-03", value: 440, cost: 390 },
    ])
  })

  test("ends on today's totals, even if a price was changed since the last refresh", () => {
    const live = item({
      cardId: "a",
      livePrice: true,
      marketValue: 20,
      priceHistory: [{ date: "2026-03-01", market: 12 }],
    })
    const series = performanceSeries([live], "2026-03-02")
    expect(series.at(-1)).toEqual({ date: "2026-03-02", value: 20, cost: 0 })
    expect(series[0].value).toBe(12)
  })

  test("is empty with nothing in it", () => {
    expect(performanceSeries([], "2026-03-02")).toEqual([])
  })
})
