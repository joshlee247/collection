"use client"

import { Button } from "@ui-sdk/react/button"
import Link from "next/link"
import { flattenDirectory, roleLabel, type DirectoryNode, type PlaceRole } from "@/lib/directory"
import { formatMoney } from "@/lib/format"
import type { Section, ViewId } from "@/lib/tui"
import { viewQuery } from "@/lib/tui"

export function placeHref(id: string | null, view: ViewId, section: Section) {
  const path = id ? `/p/${id}` : "/"
  const params = new URLSearchParams()
  const query = viewQuery(view)
  if (query) params.set("view", query)
  if (section !== "all") params.set("kind", section)
  const search = params.toString()
  return search ? `${path}?${search}` : path
}

export function PlaceNav({
  directory,
  currentId,
  view,
  section,
  onCreate,
}: {
  directory: DirectoryNode[]
  currentId?: string
  view: ViewId
  section: Section
  onCreate: (place: PlaceRole, parentId: string | null) => void
}) {
  const places = flattenDirectory(directory)
  return (
    <nav className="tui-place-nav" aria-label="Places">
      <p className="tui-place-nav-label">Places</p>
      <Link
        href={placeHref(null, view, section)}
        className="tui-place-link"
        aria-current={!currentId ? "page" : undefined}
      >
        <span>All collections</span>
      </Link>
      {places.length === 0 ? (
        <p className="tui-empty">No collections yet.</p>
      ) : (
        <ul className="tui-place-list">
          {places.map((node) => (
            <li key={node.portfolio.id} style={{ ["--depth" as string]: node.depth }}>
              <Link
                href={placeHref(node.portfolio.id, view, section)}
                className="tui-place-link"
                aria-current={currentId === node.portfolio.id ? "page" : undefined}
              >
                <span className="tui-place-link-name">{node.portfolio.name}</span>
                <span className="tui-place-link-meta">
                  {roleLabel(node.role)} · {node.count} · {formatMoney(node.value, { compact: true })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Button className="tui-text-btn tui-place-new" aria-label="New collection" onClick={() => onCreate("portfolio", null)}>
        New collection
      </Button>
    </nav>
  )
}
