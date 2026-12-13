// An item's purchases. Each product shows once in a bin, and every time it was bought is a
// purchase with its own date, quantity and price. The item's quantity is their total and its
// paid price the average, so two ETBs bought at $85 and $95 show as 2 at $90 average.

import type { Item, Purchase } from "./types"

const round = (n: number) => Math.round(n * 100) / 100

const DATE = /^(\d{4}-\d{2}-\d{2})?$/

// Purchases read back from storage or sent by a browser, keeping the well-formed ones.
export function validPurchases(value: unknown): Purchase[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(
      (p) =>
        p &&
        typeof p.id === "string" &&
        p.id &&
        typeof p.date === "string" &&
        DATE.test(p.date) &&
        Number.isInteger(p.quantity) &&
        p.quantity >= 0 &&
        (p.price === null || (typeof p.price === "number" && Number.isFinite(p.price) && p.price >= 0))
    )
    .map((p) => ({
      id: p.id.slice(0, 40),
      date: p.date,
      quantity: p.quantity,
      price: p.price === null ? null : round(p.price),
      note: typeof p.note === "string" ? p.note.slice(0, 500) : "",
    }))
}

// The average paid for each of the priced purchases, or null when none has a price.
export function averagePaid(purchases: Purchase[]): number | null {
  const priced = purchases.filter((p) => p.price !== null)
  if (priced.length === 0) return null
  const quantity = priced.reduce((sum, p) => sum + p.quantity, 0)
  if (quantity === 0) return priced[priced.length - 1].price
  return round(priced.reduce((sum, p) => sum + p.price! * p.quantity, 0) / quantity)
}

// What was paid in all. Purchases without a price count as nothing.
export function costOf(item: Pick<Item, "quantity" | "purchasePrice"> & { purchases?: Purchase[] }): number {
  if (!item.purchases?.length) return (item.purchasePrice ?? 0) * item.quantity
  return round(item.purchases.reduce((sum, p) => sum + (p.price ?? 0) * p.quantity, 0))
}

// Oldest first (undated ones first of all), keeping the order they were added within a day.
const byDate = (a: Purchase, b: Purchase) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)

// Brings quantity and the average paid in line with the purchases.
export function syncPurchases<T extends Item>(item: T): T {
  item.purchases.sort(byDate)
  item.quantity = item.purchases.reduce((sum, p) => sum + p.quantity, 0)
  item.purchasePrice = averagePaid(item.purchases)
  return item
}

// Items saved before purchases existed have one, made from their quantity, price and the day
// they were added.
export function withPurchases<T extends Omit<Item, "purchases"> & { purchases?: unknown }>(item: T): T & Item {
  const purchases = validPurchases(item.purchases)
  return syncPurchases({
    ...item,
    purchases: purchases.length
      ? purchases
      : [{ id: "p1", date: String(item.createdAt ?? "").slice(0, 10), quantity: item.quantity, price: item.purchasePrice, note: "" }],
  })
}

export function nextPurchaseId(item: Pick<Item, "purchases">) {
  const top = item.purchases.reduce((max, p) => Math.max(max, Number(/^p(\d+)$/.exec(p.id)?.[1] ?? 0)), 0)
  return `p${top + 1}`
}

// Changing the count with the stepper: more adds a purchase today at the last price paid (or
// tops up today's), fewer takes from the most recent purchases first. The first purchase stays,
// at zero, when none are left, so its price isn't lost.
export function changeCount(item: Item, quantity: number, day: string) {
  let diff = quantity - item.quantity
  if (diff > 0) {
    const last = item.purchases[item.purchases.length - 1]
    if (last && (last.date === day || (item.purchases.length === 1 && last.quantity === 0))) last.quantity += diff
    else item.purchases.push({ id: nextPurchaseId(item), date: day, quantity: diff, price: last?.price ?? null, note: "" })
  }
  for (let i = item.purchases.length - 1; i >= 0 && diff < 0; i--) {
    const take = Math.min(item.purchases[i].quantity, -diff)
    item.purchases[i].quantity -= take
    diff += take
  }
  const left = item.purchases.filter((p) => p.quantity > 0)
  item.purchases = left.length ? left : item.purchases.slice(0, 1)
  return syncPurchases(item)
}
