"use client"

import { Button } from "@ui-sdk/react/button"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import Link from "next/link"
import { useState } from "react"
import { bindersWithin, type DirectoryNode, type PlaceRole } from "@/lib/directory"
import { formatCount, formatMoney } from "@/lib/format"
import type { PerformancePoint } from "@/lib/performance"
import type { LocatedItem } from "@/lib/queries"
import type { PortfolioSummary, Totals } from "@/lib/types"
import {
  allocationOf,
  figuresOf,
  formatMultiple,
  formatPercent,
  formatSignedMoney,
  grailsOf,
  paceColor,
  paceOf,
  RANGES,
  rangeGain,
  type RangeId,
  signalsOf,
  topPerformers,
} from "@/lib/tui"
import { BlockBar } from "./blocks"
import { BrailleChart } from "./braille-chart"
import { Holding } from "./holding"
import { Bookcase } from "./bookcase"
import { PortfoliosView } from "./portfolios-view"

const PLACE_COLORS = ["#3d9eff", "#c084fc", "#fb923c", "#4ade80", "#facc15", "#f472b6"]

export function Overview({
  items,
  totals,
  series,
  nested,
  directory,
  onBrowse,
  onInspect,
  scopeName,
  placeCounts,
  subtree,
  onQr,
  onCreate,
  onMove,
}: {
  items: LocatedItem[]
  totals: Totals
  series: PerformancePoint[]
  nested: PortfolioSummary[]
  directory: DirectoryNode[]
  onBrowse: () => void
  onInspect: (id: string) => void
  scopeName?: string
  placeCounts?: { folders: number; bins: number; binders?: number }
  subtree?: DirectoryNode[]
  onQr?: (node: DirectoryNode) => void
  onCreate?: (place: PlaceRole, parentId: string | null) => void
  onMove?: (item: LocatedItem) => void
}) {
  const [range, setRange] = useState<RangeId>("all")
  const spec = RANGES.find((entry) => entry.value === range) ?? RANGES.at(-1)!
  const points = sliceSafe(series, range)
  const windowGain = rangeGain(points)
  const unrealized = totals.value - totals.cost
  const delta =
    range === "all"
      ? { amount: unrealized, percent: totals.cost > 0 ? (unrealized / totals.cost) * 100 : null }
      : windowGain
  const multiple = totals.cost > 0 ? totals.value / totals.cost : null
  const performers = topPerformers(items)
  const allocation = allocationOf(items)
  const signals = signalsOf(items)
  const grails = grailsOf(items)
  const [grailIndex, setGrailIndex] = useState(0)
  const grailAt = grails.length === 0 ? 0 : grailIndex % grails.length
  const grail = grails[grailAt]
  const sealedCount = items.filter((item) => item.kind === "sealed").reduce((sum, item) => sum + item.quantity, 0)
  const singleCount = totals.count - sealedCount
  const groupMax = Math.max(...allocation.groups.map((row) => row.value), 1)
  const setMax = Math.max(...allocation.sets.map((row) => row.value), 1)
  const inside = (scopeName ? nested.map((child) => ({ id: child.id, label: child.name, value: child.totals.value })) : directory.map((node) => ({ id: node.portfolio.id, label: node.portfolio.name, value: node.value }))).filter((row) => row.value > 0)
  const insideMax = Math.max(...inside.map((row) => row.value), 1)
  const counts: Record<string, number> = { sealed: sealedCount, singles: singleCount }
  const binders = bindersWithin(subtree ?? directory)
  const title = scopeName ? `${scopeName.toLowerCase()}.value` : "collection.value"
  const kicker = scopeName ? `market value · ${scopeName.toLowerCase()}` : "market value · all collections"
  const returnPercent = totals.cost > 0 ? (unrealized / totals.cost) * 100 : null

  return (
    <div className="tui-overview">
      <section className="tui-panel tui-value" aria-labelledby="collection-value">
        <div className="tui-value-top">
          <div>
            <h2 id="collection-value">{title}</h2>
            <p className="tui-kicker">{kicker}</p>
            <p className="tui-hero">
              {formatMoney(totals.value)}
              <span className="tui-cursor" aria-hidden="true" />
            </p>
            {range !== "all" && points.length < 2 ? (
              <p className="tui-dim">no samples in this range · {spec.name}</p>
            ) : (
              <p className={delta.amount < 0 ? "tui-loss" : "tui-gain"}>
                {delta.amount >= 0 ? "▲ " : "▼ "}
                {formatSignedMoney(delta.amount)} {formatPercent(delta.percent)} {spec.name}
              </p>
            )}
          </div>
          <div className="tui-value-side">
            <SegmentedControl
              aria-label="Range"
              value={range}
              onValueChange={(value) => value && setRange(value as RangeId)}
            >
              <SegmentedControlIndicator />
              {RANGES.map((entry) => (
                <SegmentedControlItem key={entry.value} value={entry.value}>
                  {entry.label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
            <dl className="tui-stats">
              <div>
                <dt>cost basis</dt>
                <dd>{formatMoney(totals.cost)}</dd>
              </div>
              <div>
                <dt>unrealized</dt>
                <dd className={unrealized < 0 ? "tui-loss" : "tui-gain"}>{formatSignedMoney(unrealized)}</dd>
              </div>
              <div>
                <dt>multiple</dt>
                <dd>{formatMultiple(multiple)}</dd>
              </div>
              <div>
                <dt>return</dt>
                <dd className={unrealized < 0 ? "tui-loss" : "tui-gain"}>{formatPercent(returnPercent)}</dd>
              </div>
              {placeCounts && (
                <div>
                  <dt>places</dt>
                  <dd>
                    {formatCount(placeCounts.folders, "folder")} · {formatCount(placeCounts.bins, "bin")}
                    {placeCounts.binders ? ` · ${formatCount(placeCounts.binders, "binder")}` : ""}
                  </dd>
                </div>
              )}
              <div>
                <dt>items</dt>
                <dd>
                  {totals.count.toLocaleString("en-US")}
                  <span className="tui-dim">
                    {" · "}
                    {totals.byKind.sealed} sealed · {totals.byKind.graded} graded · {totals.byKind.card} raw
                  </span>
                </dd>
              </div>
            </dl>
          </div>
        </div>
        {series.length === 0 ? (
          <p className="tui-empty">Add items to track how the vault’s value changes.</p>
        ) : (
          <BrailleChart series={points.length > 0 ? points : series} />
        )}
        {!subtree && (directory.length > 0 || nested.length > 0) && (
          <p className="tui-inside">
            <span className="tui-dim">{scopeName ? "inside" : "collections"}</span>
            {(nested.length > 0 ? nested.map((child) => ({ id: child.id, name: child.name, value: child.totals.value })) : directory.map((node) => ({ id: node.portfolio.id, name: node.portfolio.name, value: node.value }))).map(
              (place) => (
                <Link key={place.id} href={`/p/${place.id}`}>
                  {place.name.toLowerCase()}
                  <span className="tui-dim"> {formatMoney(place.value, { compact: true })}</span>
                </Link>
              ),
            )}
            <Button className="tui-text-btn" aria-label="Browse collections" onClick={onBrowse}>
              tree
            </Button>
          </p>
        )}
      </section>

      <div className="tui-lower">
        <section className="tui-panel" aria-labelledby="top-performers">
          <header className="tui-panel-head">
            <h2 id="top-performers">top.performers</h2>
            <span className="tui-dim">by $ gain</span>
          </header>
          {performers.length === 0 ? (
            <p className="tui-empty">No gains yet.</p>
          ) : (
            <div className="tui-table">
              <div className="tui-performer tui-performer-head" aria-hidden="true">
                <span>item</span>
                <span>value</span>
                <span>gain</span>
                <span>×</span>
              </div>
              {performers.map(({ item, figures }) => (
                <Button
                  key={item.id}
                  data-variant="bare"
                  className="tui-performer"
                  aria-label={`Open ${item.name}`}
                  onClick={() => onInspect(item.id)}
                >
                  <span className="tui-name">
                    <i className="tui-dot" style={{ background: paceColor(paceOf(figures.percent)) }} />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span>{formatMoney(figures.value, { compact: true })}</span>
                  <span className="tui-gain">{formatPercent(figures.percent)}</span>
                  <span>{formatMultiple(figures.multiple)}</span>
                </Button>
              ))}
            </div>
          )}
        </section>

        <section className="tui-panel" aria-labelledby="allocation">
          <header className="tui-panel-head">
            <h2 id="allocation">allocation</h2>
          </header>
          <div className="tui-alloc">
            {allocation.groups.map((row) => (
              <div key={row.id} className="tui-alloc-row">
                <span className="tui-name">
                  <i className="tui-dot" style={{ background: row.color }} />
                  {row.label} {counts[row.id] ?? ""}
                </span>
                <BlockBar ratio={row.value / groupMax} color={row.color} width={18} />
                <span>{formatMoney(row.value, { compact: true })}</span>
              </div>
            ))}
          </div>
          {inside.length > 0 && (
            <>
              <p className="tui-kicker">{scopeName ? "folders and bins" : "collections"}</p>
              <div className="tui-alloc">
                {inside.map((row, index) => (
                  <div key={row.id} className="tui-alloc-row">
                    <span className="truncate">{row.label}</span>
                    <BlockBar ratio={row.value / insideMax} color={PLACE_COLORS[index % PLACE_COLORS.length]} width={14} />
                    <span>{formatMoney(row.value, { compact: true })}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          <p className="tui-kicker">top sets</p>
          <div className="tui-alloc">
            {allocation.sets.length === 0 ? (
              <p className="tui-empty">No sets yet.</p>
            ) : (
              allocation.sets.map((row) => (
                <div key={row.id} className="tui-alloc-row">
                  <span className="truncate" style={{ color: row.color }}>
                    {row.label}
                  </span>
                  <BlockBar ratio={row.value / setMax} color={row.color} width={14} />
                  <span>{formatMoney(row.value, { compact: true })}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <aside className="tui-side">
        <section className="tui-panel tui-grail" aria-label="Grail case">
          <header className="tui-panel-head">
            <h2>grail.case</h2>
            <span className="tui-dim">{grails.length === 0 ? "0/0" : `${grailAt + 1}/${grails.length}`}</span>
          </header>
          {grail ? (
            <>
              <div className="tui-stage">
                <Holding item={grail} compact />
              </div>
              <div className="tui-grail-meta">
                <div>
                  <p className="tui-strong">{grail.name}</p>
                  <p className="tui-dim">{grailCaption(grail)}</p>
                </div>
                <p className="tui-strong">{formatMoney(figuresOf(grail).value)}</p>
              </div>
              <div className="tui-grail-actions">
                <Button
                  aria-label="Previous grail"
                  className="tui-mini"
                  disabled={grails.length < 2}
                  onClick={() => setGrailIndex((index) => (index - 1 + grails.length) % grails.length)}
                >
                  −
                </Button>
                <Button
                  aria-label="Next grail"
                  className="tui-mini"
                  disabled={grails.length < 2}
                  onClick={() => setGrailIndex((index) => (index + 1) % grails.length)}
                >
                  +
                </Button>
                <Button className="tui-text-btn" aria-label={`Inspect ${grail.name}`} onClick={() => onInspect(grail.id)}>
                  inspect
                </Button>
                {onMove && (
                  <Button className="tui-text-btn" aria-label={`Move ${grail.name}`} onClick={() => onMove(grail)}>
                    [m] move
                  </Button>
                )}
              </div>
            </>
          ) : (
            <p className="tui-empty">Add a slab or a card to fill the case.</p>
          )}
        </section>

        <section className="tui-panel" aria-labelledby="signals">
          <header className="tui-panel-head">
            <h2 id="signals">signals</h2>
          </header>
          <ul className="tui-signals">
            <li>
              <span className="tui-name">
                <i className="tui-dot" style={{ background: "#3dd68c" }} />
                mooning (&gt;300%)
              </span>
              <span className="tui-gain">{signals.mooning.length} items</span>
            </li>
            <li>
              <span className="tui-name">
                <i className="tui-dot" style={{ background: "#fb923c" }} />
                biggest multiple
              </span>
              <span>
                {signals.biggest
                  ? `${signals.biggest.item.name} ${formatMultiple(signals.biggest.multiple)}`
                  : "—"}
              </span>
            </li>
            <li>
              <span className="tui-name">
                <i className="tui-dot" style={{ background: "#ff5d5d" }} />
                dipping
              </span>
              <span className="tui-loss">{signals.dipping.length} items</span>
            </li>
            <li>
              <span className="tui-name">
                <i className="tui-dot" style={{ background: "#d4d4d4" }} />
                unpriced
              </span>
              <span>{signals.unpriced.length} entries</span>
            </li>
          </ul>
        </section>
      </aside>
      {binders.length > 0 && (
        <div className="tui-overview-tree">
          <Bookcase binders={binders} />
        </div>
      )}
      {subtree && subtree.length > 0 && onQr && onCreate && (
        <div className="tui-overview-tree">
          <PortfoliosView
            directory={subtree}
            embedded
            currentId={subtree[0]?.portfolio.id}
            onQr={onQr}
            onCreate={onCreate}
          />
        </div>
      )}
    </div>
  )
}

function sliceSafe(series: PerformancePoint[], range: RangeId) {
  const spec = RANGES.find((entry) => entry.value === range) ?? RANGES.at(-1)!
  if (spec.days === null) return series
  return series.slice(-(spec.days + 1))
}

function grailCaption(item: LocatedItem) {
  const bits = [item.set, item.number && `#${item.number}`, item.kind === "graded" && [item.grader, item.grade].filter(Boolean).join(" ")]
  return bits.filter(Boolean).join(" · ").toLowerCase()
}
