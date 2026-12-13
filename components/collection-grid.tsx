"use client"

import { confirm } from "@ui-sdk/react/alert-dialog"
import { Button } from "@ui-sdk/react/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { toast } from "@ui-sdk/react/toast"
import { CheckIcon, LayoutGridIcon, ListChecksIcon, ListIcon, MinusIcon, SearchIcon, Trash2Icon } from "lucide-react"
import { deleteItems, undoDeleteItems } from "@/app/actions"
import { useMemo, useState, useTransition } from "react"
import { formatCount, formatMoney, unitValue } from "@/lib/format"
import { followsMarket } from "@/lib/pricing"
import type { LocatedItem } from "@/lib/queries"
import { ITEM_KINDS, type ItemKind } from "@/lib/types"
import { Change } from "./card"
import { useDialogs } from "./dialogs-context"
import { ItemRow, PaidLine } from "./item-row"
import { ItemVisual } from "./item-visuals"

type Tab = "all" | ItemKind
type View = "grid" | "list"

const TAB_LABELS: Record<Tab, string> = {
  all: "All",
  card: "Raw",
  graded: "Graded",
  sealed: "Sealed",
}

const SECTION_LABELS: Record<ItemKind, string> = {
  graded: "Slabs",
  card: "Cards",
  sealed: "Sealed",
}

function Tile({ item }: { item: LocatedItem }) {
  const { viewer } = useDialogs()
  const total = unitValue(item) * item.quantity
  const change =
    item.purchasePrice && item.marketValue !== null
      ? ((item.marketValue - item.purchasePrice) / item.purchasePrice) * 100
      : null
  return (
    <Button
      onClick={() => viewer.open({ payload: { itemId: item.id } })}
      data-variant="bare"
      aria-label={`View ${item.name}`}
      className="group/tile"
    >
      <ItemVisual item={item} />
      <span className="flex flex-col gap-0.5 px-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-medium">{item.name}</span>
          {item.quantity > 1 && (
            <span className="shrink-0 text-xs text-muted-fg tabular-nums">×{item.quantity}</span>
          )}
        </span>
        <span className="flex items-baseline justify-between gap-2 text-sm">
          <span className="flex items-center gap-1.5 font-semibold tabular-nums">
            {followsMarket(item) && (
              <span className="size-1.5 rounded-full bg-gain" title="Live TCGplayer price">
                <span className="sr-only">Live price,</span>
              </span>
            )}
            {formatMoney(total)}
          </span>
          <Change percent={change} className="text-xs" />
        </span>
        <PaidLine item={item} className="text-xs text-muted-fg" />
      </span>
    </Button>
  )
}

const GRID: Record<ItemKind, string> = {
  graded: "grid grid-flow-col auto-cols-[14rem] gap-8 overflow-x-auto pb-4 sm:auto-cols-[16rem] lg:auto-cols-[18rem]",
  card: "grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:gap-x-10 lg:grid-cols-4",
  sealed: "grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:gap-x-10 lg:grid-cols-4",
}

