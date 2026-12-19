import type { Item } from "@/lib/types"
import { HoloCard, SealedBox } from "../item-visuals"
import { Slab3D } from "../slab-3d"

export function Holding({ item, compact = false }: { item: Item; compact?: boolean }) {
  if (item.kind === "graded") return <Slab3D item={item} compact={compact} />
  if (item.kind === "sealed") return <SealedBox item={item} />
  return <HoloCard item={item} />
}
