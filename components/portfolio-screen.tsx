"use client"

import { TerminalApp } from "@/components/tui/terminal-app"
import { viewFrom, type ViewId } from "@/lib/tui"
import type { PortfolioView } from "@/lib/queries"

export function PortfolioScreen({ view, initialView = "vault" }: { view: PortfolioView; initialView?: ViewId }) {
  const path = [...view.trail.map((portfolio) => portfolio.name), view.portfolio.name].join(" / ")
  return (
    <TerminalApp
      items={view.items}
      pricing={view.pricing}
      initialView={initialView}
      crumb={view.portfolio.name.toLowerCase()}
      scopeLabel={view.portfolio.name.toLowerCase()}
      portfolio={{
        portfolio: view.portfolio,
        trail: view.trail,
        children: view.children,
        nestedIds: view.nestedIds,
        path,
      }}
      directory={view.directory}
    />
  )
}

export function portfolioViewFrom(value: string | undefined) {
  return viewFrom(value, "vault")
}
