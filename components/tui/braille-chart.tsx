"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { formatMoney } from "@/lib/format"
import type { PerformancePoint } from "@/lib/performance"
import { plotSeries, toBraille } from "@/lib/tui"

function axisDate(date: string) {
  return new Date(`${date}T00:00:00Z`)
    .toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    .toLowerCase()
}

function ticksFor(min: number, max: number) {
  if (max === min) {
    const pad = Math.max(1, Math.abs(max) * 0.08)
    min -= pad
    max += pad
  }
  return [4, 3, 2, 1, 0].map((step) => min + ((max - min) * step) / 4)
}

export function BrailleChart({ series }: { series: PerformancePoint[] }) {
  const plot = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ cols: 48, rows: 24 })

  useLayoutEffect(() => {
    const el = plot.current
    if (!el) return
    const measure = () => {
      const fontSize = parseFloat(getComputedStyle(el).fontSize) || 14
      const charW = fontSize * 0.62
      const cols = Math.max(24, Math.floor(el.clientWidth / charW) * 2)
      const rows = el.clientWidth < 560 ? 16 : 28
      setSize((current) => (current.cols === cols && current.rows === rows ? current : { cols, rows }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  if (series.length === 0) return null

  const values = series.flatMap((point) => [point.value, point.cost])
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = (max - min) * 0.08 || Math.max(1, Math.abs(max) * 0.08)
  const lo = min - pad
  const hi = max + pad
  const market = toBraille(
    plotSeries(series.map((point) => point.value), size.cols, size.rows, lo, hi, series.length < 2 ? "line" : "area"),
  )
  const paid = toBraille(plotSeries(series.map((point) => point.cost), size.cols, size.rows, lo, hi, "line"))
  const ticks = ticksFor(min, max)
  const start = series[0].date
  const end = series.at(-1)!.date
  const mid = series[Math.floor((series.length - 1) / 2)].date
  const latest = series.at(-1)!.value

  return (
    <figure
      className="tui-chart"
      aria-label={`Market value from ${axisDate(start)} to ${axisDate(end)}. Latest ${formatMoney(latest)}. ${series.length} samples.`}
    >
      <div className="tui-yaxis" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} style={{ top: `${((hi - tick) / (hi - lo)) * 100}%` }}>
            {formatMoney(tick, { compact: true })}
          </span>
        ))}
      </div>
      <div ref={plot} className="tui-plot" style={{ height: `${Math.ceil(size.rows / 4)}em` }}>
        <pre className="tui-braille tui-braille-market" aria-hidden="true">
          {market}
        </pre>
        <pre className="tui-braille tui-braille-cost" aria-hidden="true">
          {paid}
        </pre>
      </div>
      <div className="tui-xaxis" aria-hidden="true">
        <span>{axisDate(start)}</span>
        <span>{axisDate(mid)}</span>
        <span>{axisDate(end)}</span>
      </div>
      <figcaption className="tui-legend">
        <span>
          <i className="tui-swatch tui-swatch-market" /> market value
        </span>
        <span>
          <i className="tui-swatch tui-swatch-paid" /> paid
        </span>
        <span>
          {series.length.toLocaleString("en-US")} {series.length === 1 ? "sample" : "samples"}
        </span>
      </figcaption>
    </figure>
  )
}
