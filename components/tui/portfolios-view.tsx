"use client"

import { Button } from "@ui-sdk/react/button"
import { Tree, TreeGroup, TreeItem, TreeItemLabel } from "@ui-sdk/react/tree"
import Link from "next/link"
import { bindersWithin, roleLabel, type DirectoryNode, type PlaceRole } from "@/lib/directory"
import { Bookcase } from "./bookcase"
import { formatMoney } from "@/lib/format"

export function PortfoliosView({
  directory,
  currentId,
  onQr,
  onCreate,
  embedded = false,
}: {
  directory: DirectoryNode[]
  currentId?: string
  onQr: (node: DirectoryNode) => void
  onCreate: (place: PlaceRole, parentId: string | null) => void
  embedded?: boolean
}) {
  const branches = branchIds(directory)
  return (
    <section className="tui-panel tui-places" aria-labelledby={embedded ? "inside-heading" : "collections-heading"}>
      <header className="tui-panel-head">
        <div>
          <h2 id={embedded ? "inside-heading" : "collections-heading"}>{embedded ? "Inside this place" : "Places"}</h2>
          <p className="tui-dim">Open a collection, folder, bin, or binder. QR labels stick on every place.</p>
        </div>
        {!embedded && (
          <Button className="tui-text-btn" aria-label="New collection" onClick={() => onCreate("portfolio", null)}>
            New collection
          </Button>
        )}
      </header>
      {!embedded && <Bookcase binders={bindersWithin(directory)} />}
      {directory.length === 0 ? (
        <p className="tui-empty">No collections yet. Make one for each closet, shelf, or case.</p>
      ) : (
        <Tree aria-label="Collections" defaultExpanded={branches} current={currentId ?? null}>
          <Rows nodes={directory} prefix="" onQr={onQr} onCreate={onCreate} />
        </Tree>
      )}
    </section>
  )
}

function Rows({
  nodes,
  prefix,
  onQr,
  onCreate,
}: {
  nodes: DirectoryNode[]
  prefix: string
  onQr: (node: DirectoryNode) => void
  onCreate: (place: PlaceRole, parentId: string | null) => void
}) {
  return nodes.map((node, index) => {
    const last = index === nodes.length - 1
    const guide = node.depth === 0 ? "" : `${prefix}${last ? "└─ " : "├─ "}`
    const next = node.depth === 0 ? "" : `${prefix}${last ? "   " : "│  "}`
    const name = node.portfolio.name
    return (
      <TreeItem key={node.portfolio.id} value={node.portfolio.id}>
        <TreeItemLabel className="tui-tree-row">
          <span className="tui-tree-guide">{guide}</span>
          <Link href={`/p/${node.portfolio.id}`} className="tui-tree-name truncate">
            {name}
          </Link>
          <span className="tui-dim tui-tree-role">{roleLabel(node.role)}</span>
          <span className="tui-tree-count">{node.count}</span>
          <span className="tui-tree-value">{formatMoney(node.value, { compact: true })}</span>
          <span className="tui-tree-actions">
            <Button className="tui-text-btn" aria-label={`QR code for ${name}`} onClick={() => onQr(node)}>
              QR code
            </Button>
            <Button
              className="tui-text-btn"
              aria-label={`Print label for ${name}`}
              render={<Link href={`/p/${node.portfolio.id}/label`} />}
            >
              Print label
            </Button>
            {node.role !== "bin" && node.role !== "binder" && (
              <>
                <Button
                  className="tui-text-btn"
                  aria-label={`New folder inside ${name}`}
                  onClick={() => onCreate("folder", node.portfolio.id)}
                >
                  New folder
                </Button>
                <Button
                  className="tui-text-btn"
                  aria-label={`New binder inside ${name}`}
                  onClick={() => onCreate("binder", node.portfolio.id)}
                >
                  New binder
                </Button>
              </>
            )}
            {node.role !== "binder" && (
              <Button
                className="tui-text-btn"
                aria-label={`New bin inside ${name}`}
                onClick={() => onCreate("bin", node.portfolio.id)}
              >
                New bin
              </Button>
            )}
          </span>
        </TreeItemLabel>
        {node.children.length > 0 && (
          <TreeGroup>
            <Rows nodes={node.children} prefix={next} onQr={onQr} onCreate={onCreate} />
          </TreeGroup>
        )}
      </TreeItem>
    )
  })
}

function branchIds(nodes: DirectoryNode[]): string[] {
  return nodes.flatMap((node) => (node.children.length > 0 ? [node.portfolio.id, ...branchIds(node.children)] : []))
}
