"use client"

import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { totalsOf } from "@/lib/collection"
import { compactMoney } from "@/lib/format"
import { inSection, SECTIONS, type Section } from "@/lib/tui"
import type { Item } from "@/lib/types"

// Raw singles, slabs and sealed product each get their own view of the collection. Every tab
// carries its count and value, so the split reads at a glance.
export function SectionBar({
  items,
  section,
  onSection,
}: {
  items: Item[]
  section: Section
  onSection: (value: Section) => void
}) {
  return (
    <nav className="tui-sections" aria-label="Show">
      <p className="tui-toolbar-label">Category</p>
      <SegmentedControl
        aria-label="Singles, graded, or sealed"
        value={section}
        onValueChange={(value) => value && onSection(value as Section)}
      >
        <SegmentedControlIndicator />
        {SECTIONS.map((value) => {
          const totals = totalsOf(items.filter((item) => inSection(item, value)))
          const label = value === "all" ? "All" : value[0].toUpperCase() + value.slice(1)
          return (
            <SegmentedControlItem key={value} value={value} aria-label={`${value}: ${totals.count} items, ${compactMoney(totals.value)}`}>
              <span className="tui-section-name">{label}</span>
              <span className="tui-section-meta">
                {totals.count.toLocaleString("en-US")} · {compactMoney(totals.value)}
              </span>
            </SegmentedControlItem>
          )
        })}
      </SegmentedControl>
    </nav>
  )
}
