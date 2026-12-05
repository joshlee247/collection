"use client"

import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { useId, useLayoutEffect, useRef, useState } from "react"
import { compactMoney, formatMoney } from "@/lib/format"
import type { PerformancePoint } from "@/lib/performance"
import { Card, CardContent, CardDescription, CardTitle, Change } from "./card"

type Range = "1w" | "1m" | "3m" | "1y" | "all"

const RANGES: {
  value: Range
  label: string
  days: number | null
  name: string
}[] = [
  { value: "1w", label: "1W", days: 7, name: "past week" },
  { value: "1m", label: "1M", days: 30, name: "past month" },
  { value: "3m", label: "3M", days: 90, name: "past 3 months" },
  { value: "1y", label: "1Y", days: 365, name: "past year" },
  { value: "all", label: "All", days: null, name: "all time" },
]

const HEIGHT = 220
const PAD = { top: 12, right: 12, bottom: 26, left: 52 }

const parse = (date: string) => new Date(`${date}T00:00:00Z`)
function formatDate(date: string, withYear = false) {
  return parse(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  })
}

// Round tick values that cover [min, max] in about four steps.
function ticksFor(min: number, max: number) {
  if (max === min) {
    const pad = Math.max(1, Math.abs(max) * 0.1)
    min -= pad
    max += pad
  }
  const raw = (max - min) / 4
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((n) => n >= raw)!
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Math.round(t * 100) / 100)
  return ticks
}

// Market gain over a range: the change in value minus what was spent on items added in it, so
// buying something doesn't count as the collection going up.
function gainOver(points: PerformancePoint[]) {
  const first = points[0]
  const last = points.at(-1)!
  const amount = last.value - last.cost - (first.value - first.cost)
  const base = first.value + (last.cost - first.cost)
  return { amount, percent: base > 0 ? (amount / base) * 100 : null }
}

