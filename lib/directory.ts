import { childrenOf, itemsWithin, totalsOf } from "./collection"
import type { Collection, Portfolio } from "./types"

export type PlaceRole = "portfolio" | "folder" | "bin" | "binder"

export function placeRole(depth: number, childCount: number, binder = false): PlaceRole {
  if (binder) return "binder"
  if (depth === 0) return "portfolio"
  if (childCount > 0) return "folder"
  return "bin"
}

export function roleLabel(role: PlaceRole) {
  return role === "portfolio" ? "collection" : role
}

export function countPlaces(node: DirectoryNode): { folders: number; bins: number; binders: number } {
  return node.children.reduce(
    (sum, child) => {
      const nested = countPlaces(child)
      return {
        folders: sum.folders + (child.role === "folder" ? 1 : 0) + nested.folders,
        bins: sum.bins + (child.role === "bin" ? 1 : 0) + nested.bins,
        binders: sum.binders + (child.role === "binder" ? 1 : 0) + nested.binders,
      }
    },
    { folders: 0, bins: 0, binders: 0 },
  )
}

export type DirectoryNode = {
  portfolio: Portfolio
  depth: number
  role: PlaceRole
  count: number
  value: number
  path: string
  children: DirectoryNode[]
}

export function directoryOf(collection: Collection): DirectoryNode[] {
  const walk = (parentId: string | null, depth: number, trail: string[]): DirectoryNode[] =>
    childrenOf(collection, parentId).map((portfolio) => {
      const children = walk(portfolio.id, depth + 1, [...trail, portfolio.name])
      const totals = totalsOf(itemsWithin(collection, portfolio.id, { deep: true }))
      return {
        portfolio,
        depth,
        role: placeRole(depth, children.length, Boolean(portfolio.binder)),
        count: totals.count,
        value: totals.value,
        path: [...trail, portfolio.name].join(" / "),
        children,
      }
    })
  return walk(null, 0, [])
}

export function flattenDirectory(nodes: DirectoryNode[]): DirectoryNode[] {
  return nodes.flatMap((node) => [node, ...flattenDirectory(node.children)])
}

export function bindersWithin(nodes: DirectoryNode[]): DirectoryNode[] {
  return nodes.flatMap((node) => (node.role === "binder" ? [node] : bindersWithin(node.children)))
}

export function findDirectoryNode(nodes: DirectoryNode[], id: string): DirectoryNode | null {
  for (const node of nodes) {
    if (node.portfolio.id === id) return node
    const found = findDirectoryNode(node.children, id)
    if (found) return found
  }
  return null
}
