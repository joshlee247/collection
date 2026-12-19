import {
  ancestors,
  buildTree,
  childrenOf,
  descendantIds,
  fitsBinder,
  insightsOf,
  itemsWithin,
  locationBreakdown,
  portfolioPath,
  summarize,
  totalsOf,
} from "./collection"
import type { Insights, LocationBreakdown } from "./collection"
import { directoryOf, type DirectoryNode } from "./directory"
import { performanceSeries, type PerformancePoint } from "./performance"
import { periodChange, today } from "./pricing"
import { readCollection } from "./store"
import type { Item, Portfolio, PortfolioSummary, PurchaseSettings, Totals, TreeNode } from "./types"

export type PortfolioOption = { value: string; label: string; depth: number; binder?: boolean }

export type PricingState = {
  refreshedAt: string | null
  linked: number
  weekChange: number | null
}

function pricingState(collection: Awaited<ReturnType<typeof readCollection>>, items: Item[]): PricingState {
  return {
    refreshedAt: collection.pricesRefreshedAt,
    linked: collection.items.filter((item) => item.cardId).length,
    weekChange: periodChange(items, 7, today()),
  }
}

export type LocatedItem = Item & { location: string }

export type NavData = {
  tree: TreeNode[]
  options: PortfolioOption[]
  nested: Record<string, string[]>
  settings: PurchaseSettings
}

export async function getNavData(): Promise<NavData> {
  const collection = await readCollection()
  return {
    tree: buildTree(collection),
    options: options(collection),
    settings: collection.settings,
    nested: Object.fromEntries(
      collection.portfolios.map((p) => [p.id, descendantIds(collection, p.id)])
    ),
  }
}

function options(
  collection: Awaited<ReturnType<typeof readCollection>>
): PortfolioOption[] {
  const result: PortfolioOption[] = []
  const walk = (parentId: string | null, depth: number) => {
    for (const portfolio of childrenOf(collection, parentId)) {
      result.push({
        value: portfolio.id,
        label: portfolioPath(collection, portfolio.id),
        depth,
        binder: Boolean(portfolio.binder),
      })
      walk(portfolio.id, depth + 1)
    }
  }
  walk(null, 0)
  return result
}

export type Dashboard = {
  totals: Totals
  insights: Insights
  portfolioCount: number
  portfolios: PortfolioSummary[]
  items: LocatedItem[]
  locations: LocationBreakdown[]
  pricing: PricingState
  performance: PerformancePoint[]
  directory: DirectoryNode[]
}

export async function getDashboard(): Promise<Dashboard> {
  const collection = await readCollection()
  return {
    totals: totalsOf(collection.items),
    insights: insightsOf(collection.items),
    portfolioCount: collection.portfolios.length,
    portfolios: childrenOf(collection, null).map((p) => summarize(collection, p)),
    items: [...collection.items]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((item) => ({
        ...item,
        location: portfolioPath(collection, item.portfolioId),
      })),
    locations: locationBreakdown(collection, collection.items),
    pricing: pricingState(collection, collection.items),
    performance: performanceSeries(collection.items, today()),
    directory: directoryOf(collection),
  }
}

export type PortfolioView = {
  portfolio: Portfolio
  trail: Portfolio[]
  children: PortfolioSummary[]
  items: LocatedItem[]
  singles: LocatedItem[]
  totals: Totals
  insights: Insights
  options: PortfolioOption[]
  nestedIds: string[]
  pricing: PricingState
  performance: PerformancePoint[]
  directory: DirectoryNode[]
}

function looseSingles(collection: Awaited<ReturnType<typeof readCollection>>, portfolio: Portfolio) {
  let root = portfolio
  while (root.parentId) {
    const parent = collection.portfolios.find((entry) => entry.id === root.parentId)
    if (!parent) break
    root = parent
  }
  return itemsWithin(collection, root.id, { deep: true }).filter(
    (item) => fitsBinder(item.kind) && item.portfolioId !== portfolio.id,
  )
}

export async function getPortfolioView(id: string): Promise<PortfolioView | null> {
  const collection = await readCollection()
  const portfolio = collection.portfolios.find((p) => p.id === id)
  if (!portfolio) return null
  const items = itemsWithin(collection, id, { deep: true })
  const singles = portfolio.binder ? looseSingles(collection, portfolio) : []
  return {
    portfolio,
    trail: ancestors(collection, id),
    children: childrenOf(collection, id).map((p) => summarize(collection, p)),
    items: items
      .map((item) => ({
        ...item,
        location:
          item.portfolioId === id
            ? ""
            : portfolioPath(collection, item.portfolioId)
                .split(" / ")
                .slice(ancestors(collection, id).length + 1)
                .join(" / "),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    singles: singles
      .map((item) => ({ ...item, location: portfolioPath(collection, item.portfolioId) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    totals: totalsOf(items),
    insights: insightsOf(items),
    options: options(collection),
    nestedIds: descendantIds(collection, id),
    pricing: pricingState(collection, items),
    performance: performanceSeries(items, today()),
    directory: directoryOf(collection),
  }
}
