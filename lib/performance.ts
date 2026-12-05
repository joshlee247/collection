import { followsMarket } from "./pricing"
import type { Item, PricePoint } from "./types"

// One day of a collection's history: what everything held that day was worth, and what it cost.
export type PerformancePoint = { date: string; value: number; cost: number }

const DAY = 86400000
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)

// The last recorded price on or before `date`, or the first one if the history starts later
// (the earliest price known for it).
function priceOn(history: PricePoint[], date: string) {
  let found = history[0].market
  for (const point of history) {
    if (point.date > date) break
    found = point.market
  }
  return found
}

// A day-by-day history of a set of items, from the day the first was added to `today`.
//
// An item counts from the day it was added, at its current quantity. Items that follow
// TCGplayer are worth their recorded price each day; everything else (slabs, manual prices)
// keeps its current value throughout. Today's point always equals the collection's totals.
export function performanceSeries(items: Item[], today: string): PerformancePoint[] {
  if (items.length === 0) return []
  const held = items.map((item) => ({
    item,
    from: item.createdAt.slice(0, 10),
    unit: item.marketValue ?? item.purchasePrice ?? 0,
    history: followsMarket(item) && item.priceHistory.length > 0 ? item.priceHistory : null,
  }))
  const start = held.reduce((min, h) => (h.from < min ? h.from : min), today)
  const points: PerformancePoint[] = []
  for (let date = start; date <= today; date = addDays(date, 1)) {
    let value = 0
    let cost = 0
    for (const { item, from, unit, history } of held) {
      if (from > date) continue
      const price = history && date < today ? priceOn(history, date) : unit
      value += price * item.quantity
      cost += (item.purchasePrice ?? 0) * item.quantity
    }
    points.push({ date, value: round(value), cost: round(cost) })
  }
  return points
}

const round = (n: number) => Math.round(n * 100) / 100