export function PerformanceChart({ series, scope }: { series: PerformancePoint[]; scope: string }) {
  const span = series.length
  const available = RANGES.filter((r, i) => r.days === null || i === 0 || span > RANGES[i - 1].days!)
  const [range, setRange] = useState<Range>("all")
  const current = available.find((r) => r.value === range) ?? available.at(-1)!
  const points = current.days === null ? series : series.slice(-(current.days + 1))
  const [active, setActive] = useState<number | null>(null)
  const plot = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const fill = useId()
  const charted = series.length >= 2

  useLayoutEffect(() => {
    const el = plot.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)))
    observer.observe(el)
    return () => observer.disconnect()
  }, [charted])

  if (!charted) {
    return (
      <Card>
        <div className="flex flex-col gap-1 px-5">
          <CardTitle>Performance</CardTitle>
          <CardDescription>{scope}</CardDescription>
        </div>
        <CardContent>
          <p className="m-0 rounded-lg border border-dashed border-line py-10 text-center text-sm text-muted-fg">
            {series.length === 0
              ? "Add items to track how your collection’s value changes over time."
              : "Your chart fills in from tomorrow, as prices refresh each day."}
          </p>
        </CardContent>
      </Card>
    )
  }

  const values = points.flatMap((p) => [p.value, p.cost])
  const ticks = ticksFor(Math.min(...values), Math.max(...values))
  const lo = ticks[0]
  const hi = ticks.at(-1)!
  const innerW = width - PAD.left - PAD.right
  const innerH = HEIGHT - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (points.length === 1 ? innerW : (i / (points.length - 1)) * innerW)
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * innerH
  const line = (key: "value" | "cost", step = false) =>
    points
      .map((p, i) => {
        const px = x(i).toFixed(1)
        const py = y(p[key]).toFixed(1)
        if (i === 0) return `M${px},${py}`
        return step ? `H${px}V${py}` : `L${px},${py}`
      })
      .join("")
  const valueLine = line("value")
  const area = `${valueLine}L${x(points.length - 1).toFixed(1)},${PAD.top + innerH}L${PAD.left},${PAD.top + innerH}Z`
  const hasCost = points.some((p) => p.cost > 0)

  // About one date label per 110px, always including both ends.
  const labelCount = Math.max(2, Math.min(points.length, Math.floor(innerW / 110)))
  const labelAt = Array.from({ length: labelCount }, (_, i) => Math.round((i / (labelCount - 1)) * (points.length - 1)))
  const multiYear = points[0].date.slice(0, 4) !== points.at(-1)!.date.slice(0, 4)

  const shownIndex = Math.min(active ?? points.length - 1, points.length - 1)
  const shown = points[shownIndex]
  const gain = gainOver(points.slice(0, shownIndex + 1))
  const first = points[0]
  const last = points.at(-1)!

  function track(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left - PAD.left) / innerW
    setActive(Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))))
  }

  function key(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = active ?? points.length - 1
    const step = event.shiftKey ? 7 : 1
    const next =
      event.key === "ArrowLeft"
        ? index - step
        : event.key === "ArrowRight"
          ? index + step
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? points.length - 1
              : null
    if (next === null) return
    event.preventDefault()
    setActive(Math.max(0, Math.min(points.length - 1, next)))
  }

  const tipLeft = Math.min(Math.max(x(shownIndex) + 12, 0), width - 204)
  const tipFlip = x(shownIndex) + 216 > width

  return (
    <Card className="gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle>Performance</CardTitle>
          <div className="text-2xl font-semibold tracking-tight">{formatMoney(shown.value)}</div>
          <div className="text-sm" aria-live="polite">
            {gain.percent === null ? (
              <span className="text-muted-fg">No change</span>
            ) : (
              <Change amount={formatMoney(Math.abs(gain.amount))} percent={gain.percent} />
            )}{" "}
            <span className="text-muted-fg">
              {active === null ? current.name : `${formatDate(first.date)} – ${formatDate(shown.date, true)}`}
            </span>
          </div>
        </div>
        <SegmentedControl
          aria-label="Time range"
          value={current.value}
          onValueChange={(value) => {
            if (!value) return
            setRange(value as Range)
            setActive(null)
          }}
        >
          <SegmentedControlIndicator />
          {available.map((r) => (
            <SegmentedControlItem key={r.value} value={r.value} aria-label={r.name}>
              {r.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>

      <CardContent className="flex flex-col gap-3 px-3 sm:px-5">
        <div
          ref={plot}
          role="img"
          tabIndex={0}
          aria-label={`${scope} market value, ${current.name}: ${formatMoney(first.value)} on ${formatDate(first.date, true)} to ${formatMoney(last.value)} on ${formatDate(last.date, true)}. Use the arrow keys to read each day.`}
          className="relative touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-ring)]"
          onPointerMove={track}
          onPointerDown={track}
          onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)}
          onKeyDown={key}
          onBlur={() => setActive(null)}
        >
          <svg aria-hidden="true" width={width} height={HEIGHT} className="block overflow-visible">
            <defs>
              <linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--series-1)" stopOpacity="0.22" />
                <stop offset="1" stopColor="var(--series-1)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--ui-border)" />
                <text
                  x={PAD.left - 8}
                  y={y(t)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-[var(--ui-muted-foreground)] text-[11px] tabular-nums"
                >
                  {compactMoney(t)}
                </text>
              </g>
            ))}
            {labelAt.map((i, n) => (
              <text
                key={`${i}-${n}`}
                x={x(i)}
                y={HEIGHT - 6}
                textAnchor={n === 0 ? "start" : n === labelAt.length - 1 ? "end" : "middle"}
                className="fill-[var(--ui-muted-foreground)] text-[11px] tabular-nums"
              >
                {formatDate(points[i].date, multiYear)}
              </text>
            ))}
            <path d={area} fill={`url(#${fill})`} />
            {hasCost && (
              <path
                d={line("cost", true)}
                fill="none"
                stroke="var(--ui-muted-foreground)"
                strokeWidth="1.5"
                strokeDasharray="4 4"
                strokeLinejoin="round"
              />
            )}
            <path
              d={valueLine}
              fill="none"
              stroke="var(--series-1)"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {active !== null && (
              <>
                <line
                  x1={x(active)}
                  x2={x(active)}
                  y1={PAD.top}
                  y2={PAD.top + innerH}
                  stroke="var(--ui-muted-foreground)"
                  strokeOpacity="0.5"
                />
                {hasCost && (
                  <circle
                    cx={x(active)}
                    cy={y(shown.cost)}
                    r="4"
                    fill="var(--ui-muted-foreground)"
                    stroke="var(--card)"
                    strokeWidth="2"
                  />
                )}
                <circle cx={x(active)} cy={y(shown.value)} r="5" fill="var(--series-1)" stroke="var(--card)" strokeWidth="2" />
              </>
            )}
          </svg>

          {active !== null && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2 z-10 w-48 rounded-lg border border-line bg-surface p-2.5 text-xs shadow-[var(--ui-shadow)]"
              style={{ left: tipFlip ? Math.max(0, x(active) - 204) : tipLeft }}
            >
              <div className="mb-1.5 text-muted-fg">{formatDate(shown.date, true)}</div>
              <Readout swatch="solid" label="Market value" value={shown.value} />
              {hasCost && <Readout swatch="dashed" label="Paid" value={shown.cost} />}
              {hasCost && (
                <div className="mt-1.5 flex items-center border-t border-line pt-1.5">
                  <span className="text-muted-fg">Gain</span>
                  <span className={`ms-auto font-semibold tabular-nums ${shown.value >= shown.cost ? "text-gain" : "text-loss"}`}>
                    {shown.value >= shown.cost ? "+" : "−"}
                    {formatMoney(Math.abs(shown.value - shown.cost))}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-2 sm:px-0">
          <ul aria-label="Legend" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm text-muted-fg">
            <li className="flex items-center gap-1.5">
              <Swatch kind="solid" />
              Market value
            </li>
            {hasCost && (
              <li className="flex items-center gap-1.5">
                <Swatch kind="dashed" />
                Paid
              </li>
            )}
          </ul>
          <Collapsible>
            <CollapsibleTrigger className="h-auto border-0 bg-transparent p-0 text-sm text-muted-fg hover:bg-transparent hover:text-fg">
              Show as table
            </CollapsibleTrigger>
            <CollapsiblePanel>
              <PerformanceTable points={points} scope={scope} hasCost={hasCost} />
            </CollapsiblePanel>
          </Collapsible>
        </div>
      </CardContent>
    </Card>
  )
}

function Swatch({ kind }: { kind: "solid" | "dashed" }) {
  return (
    <svg aria-hidden="true" width="16" height="4" className="shrink-0">
      <line
        x1="1"
        x2="15"
        y1="2"
        y2="2"
        stroke={kind === "solid" ? "var(--series-1)" : "var(--ui-muted-foreground)"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={kind === "dashed" ? "3 3" : undefined}
      />
    </svg>
  )
}

function Readout({ swatch, label, value }: { swatch: "solid" | "dashed"; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <Swatch kind={swatch} />
      <span className="whitespace-nowrap text-muted-fg">{label}</span>
      <span className="ms-auto font-semibold tabular-nums">{formatMoney(value)}</span>
    </div>
  )
}

function PerformanceTable({ points, scope, hasCost }: { points: PerformancePoint[]; scope: string; hasCost: boolean }) {
  // Newest first; a long range lists one row a week.
  const rows = [...points].reverse().filter((_, i) => points.length <= 62 || i % 7 === 0)
  return (
    <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-line">
      <table className="w-full text-sm">
        <caption className="sr-only">{scope} market value by day</caption>
        <thead className="sticky top-0 bg-muted">
          <tr>
            <th scope="col" className="h-9 px-3 text-start font-medium">
              Date
            </th>
            <th scope="col" className="h-9 px-3 text-end font-medium">
              Market value
            </th>
            {hasCost && (
              <th scope="col" className="h-9 px-3 text-end font-medium">
                Paid
              </th>
            )}
            {hasCost && (
              <th scope="col" className="h-9 px-3 text-end font-medium">
                Gain
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.date} className="border-t border-line">
              <th scope="row" className="px-3 py-2 text-start font-normal">
                {formatDate(p.date, true)}
              </th>
              <td className="px-3 py-2 text-end tabular-nums">{formatMoney(p.value)}</td>
              {hasCost && <td className="px-3 py-2 text-end tabular-nums">{formatMoney(p.cost)}</td>}
              {hasCost && <td className="px-3 py-2 text-end tabular-nums">{formatMoney(p.value - p.cost)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
