import { compactMoney, formatMoney } from "@/lib/format"
import type { Item } from "@/lib/types"
import { erasOf, formatPercent, setsOf } from "@/lib/tui"
import { BlockBar } from "./blocks"

export function SetsView({ items }: { items: Item[] }) {
  const sets = setsOf(items)
  const eras = erasOf(sets)
  const maxQty = Math.max(...sets.map((set) => set.quantity), 1)
  const maxValue = Math.max(...sets.map((set) => set.value), 1)
  const cards = sets.slice(0, 6)

  return (
    <div className="tui-sets">
      <section className="tui-panel" aria-labelledby="expansions">
        <header className="tui-panel-head">
          <h2 id="expansions">expansions</h2>
          <span className="tui-dim">
            {sets.length} sets · {sets.reduce((sum, set) => sum + set.quantity, 0)} items
          </span>
        </header>
        {sets.length === 0 ? (
          <p className="tui-empty">No sets yet.</p>
        ) : (
          <div className="tui-exp">
            <div className="tui-exp-row tui-exp-head" aria-hidden="true">
              <span>#</span>
              <span>set</span>
              <span>qty</span>
              <span>weight</span>
              <span>value</span>
              <span>gain</span>
            </div>
            {sets.map((set, index) => (
              <div key={set.name} className="tui-exp-row">
                <span className="tui-dim">{String(index + 1).padStart(2, "0")}</span>
                <span className="tui-name">
                  <i className="tui-dot" style={{ background: set.color }} />
                  <span className="min-w-0 truncate">{set.name}</span>
                </span>
                <span>{set.quantity}</span>
                <BlockBar ratio={set.quantity / maxQty} color={set.color} width={12} />
                <span>{formatMoney(set.value, { compact: true })}</span>
                <span className={set.percent !== null && set.percent < 0 ? "tui-loss" : "tui-gain"}>
                  {formatPercent(set.percent)}
                </span>
              </div>
            ))}
          </div>
        )}
        {eras.length > 0 && (
          <p className="tui-eras">
            <span className="tui-dim">eras</span>
            {eras.map((era) => (
              <span key={era.era}>
                {era.era} {compactMoney(era.value)}
              </span>
            ))}
          </p>
        )}
      </section>

      <div className="tui-set-cards">
        {cards.map((set) => (
          <article key={set.name} className="tui-set-card" style={{ borderColor: set.color }}>
            <div className="tui-thumbs">
              {set.images.length === 0 ? (
                <span className="tui-thumb-empty" style={{ color: set.color }}>
                  {set.name.slice(0, 1)}
                </span>
              ) : (
                set.images.map((image) => (
                  <span key={image.id} className="tui-thumb" style={{ backgroundImage: `url("${image.url}")` }} />
                ))
              )}
            </div>
            <header>
              <h3 style={{ color: set.color }}>{set.name}</h3>
              <span className={set.percent !== null && set.percent < 0 ? "tui-loss" : "tui-gain"}>
                {formatPercent(set.percent)}
              </span>
            </header>
            <p className="tui-set-value">{formatMoney(set.value)}</p>
            <BlockBar ratio={set.value / maxValue} color={set.color} width={18} />
            <footer>
              <span>
                {set.quantity} {set.quantity === 1 ? "item" : "items"} · {set.skus} {set.skus === 1 ? "sku" : "skus"}
              </span>
              <span className="tui-dim">paid {formatMoney(set.cost, { compact: true })}</span>
            </footer>
          </article>
        ))}
      </div>
    </div>
  )
}
