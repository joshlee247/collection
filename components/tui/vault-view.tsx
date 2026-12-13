"use client"

import { Button } from "@ui-sdk/react/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { purchaseDate, purchaseMoveName } from "@/components/purchase-list"
import { formatMoney } from "@/lib/format"
import type { LocatedItem } from "@/lib/queries"
import type { Purchase } from "@/lib/types"
import { followsMarket } from "@/lib/pricing"
import {
  figuresOf,
  formatMultiple,
  formatPercent,
  formatSignedMoney,
  LEDGER_FILTERS,
  paceColor,
  paceOf,
  plotSeries,
  setColor,
  toBraille,
  type LedgerFilter,
} from "@/lib/tui"
import { CheckIcon } from "lucide-react"
import { Holding } from "./holding"

export function VaultView({
  rows,
  query,
  onQuery,
  filter,
  onFilter,
  selectedId,
  onSelect,
  includeNested,
  onIncludeNested,
  onEdit,
  onSale,
  onInspect,
  onRemove,
  onMove,
  onMovePurchase,
  selecting,
  checked,
  onSelectingChange,
  onCheckedChange,
  onClear,
  empty,
}: {
  rows: LocatedItem[]
  query: string
  onQuery: (value: string) => void
  filter: LedgerFilter
  onFilter: (value: LedgerFilter) => void
  selectedId: string | null
  onSelect: (id: string | null) => void
  includeNested: boolean | null
  onIncludeNested: (value: boolean) => void
  onEdit: (item: LocatedItem) => void
  onSale: (item: LocatedItem) => void
  onInspect: (item: LocatedItem) => void
  onRemove: (item: LocatedItem) => void
  onMove: (items: LocatedItem[]) => void
  onMovePurchase: (item: LocatedItem, purchase: Purchase) => void
  selecting: boolean
  checked: string[]
  onSelectingChange: (value: boolean) => void
  onCheckedChange: (id: string, checked: boolean) => void
  onClear: () => void
  empty: "none" | "filtered" | null
}) {
  const selected = rows.find((item) => item.id === selectedId) ?? null
  const sum = rows.reduce((total, item) => total + figuresOf(item).value, 0)

  return (
    <div className="tui-vault">
      <div className="tui-ledger">
        <div className="tui-toolbar">
          <Field className="tui-filter">
            <FieldLabel className="sr-only">Filter ledger</FieldLabel>
            <Input
              data-tui-filter=""
              value={query}
              onValueChange={onQuery}
              placeholder="/ filter ledger"
            />
          </Field>
          <SegmentedControl
            aria-label="Ledger filter"
            value={filter}
            onValueChange={(value) => value && onFilter(value as LedgerFilter)}
          >
            <SegmentedControlIndicator />
            {LEDGER_FILTERS.map((value) => (
              <SegmentedControlItem key={value} value={value}>
                {value}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <p className="tui-count" aria-live="polite">
            {rows.length} rows · {formatMoney(sum)}
          </p>
          <Button
            className="tui-text-btn"
            aria-pressed={selecting}
            aria-label="Select items"
            onClick={() => onSelectingChange(!selecting)}
          >
            {selecting ? "selecting" : "select"}
          </Button>
          {includeNested !== null && (
            <Field className="tui-nested">
              <Switch checked={includeNested} onCheckedChange={onIncludeNested}>
                <SwitchThumb />
              </Switch>
              <FieldLabel>Include items in folders and bins</FieldLabel>
            </Field>
          )}
        </div>

        <div className="tui-ledger-grid tui-ledger-head" aria-hidden="true">
          <span>item</span>
          <span className="tui-col-set">set</span>
          <span>qty</span>
          <span>value</span>
          <span className="tui-col-opt">cost</span>
          <span>gain</span>
          <span className="tui-col-opt">×</span>
        </div>

        {selecting && checked.length > 0 && (
          <div className="tui-selection" role="toolbar" aria-label="Selected items">
            <span>{checked.length} selected</span>
            <Button className="tui-text-btn" aria-label="Move selected items" onClick={() => onMove(rows.filter((item) => checked.includes(item.id)))}>
              [m] move
            </Button>
            <Button className="tui-text-btn" aria-label="Clear selection" onClick={onClear}>
              [esc] clear
            </Button>
          </div>
        )}

        {empty === "none" ? (
          <p className="tui-empty">Nothing here yet.</p>
        ) : empty === "filtered" ? (
          <p className="tui-empty">No matches.</p>
        ) : selecting ? (
          <div className="tui-ledger-list" role="group" aria-label="Select ledger rows">
            {rows.map((item) => {
              const figures = figuresOf(item)
              return (
                <div key={item.id} className="tui-ledger-grid tui-row">
                  <span className="tui-name">
                    <Checkbox
                      checked={checked.includes(item.id)}
                      onCheckedChange={(value) => onCheckedChange(item.id, value === true)}
                      aria-label={`Select ${item.name}`}
                    >
                      <CheckboxIndicator>
                        <CheckIcon aria-hidden="true" />
                      </CheckboxIndicator>
                    </Checkbox>
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="tui-col-set truncate">{item.set || "—"}</span>
                  <span className="tui-col-qty">{item.quantity}</span>
                  <span>{formatMoney(figures.value)}</span>
                  <span className="tui-col-opt">{figures.cost === null ? "—" : formatMoney(figures.cost)}</span>
                  <span className="tui-gain-cell">{formatPercent(figures.percent)}</span>
                  <span className="tui-col-opt">{formatMultiple(figures.multiple)}</span>
                </div>
              )
            })}
          </div>
        ) : (
          <Listbox
            aria-label="Vault ledger"
            value={selected?.id ?? null}
            onValueChange={onSelect}
            className="tui-ledger-list"
          >
            {rows.map((item) => {
              const figures = figuresOf(item)
              const pace = paceOf(figures.percent)
              return (
                <ListboxItem
                  key={item.id}
                  value={item.id}
                  className="tui-ledger-grid tui-row"
                  style={{
                    ["--set" as string]: setColor(item.set || "(no set)"),
                    ["--dot" as string]: paceColor(pace),
                    ["--gain" as string]: figures.gain !== null && figures.gain < 0 ? "#ff5d5d" : "#3dd68c",
                  }}
                  onDoubleClick={() => onInspect(item)}
                  // On a phone the inspect pane is far below the list, so a tap opens the card.
                  onClick={() => {
                    if (window.matchMedia("(max-width: 720px)").matches) onInspect(item)
                  }}
                >
                  <span className="tui-name">
                    <i className="tui-dot" />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="tui-set tui-col-set truncate">{item.set || "—"}</span>
                  <span className="tui-col-qty">{item.quantity}</span>
                  <span>{formatMoney(figures.value)}</span>
                  <span className="tui-col-opt">{figures.cost === null ? "—" : formatMoney(figures.cost)}</span>
                  <span className="tui-gain-cell">{formatPercent(figures.percent)}</span>
                  <span className="tui-col-opt">{formatMultiple(figures.multiple)}</span>
                </ListboxItem>
              )
            })}
          </Listbox>
        )}
      </div>

      <InspectPane item={selected} onEdit={onEdit} onSale={onSale} onInspect={onInspect} onRemove={onRemove} onMove={onMove} onMovePurchase={onMovePurchase} />
    </div>
  )
}

function InspectPane({
  item,
  onEdit,
  onSale,
  onInspect,
  onRemove,
  onMove,
  onMovePurchase,
}: {
  item: LocatedItem | null
  onEdit: (item: LocatedItem) => void
  onSale: (item: LocatedItem) => void
  onInspect: (item: LocatedItem) => void
  onRemove: (item: LocatedItem) => void
  onMove: (items: LocatedItem[]) => void
  onMovePurchase: (item: LocatedItem, purchase: Purchase) => void
}) {
  return (
    <aside className="tui-panel tui-inspect" aria-label="Inspect">
      <header className="tui-panel-head">
        <h2>inspect</h2>
        <span className="tui-dim">{item ? item.kind : "—"}</span>
      </header>
      {item ? <InspectBody item={item} onEdit={onEdit} onSale={onSale} onInspect={onInspect} onRemove={onRemove} onMove={onMove} onMovePurchase={onMovePurchase} /> : <p className="tui-empty">Select a row.</p>}
    </aside>
  )
}

function InspectBody({
  item,
  onEdit,
  onSale,
  onInspect,
  onRemove,
  onMove,
  onMovePurchase,
}: {
  item: LocatedItem
  onEdit: (item: LocatedItem) => void
  onSale: (item: LocatedItem) => void
  onInspect: (item: LocatedItem) => void
  onRemove: (item: LocatedItem) => void
  onMove: (items: LocatedItem[]) => void
  onMovePurchase: (item: LocatedItem, purchase: Purchase) => void
}) {
  const figures = figuresOf(item)
  const pace = paceOf(figures.percent)
  const tags = [
    item.set,
    pace,
    `×${item.quantity}`,
    item.kind === "graded" ? [item.grader, item.grade].filter(Boolean).join(" ") : item.sealedType,
  ].filter(Boolean)

  return (
    <>
      <div className="tui-stage tui-stage-inspect">
        <Holding item={item} compact={item.kind === "graded"} />
      </div>
      <div className="tui-inspect-name">
        <h3>{item.name}</h3>
        <div className="tui-tags">
          {tags.map((tag, index) => (
            <span
              key={`${index}-${tag}`}
              className={tag === item.set ? "tui-tag tui-tag-set" : "tui-tag"}
              style={tag === item.set ? { color: setColor(item.set) } : undefined}
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
      <p className="tui-inspect-price">{formatMoney(figures.value)}</p>
      <p className={figures.gain !== null && figures.gain < 0 ? "tui-loss" : "tui-gain"}>
        {figures.gain === null ? "—" : `${formatSignedMoney(figures.gain)} ${formatPercent(figures.percent)}`}
      </p>
      <Trend item={item} />
      <dl className="tui-details">
        <div>
          <dt>quantity</dt>
          <dd>×{item.quantity}</dd>
        </div>
        <div>
          <dt>cost</dt>
          <dd>{item.purchasePrice === null ? "—" : formatMoney(item.purchasePrice)}</dd>
        </div>
        <div>
          <dt>cost basis</dt>
          <dd>{figures.cost === null ? "—" : formatMoney(figures.cost)}</dd>
        </div>
        <div>
          <dt>unrealized p/l</dt>
          <dd>{figures.gain === null ? "—" : formatSignedMoney(figures.gain)}</dd>
        </div>
        <div>
          <dt>collection</dt>
          <dd>{item.location || "collection"}</dd>
        </div>
        <div>
          <dt>price source</dt>
          <dd>{followsMarket(item) ? "tcgplayer market" : "manual"}</dd>
        </div>
      </dl>
      {item.purchases.length > 0 && (
        <div className="tui-lots">
          <h3>purchases</h3>
          <ul aria-label={`Purchases of ${item.name}`}>
            {item.purchases.map((purchase) => (
              <li key={purchase.id} className="tui-lot">
                <span className="tui-lot-meta">
                  <span>{purchaseDate(purchase.date)}</span>
                  <span className="tui-dim">
                    {" "}
                    ×{purchase.quantity} · {purchase.price === null ? "no price" : formatMoney(purchase.price)}
                    {purchase.note ? ` · ${purchase.note}` : ""}
                  </span>
                </span>
                <Button
                  className="tui-text-btn"
                  aria-label={purchaseMoveName(item.name, purchase, item.purchases)}
                  onClick={() => onMovePurchase(item, purchase)}
                >
                  [move]
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="tui-inspect-actions">
        <Button className="tui-text-btn" aria-label={`Move ${item.name}`} onClick={() => onMove([item])}>
          [m] move
        </Button>
        <Button className="tui-text-btn" aria-label={`Edit ${item.name}`} onClick={() => onEdit(item)}>
          [e] edit
        </Button>
        <Button className="tui-text-btn" aria-label={`Log sale of ${item.name}`} onClick={() => onSale(item)}>
          [s] log sale
        </Button>
        <Button className="tui-text-btn" aria-label={`Inspect ${item.name}`} onClick={() => onInspect(item)}>
          [enter] inspect
        </Button>
        <Button
          className="tui-text-btn"
          aria-label={`Remove ${item.name}`}
          data-agent-confirm={`Removes ${item.name} from your collection`}
          onClick={() => onRemove(item)}
        >
          remove
        </Button>
      </div>
    </>
  )
}

function Trend({ item }: { item: LocatedItem }) {
  const history = item.priceHistory
  const values = history.length > 0 ? history.slice(-90).map((point) => point.market) : []
  return (
    <div className="tui-trend">
      <div className="tui-panel-head">
        <span>trend.90d</span>
        <span className="tui-dim">{values.length > 1 ? `${values.length}d` : "—"}</span>
      </div>
      {values.length > 1 ? (
        <pre className="tui-spark" aria-label={`90 day market trend for ${item.name}`}>
          {toBraille(plotSeries(values, 48, 12, Math.min(...values), Math.max(...values), "area"))}
        </pre>
      ) : (
        <p className="tui-empty">No price history yet.</p>
      )}
    </div>
  )
}
