"use client"

import { Button } from "@ui-sdk/react/button"
import Link from "next/link"
import { useState } from "react"
import type { DirectoryNode } from "@/lib/directory"
import { BinderCover } from "./binder-cover"

export function Bookcase({ binders }: { binders: DirectoryNode[] }) {
  const [pulled, setPulled] = useState<string | null>(null)
  if (binders.length === 0) return null
  const open = binders.find((binder) => binder.portfolio.id === pulled) ?? null
  return (
    <section className="tui-panel binder-bookcase" aria-labelledby="bookcase-heading">
      <header className="tui-panel-head">
        <h2 id="bookcase-heading">bookcase</h2>
        <span className="tui-dim">{binders.length}</span>
      </header>
      <div className="binder-shelf" role="list">
        {binders.map((binder) => {
          const config = binder.portfolio.binder
          if (!config) return null
          const pulledOut = pulled === binder.portfolio.id
          return (
            <button
              key={binder.portfolio.id}
              type="button"
              className={`binder-spine-btn ${pulledOut ? "is-pulled" : ""} ${config.style === "toploader" ? "is-thick" : ""}`}
              aria-label={`Pull out ${binder.portfolio.name}`}
              aria-pressed={pulledOut}
              onClick={() => setPulled(pulledOut ? null : binder.portfolio.id)}
            >
              <BinderCover name={binder.portfolio.name} binder={config} face="spine" />
              <span className="binder-spine-meta">
                <span className="binder-grid-badge">{config.grid}</span>
                <span>{binder.count}</span>
              </span>
            </button>
          )
        })}
      </div>
      {open?.portfolio.binder && (
        <div className="binder-pulled">
          <BinderCover name={open.portfolio.name} binder={open.portfolio.binder} />
          <div className="binder-pulled-actions">
            <p className="tui-dim">
              {open.portfolio.name} · {open.count} cards · {open.portfolio.binder.style} · {open.portfolio.binder.grid}
            </p>
            <Button data-variant="solid" aria-label={`Open ${open.portfolio.name}`} render={<Link href={`/p/${open.portfolio.id}`} />}>
              open
            </Button>
            <Button className="tui-text-btn" onClick={() => setPulled(null)}>
              slide back
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