export function CollectionGrid({
  items,
  defaultView = "grid",
  label,
}: {
  items: LocatedItem[]
  defaultView?: View
  label: string
}) {
  const [tab, setTab] = useState<Tab>("all")
  const [view, setView] = useState<View>(defaultView)
  const [query, setQuery] = useState("")
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [deleting, startDelete] = useTransition()

  const rows = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return items.filter((item) => {
      if (tab !== "all" && item.kind !== tab) return false
      const text = [item.name, item.set, item.number, item.location, item.grader, item.grade, item.sealedType, item.certNumber]
        .join(" ")
        .toLowerCase()
      return words.every((word) => text.includes(word))
    })
  }, [items, tab, query])

  // Only what's shown can be deleted: a filter or search hides the rest of the selection.
  const chosen = rows.filter((item) => selected.includes(item.id))
  const allChecked = chosen.length === 0 ? false : chosen.length === rows.length ? true : "indeterminate"

  function startSelecting() {
    setSelecting(true)
    setView("list")
  }

  function stopSelecting() {
    setSelecting(false)
    setSelected([])
  }

  function toggle(id: string, checked: boolean) {
    setSelected((current) => (checked ? [...current, id] : current.filter((other) => other !== id)))
  }

  async function removeChosen() {
    const doomed = chosen
    if (doomed.length === 0) return
    const copies = doomed.reduce((sum, item) => sum + item.quantity, 0)
    const names = doomed.slice(0, 3).map((item) => item.name)
    const more = doomed.length > 3 ? ` and ${doomed.length - 3} more` : ""
    const agreed = await confirm({
      title: `Delete ${formatCount(doomed.length, "item")}?`,
      description: `${names.join(", ")}${more}${copies > doomed.length ? ` (${copies} in all)` : ""} will be removed from your collection.`,
      confirmLabel: `Delete ${formatCount(doomed.length, "item")}`,
      cancelLabel: "Keep them",
    })
    if (!agreed) return
    startDelete(async () => {
      const result = await deleteItems(doomed.map((item) => item.id))
      if (!result.ok) {
        toast.error("Couldn't delete them", { description: result.error })
        return
      }
      stopSelecting()
      toast(`Deleted ${formatCount(result.data.length, "item")}`, {
        duration: 10000,
        action: {
          label: "Undo",
          onAction: async () => {
            const undo = await undoDeleteItems(result.data)
            if (!undo.ok) toast.error("Couldn't undo", { description: undo.error })
          },
        },
      })
    })
  }

  const groups = (["graded", "card", "sealed"] as ItemKind[])
    .map((kind) => ({ kind, items: rows.filter((item) => item.kind === kind) }))
    .filter((group) => group.items.length > 0)

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => value && setTab(value as Tab)}
      className="flex flex-col gap-8"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <TabsList aria-label="Show" className="w-fit max-w-full overflow-x-auto">
          {(["all", ...ITEM_KINDS] as Tab[]).map((value) => (
            <TabsTab key={value} value={value}>
              {TAB_LABELS[value]}
            </TabsTab>
          ))}
        </TabsList>
        <div className="flex items-center gap-2">
          <InputGroup className="pill min-w-0 flex-1 md:w-64 md:flex-none">
            <SearchIcon aria-hidden="true" className="ms-2.5 text-muted-fg" />
            <Input
              type="search"
              aria-label="Search collection"
              placeholder="Search"
              value={query}
              onValueChange={setQuery}
            />
            <InputClear aria-label="Clear search" />
          </InputGroup>
          <SegmentedControl
            aria-label="Layout"
            value={view}
            onValueChange={(value) => {
              if (!value) return
              setView(value as View)
              if (value === "grid") stopSelecting()
            }}
          >
            <SegmentedControlIndicator />
            <SegmentedControlItem value="grid">
              <LayoutGridIcon aria-hidden="true" className="size-4" />
              <span className="sr-only">Grid</span>
            </SegmentedControlItem>
            <SegmentedControlItem value="list">
              <ListIcon aria-hidden="true" className="size-4" />
              <span className="sr-only">List</span>
            </SegmentedControlItem>
          </SegmentedControl>
          {items.length > 0 &&
            (selecting ? (
              <Button onClick={stopSelecting}>Done</Button>
            ) : (
              <Button onClick={startSelecting}>
                <ListChecksIcon aria-hidden="true" />
                Select
              </Button>
            ))}
        </div>
      </div>

      {(["all", ...ITEM_KINDS] as Tab[]).map((value) => (
        <TabsPanel key={value} value={value} className="outline-none">
          {value === tab &&
            (rows.length === 0 ? (
              <p className="m-0 py-16 text-center text-sm text-muted-fg">
                {items.length === 0 ? "Nothing here yet." : "No matches."}
              </p>
            ) : view === "list" ? (
              <div className="flex flex-col gap-2">
                {selecting && (
                  <div
                    role="toolbar"
                    aria-label="Selected items"
                    className="sticky top-14 z-20 -mx-2 flex items-center gap-3 rounded-xl border border-line bg-surface/95 px-3 py-2 backdrop-blur"
                  >
                    <Checkbox
                      checked={allChecked}
                      onCheckedChange={(checked) => setSelected(checked === true ? rows.map((item) => item.id) : [])}
                      aria-label={`Select all ${formatCount(rows.length, "item")} shown`}
                    >
                      <CheckboxIndicator>
                        {allChecked === "indeterminate" ? <MinusIcon aria-hidden="true" /> : <CheckIcon aria-hidden="true" />}
                      </CheckboxIndicator>
                    </Checkbox>
                    <span aria-live="polite" className="text-sm text-muted-fg tabular-nums">
                      {chosen.length ? `${chosen.length} selected` : "Select items to delete"}
                    </span>
                    <Button
                      data-variant="danger"
                      className="ms-auto"
                      disabled={chosen.length === 0 || deleting}
                      onClick={removeChosen}
                      data-agent-confirm="Deletes the selected items from your collection"
                    >
                      <Trash2Icon aria-hidden="true" />
                      {deleting ? "Deleting…" : "Delete"}
                    </Button>
                  </div>
                )}
                <ul aria-label={label} className="m-0 list-none p-0">
                  {rows.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      select={
                        selecting
                          ? { checked: selected.includes(item.id), onCheckedChange: (checked) => toggle(item.id, checked) }
                          : undefined
                      }
                    />
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex flex-col gap-12">
                {groups.map((group) => (
                  <section key={group.kind} aria-label={`${SECTION_LABELS[group.kind]} in ${label}`} className="flex flex-col gap-5">
                    {tab === "all" && (
                      <h3 className="m-0 text-xs font-medium tracking-[0.18em] text-muted-fg uppercase">
                        {SECTION_LABELS[group.kind]} · {group.items.length}
                      </h3>
                    )}
                    <div className={GRID[group.kind]}>
                      {group.items.map((item) => (
                        <Tile key={item.id} item={item} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ))}
        </TabsPanel>
      ))}
    </Tabs>
  )
}
