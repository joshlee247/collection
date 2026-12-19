"use client"

import { TerminalApp } from "@/components/tui/terminal-app"
import type { Section, ViewId } from "@/lib/tui"
import type { PortfolioView } from "@/lib/queries"

export function PortfolioScreen({
  view,
  initialView = "overview",
  customizeCover = false,
  initialSection,
}: {
  view: PortfolioView
  initialView?: ViewId
  customizeCover?: boolean
  initialSection?: Section
}) {
  const path = [...view.trail.map((portfolio) => portfolio.name), view.portfolio.name].join(" / ")
  return (
    <TerminalApp
      items={view.items}
      pricing={view.pricing}
      initialView={initialView}
      initialSection={initialSection}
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
      singles={view.singles}
      customizeCover={customizeCover}
    />
  )
}
