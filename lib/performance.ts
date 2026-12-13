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

// A day-by-day history of a set of items, from the first purchase to `today`.
//
// Each purchase counts from the day it was made (or the day the item was added, when its date
// isn't known), at what was paid for it. Items that follow TCGplayer are worth their recorded price
// each day; everything else (slabs, manual prices) keeps its current value throughout. Today's
// point always equals the collection's totals.
export function performanceSeries(items: Item[], today: string): PerformancePoint[] {
  if (items.length === 0) return []
  const held = items.flatMap((item) => {
    const unit = item.marketValue ?? item.purchasePrice ?? 0
    const history = followsMarket(item) && item.priceHistory.length > 0 ? item.priceHistory : null
    const added = item.createdAt.slice(0, 10)
    const lots = item.purchases?.length
      ? item.purchases
      : [{ date: "", quantity: item.quantity, price: item.purchasePrice }]
    return lots
      .filter((lot) => lot.quantity > 0)
      .map((lot) => ({ from: lot.date || added, quantity: lot.quantity, paid: lot.price ?? 0, unit, history }))
  })
  if (held.length === 0) return []
  const start = held.reduce((min, h) => (h.from < min ? h.from : min), today)
  const points: PerformancePoint[] = []
  for (let date = start; date <= today; date = addDays(date, 1)) {
    let value = 0
    let cost = 0
    for (const { from, quantity, paid, unit, history } of held) {
      if (from > date) continue
      const price = history && date < today ? priceOn(history, date) : unit
      value += price * quantity
      cost += paid * quantity
    }
    points.push({ date, value: round(value), cost: round(cost) })
  }
  return points
}

const round = (n: number) => Math.round(n * 100) / 100
