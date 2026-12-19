"use client"

import { confirm } from "@ui-sdk/react/alert-dialog"
import { Button } from "@ui-sdk/react/button"
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog"
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu"
import { useShortcut } from "@ui-sdk/react/shortcuts"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { toast } from "@ui-sdk/react/toast"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { deletePortfolio, refreshPrices } from "@/app/actions"
import { totalsOf } from "@/lib/collection"
import { bindersWithin, countPlaces, findDirectoryNode, flattenDirectory, type DirectoryNode, type PlaceRole } from "@/lib/directory"
import { formatCount, formatMoney } from "@/lib/format"
import { performanceSeries } from "@/lib/performance"
import { isStale, today } from "@/lib/pricing"
import type { LocatedItem, PricingState } from "@/lib/queries"
import type { Portfolio, PortfolioSummary, Purchase } from "@/lib/types"
import { filterLedger, inSection, ledgerCsv, sectionFrom, VIEW_LABELS, VIEWS, viewQuery, type LedgerFilter, type Section, type ViewId } from "@/lib/tui"
import { CardViewer } from "../card-viewer"
import { useDialogs } from "../dialogs-context"
import { removeWithUndo } from "../item-row"
import { QrDialog } from "../qr-dialog"
import { CommandPalette } from "./command-palette"
import { Overview } from "./overview"
import { PortfoliosView } from "./portfolios-view"
import { MoveDialog } from "./move-dialog"
import { SaleDialog } from "./sale-dialog"
import { SetsView } from "./sets-view"
import { BinderView } from "./binder-view"
import { BinderReaderContext, Bookcase, type BinderReader } from "./bookcase"
import { GridView } from "./grid-view"
import { PlaceNav } from "./place-nav"
import { SectionBar } from "./section-bar"
import { VaultView } from "./vault-view"

export type TerminalPortfolio = {
  portfolio: Portfolio
  trail: Portfolio[]
  children: PortfolioSummary[]
  nestedIds: string[]
  path: string
}

function ago(iso: string, now: number) {
  const minutes = Math.round((now - Date.parse(iso)) / 60000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

function rememberView(value: ViewId) {
  const url = new URL(window.location.href)
  const query = viewQuery(value)
  if (!query) url.searchParams.delete("view")
  else url.searchParams.set("view", query)
  window.history.replaceState(null, "", `${url.pathname}${url.search}`)
}

// Remembered in the URL, so a refresh or a shared link keeps it, and for the session, so it
// follows you from one place to the next.
function rememberSection(value: Section) {
  const url = new URL(window.location.href)
  if (value === "all") url.searchParams.delete("kind")
  else url.searchParams.set("kind", value)
  window.history.replaceState(null, "", `${url.pathname}${url.search}`)
  try {
    window.sessionStorage.setItem("vault-section", value)
  } catch {}
}

function StatusBar({ pricing, value }: { pricing: PricingState; value: number }) {
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 60000)
    return () => clearInterval(timer)
  }, [])

  const fresh = pricing.refreshedAt && now !== null ? ago(pricing.refreshedAt, now) : null

  return (
    <footer className="tui-status">
      <span className="tui-live">
        <i className={pricing.linked > 0 ? "tui-dot tui-dot-live" : "tui-dot"} />
        live
      </span>
      <span className="tui-dim">
        tcgplayer{fresh ? ` · ${fresh}` : pricing.linked === 0 ? " · no linked prices" : ""}
      </span>
      <span className="tui-hints">
        <span className="tui-hint-wide">⌘K search</span>
        <span className="tui-hint-wide">A add</span>
      </span>
      <span className="tui-status-value">
        {formatMoney(value)}
      </span>
    </footer>
  )
}

export function TerminalApp({
  items,
  pricing,
  initialView,
  initialSection,
  crumb,
  scopeLabel,
  portfolio = null,
  directory = [],
  singles = [],
  customizeCover = false,
}: {
  items: LocatedItem[]
  pricing: PricingState
  initialView: ViewId
  initialSection?: Section
  crumb: string
  scopeLabel: string
  portfolio?: TerminalPortfolio | null
  directory?: DirectoryNode[]
  singles?: LocatedItem[]
  customizeCover?: boolean
}) {
  const dialogs = useDialogs()
  const router = useRouter()
  const [view, setView] = useState(initialView)
  const [section, setSection] = useState<Section>(initialSection ?? "all")
  const [includeNested, setIncludeNested] = useState(true)
  const [filter, setFilter] = useState<LedgerFilter>("all")
  const [query, setQuery] = useState("")
  const [picked, setPicked] = useState<string | null>(null)
  const [sale, setSale] = useState<LocatedItem | null>(null)
  const [qr, setQr] = useState<DirectoryNode | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [checked, setChecked] = useState<string[]>([])
  const [moving, setMoving] = useState<LocatedItem[]>([])
  const [movingPurchase, setMovingPurchase] = useState<Purchase | null>(null)
  const [placesOpen, setPlacesOpen] = useState(false)
  const started = useRef(false)

  const scopeNode = portfolio ? findDirectoryNode(directory, portfolio.portfolio.id) : null
  // A binder holds raw singles only, so it has nothing to split.
  const sectioned = scopeNode?.role !== "binder"
  const scoped = useMemo(() => {
    if (!portfolio || includeNested) return items
    return items.filter((item) => item.portfolioId === portfolio.portfolio.id)
  }, [items, includeNested, portfolio])
  const shown = useMemo(
    () => (sectioned ? scoped.filter((item) => inSection(item, section)) : scoped),
    [scoped, section, sectioned],
  )
  const totals = useMemo(() => totalsOf(shown), [shown])
  const series = useMemo(() => performanceSeries(shown, today()), [shown])
  const rows = useMemo(() => filterLedger(shown, filter, query), [shown, filter, query])
  const selected = rows.find((item) => item.id === picked) ?? rows[0] ?? null

  const bag = useRef({ view, selected, portfolio, checked, shown })

  // A binder picked on a shelf opens right there; its own page (/p/id) is still the QR target.
  const readBinder: BinderReader = (binderId, onBack, mode) => {
    const node = findDirectoryNode(directory, binderId)
    if (!node) return null
    return (
      <BinderView
        key={binderId}
        portfolio={node.portfolio}
        cards={items.filter((item) => item.portfolioId === binderId)}
        singles={singles}
        onInspect={(id) => dialogs.viewer.open({ payload: { itemId: id } })}
        onEdit={(item) => dialogs.item.open({ payload: { item } })}
        onMove={(chosen) => {
          setMovingPurchase(null)
          setMoving(chosen)
        }}
        onBack={onBack}
        opening={mode === "open"}
        stickers={mode === "stickers"}
      />
    )
  }

  // From a binder's own page, [bookcase] goes to the shelf it sits on, with it still pulled out.
  function backToShelf() {
    if (!portfolio) return
    const parent = portfolio.trail.at(-1)
    router.push(parent ? `/p/${parent.id}?binder=${portfolio.portfolio.id}` : `/?binder=${portfolio.portfolio.id}`)
  }

  async function refresh(automatic = false) {
    const result = await refreshPrices()
    if (!result.ok) {
      if (!automatic) toast.error("Prices not updated", { description: result.error })
      return
    }
    const { updated, failed } = result.data
    if (!automatic || failed) {
      toast(failed ? `Updated ${updated} prices, ${failed} couldn't be fetched` : `Updated ${updated} prices`, { id: "prices" })
    }
  }

  function chooseSection(value: Section) {
    setSection(value)
    setChecked([])
    rememberSection(value)
  }

  // Coming from another place with no ?kind= in the link, keep the section chosen there.
  useEffect(() => {
    if (initialSection !== undefined) return
    let saved: string | null = null
    try {
      saved = window.sessionStorage.getItem("vault-section")
    } catch {}
    const remembered = sectionFrom(saved ?? undefined)
    if (remembered !== "all") requestAnimationFrame(() => setSection(remembered))
  }, [initialSection])

  function chooseView(value: ViewId) {
    setView(value)
    rememberView(value)
  }

  function addItem() {
    const id = bag.current.portfolio?.portfolio.id
    const kind = section === "singles" ? "card" : section === "graded" ? "graded" : section === "sealed" ? "sealed" : undefined
    dialogs.item.open({ payload: { ...(id ? { portfolioId: id } : {}), ...(kind ? { kind } : {}) } })
  }

  function createPlace(place: PlaceRole, parentId: string | null) {
    dialogs.portfolio.open({ payload: { parentId, place } })
  }

  function newPortfolio() {
    const parent = bag.current.portfolio?.portfolio.id ?? null
    createPlace(parent ? "bin" : "portfolio", parent)
  }

  function focusFilter() {
    chooseView("vault")
    requestAnimationFrame(() => {
      const node = document.querySelector<HTMLElement>("[data-tui-filter]")
      const field = node instanceof HTMLInputElement ? node : node?.querySelector("input")
      field?.focus()
    })
  }

  function cycle(step: number) {
    const index = VIEWS.indexOf(bag.current.view)
    chooseView(VIEWS[(index + step + VIEWS.length) % VIEWS.length])
  }

  function openItem(id: string) {
    setPicked(id)
    chooseView("vault")
    dialogs.viewer.open({ payload: { itemId: id } })
  }

  function download() {
    const csv = ledgerCsv(filterLedger(shown, "all", ""))
    const blob = new Blob([csv], { type: "text/csv" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = "vault-ledger.csv"
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const actions = useRef({ addItem, refresh: () => refresh(false), newPortfolio, focusFilter, cycle, openItem })

  useEffect(() => {
    bag.current = { view, selected, portfolio, checked, shown }
    actions.current = { addItem, refresh: () => refresh(false), newPortfolio, focusFilter, cycle, openItem }
  })

  useShortcut("a", () => actions.current.addItem(), { description: "Add item" })
  useShortcut("r", () => actions.current.refresh(), { description: "Refresh prices" })
  useShortcut("n", () => actions.current.newPortfolio(), { description: "New collection" })
  useShortcut("/", () => actions.current.focusFilter(), { description: "Filter the ledger" })
  useShortcut("mod+arrowright", () => actions.current.cycle(1), { description: "Next view" })
  useShortcut("mod+arrowleft", () => actions.current.cycle(-1), { description: "Previous view" })
  useShortcut("e", () => {
    const item = bag.current.selected
    if (item) dialogs.item.open({ payload: { item } })
  }, { when: () => bag.current.view === "vault" && Boolean(bag.current.selected), description: "Edit the selected item" })
  useShortcut("m", () => {
    const { checked: ids, shown: rows, selected: current } = bag.current
    const chosen = rows.filter((item) => ids.includes(item.id))
    const target = chosen.length > 0 ? chosen : current ? [current] : []
    if (target.length > 0) {
      setMovingPurchase(null)
      setMoving(target)
    }
  }, { when: () => bag.current.view === "vault", description: "Move the selected items" })
  useShortcut("escape", () => {
    setChecked([])
    setSelecting(false)
  }, { when: () => bag.current.checked.length > 0, description: "Clear the selection" })
  useShortcut("s", () => {
    const item = bag.current.selected
    if (item) setSale(item)
  }, { when: () => bag.current.view === "vault" && Boolean(bag.current.selected), description: "Log a sale of the selected item" })
  useShortcut("enter", () => {
    const item = bag.current.selected
    if (item) dialogs.viewer.open({ payload: { itemId: item.id } })
  }, {
    when: () =>
      bag.current.view === "vault" &&
      Boolean(bag.current.selected) &&
      Boolean(document.activeElement?.closest("[data-slot=listbox]")),
    description: "Inspect the selected item",
  })

  useEffect(() => {
    if (started.current || pricing.linked === 0 || !isStale(pricing.refreshedAt, Date.now())) return
    started.current = true
    void refresh(true)
  }, [pricing.linked, pricing.refreshedAt])

  async function removePortfolio() {
    if (!portfolio) return
    const nestedCount = portfolio.nestedIds.length
    const agreed = await confirm({
      title: `Delete ${portfolio.portfolio.name}?`,
      description: `This deletes ${formatCount(totals.count, "item")}${
        nestedCount ? ` and ${formatCount(nestedCount, "nested place")}` : ""
      } inside it. Printed QR codes for it will stop working.`,
      confirmLabel: "Delete forever",
      cancelLabel: "Keep it",
    })
    if (!agreed) return
    const result = await deletePortfolio(portfolio.portfolio.id)
    if (!result.ok) {
      toast.error("Couldn't delete it", { description: result.error })
      return
    }
    toast(`Deleted ${portfolio.portfolio.name}`)
    router.push(result.data.parentId ? `/p/${result.data.parentId}` : "/")
  }

  return (
    <div className="tui-screen" data-tui-root="">
      <div className="tui-window">
        <Tabs
          value={view}
          onValueChange={(value) => {
            if (value && (VIEWS as readonly string[]).includes(value)) {
              chooseView(value as ViewId)
              const scroller = document.querySelector(".tui-body")
              if (scroller && typeof scroller.scrollTo === "function") scroller.scrollTo(0, 0)
            }
          }}
        >
          <header className="tui-titlebar">
            <span className="tui-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <p className="tui-here">{portfolio ? portfolio.portfolio.name : "All"}</p>
            <nav className="tui-brand" aria-label="Breadcrumb">
              <Link href="/">All collections</Link>
              {portfolio ? (
                <>
                  {portfolio.trail.map((entry) => (
                    <span key={entry.id}>
                      <span aria-hidden="true"> / </span>
                      <Link href={`/p/${entry.id}`}>{entry.name}</Link>
                    </span>
                  ))}
                  <span aria-hidden="true"> / </span>
                  <span>{portfolio.portfolio.name}</span>
                </>
              ) : crumb ? (
                <>
                  <span aria-hidden="true"> / </span>
                  <span>{crumb}</span>
                </>
              ) : null}
            </nav>
            <div className="tui-title-actions">
              <span className="tui-scope">
                {scopeLabel} · {totals.count.toLocaleString("en-US")} items
              </span>
              <Button className="tui-text-btn tui-places-btn" aria-label="Open places" onClick={() => setPlacesOpen(true)}>
                Places
              </Button>
              {portfolio && (
                <>
                  <Button
                    className="tui-text-btn tui-place-btn"
                    aria-label={`QR code for ${portfolio.portfolio.name}`}
                    onClick={() =>
                      setQr(
                        findDirectoryNode(directory, portfolio.portfolio.id) ?? {
                          portfolio: portfolio.portfolio,
                          depth: portfolio.trail.length,
                          role: portfolio.trail.length === 0 ? "portfolio" : "bin",
                          count: totals.count,
                          value: totals.value,
                          path: portfolio.path,
                          children: [],
                        },
                      )
                    }
                  >
                    QR code
                  </Button>
                  <Button
                    className="tui-text-btn tui-place-btn"
                    aria-label={`Print label for ${portfolio.portfolio.name}`}
                    render={<Link href={`/p/${portfolio.portfolio.id}/label`} />}
                  >
                    Print label
                  </Button>
                  <Menu
                    onAction={(action) => {
                      if (action === "edit") {
                        dialogs.portfolio.open({
                          payload: {
                            portfolio: portfolio.portfolio,
                            place: findDirectoryNode(directory, portfolio.portfolio.id)?.role,
                          },
                        })
                      }
                      if (action === "label") router.push(`/p/${portfolio.portfolio.id}/label`)
                      if (action === "qr") setQr(findDirectoryNode(directory, portfolio.portfolio.id) ?? null)
                      if (action === "folder" || action === "bin" || action === "binder") createPlace(action, portfolio.portfolio.id)
                      if (action === "delete") return removePortfolio()
                    }}
                  >
                    <MenuTrigger aria-label={`More actions for ${portfolio.portfolio.name}`} className="tui-quiet">
                      Organize
                    </MenuTrigger>
                    <MenuContent align="end">
                      <MenuItem value="edit">Edit this place</MenuItem>
                      <MenuItem value="qr">QR code</MenuItem>
                      <MenuItem value="label">Print QR label</MenuItem>
                      {scopeNode?.role !== "binder" && (
                        <>
                          <MenuItem value="folder">New folder</MenuItem>
                          <MenuItem value="bin">New bin</MenuItem>
                        </>
                      )}
                      {scopeNode?.role !== "bin" && scopeNode?.role !== "binder" && (
                        <MenuItem value="binder">New binder</MenuItem>
                      )}
                      <MenuSeparator />
                      <MenuItem value="delete" data-agent-confirm={`Deletes ${portfolio.portfolio.name} and everything in it`}>
                        Delete
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                </>
              )}
              {!portfolio && (
                <Button className="tui-text-btn tui-header-new" aria-label="New collection" onClick={() => createPlace("portfolio", null)}>
                  New collection
                </Button>
              )}
              <CommandPalette
                items={filterLedger(shown, "all", "")}
                places={flattenDirectory(directory)}
                onAdd={addItem}
                onRefresh={() => refresh(false)}
                onPortfolio={() => createPlace("portfolio", null)}
                onFolder={portfolio ? () => createPlace("folder", portfolio.portfolio.id) : undefined}
                onBin={portfolio && scopeNode?.role !== "binder" ? () => createPlace("bin", portfolio.portfolio.id) : undefined}
                onBinder={
                  portfolio && scopeNode && scopeNode.role !== "bin" && scopeNode.role !== "binder"
                    ? () => createPlace("binder", portfolio.portfolio.id)
                    : undefined
                }
                onQr={
                  portfolio
                    ? () =>
                        setQr(
                          findDirectoryNode(directory, portfolio.portfolio.id) ?? {
                            portfolio: portfolio.portfolio,
                            depth: portfolio.trail.length,
                            role: "bin",
                            count: totals.count,
                            value: totals.value,
                            path: portfolio.path,
                            children: [],
                          },
                        )
                    : undefined
                }
                onLabel={portfolio ? () => router.push(`/p/${portfolio.portfolio.id}/label`) : undefined}
                onOpenPlace={(id) => router.push(`/p/${id}`)}
                onMove={() => {
                  const { checked: ids, shown: rows, selected: current } = bag.current
                  const chosen = rows.filter((item) => ids.includes(item.id))
                  const target = chosen.length > 0 ? chosen : current ? [current] : []
                  if (target.length > 0) {
                    setMovingPurchase(null)
                    setMoving(target)
                  }
                }}
                onExport={download}
                onOpenItem={openItem}
              />
              <Button data-variant="solid" className="tui-add" aria-label="Add item" onClick={addItem}>
                + Add
              </Button>
            </div>
          </header>

          <div className="tui-shell">
            <aside className="tui-places-rail">
              <PlaceNav
                directory={directory}
                currentId={portfolio?.portfolio.id}
                view={view}
                section={section}
                onCreate={createPlace}
              />
            </aside>
            <div className="tui-main">
          {sectioned && <SectionBar items={scoped} section={section} onSection={chooseSection} />}
          <div className="tui-views">
            <p className="tui-toolbar-label">View</p>
            <TabsList aria-label="Views">
              <TabsTab value="overview">{VIEW_LABELS.overview}</TabsTab>
              <TabsTab value="vault">{VIEW_LABELS.vault}</TabsTab>
              <TabsTab value="grid">{VIEW_LABELS.grid}</TabsTab>
              <TabsTab value="binders">{VIEW_LABELS.binders}</TabsTab>
              <TabsTab value="sets">{VIEW_LABELS.sets}</TabsTab>
              <TabsTab value="collections">{VIEW_LABELS.collections}</TabsTab>
            </TabsList>
          </div>
          <BinderReaderContext.Provider value={readBinder}>
          <div className="tui-body">
            <TabsPanel value="overview">
              {scopeNode?.role === "binder" && portfolio ? (
                <BinderView
                  portfolio={portfolio.portfolio}
                  cards={shown}
                  singles={singles}
                  onInspect={(id) => dialogs.viewer.open({ payload: { itemId: id } })}
                  onEdit={(item) => dialogs.item.open({ payload: { item } })}
                  onMove={(chosen) => {
                    setMovingPurchase(null)
                    setMoving(chosen)
                  }}
                  onBack={backToShelf}
                  customize={customizeCover}
                />
              ) : (
              <Overview
                items={shown}
                totals={totals}
                series={series}
                nested={portfolio?.children ?? []}
                directory={directory}
                onBrowse={() => chooseView("collections")}
                onInspect={(id) => dialogs.viewer.open({ payload: { itemId: id } })}
                scopeName={portfolio?.portfolio.name}
                placeCounts={
                  portfolio
                    ? countPlaces(
                        scopeNode ?? {
                          portfolio: portfolio.portfolio,
                          depth: portfolio.trail.length,
                          role: portfolio.trail.length === 0 ? "portfolio" : "bin",
                          count: 0,
                          value: 0,
                          path: portfolio.path,
                          children: [],
                        },
                      )
                    : undefined
                }
                subtree={scopeNode ? [scopeNode] : undefined}
                onQr={setQr}
                onCreate={createPlace}
                onMove={(item) => {
                  setMovingPurchase(null)
                  setMoving([item])
                }}
              />
              )}
            </TabsPanel>
            <TabsPanel value="vault">
              <VaultView
                rows={rows}
                query={query}
                onQuery={setQuery}
                filter={filter}
                onFilter={setFilter}
                selectedId={selected?.id ?? null}
                onSelect={setPicked}
                includeNested={portfolio && portfolio.children.length > 0 ? includeNested : null}
                onIncludeNested={setIncludeNested}
                onEdit={(item) => dialogs.item.open({ payload: { item } })}
                onSale={setSale}
                onInspect={(item) => dialogs.viewer.open({ payload: { itemId: item.id } })}
                onRemove={(item) => removeWithUndo(item)}
                onMove={(items) => {
                  setMovingPurchase(null)
                  setMoving(items)
                }}
                onMovePurchase={(item, purchase) => {
                  setMovingPurchase(purchase)
                  setMoving([item])
                }}
                selecting={selecting}
                checked={checked}
                onSelectingChange={(value) => {
                  setSelecting(value)
                  if (!value) setChecked([])
                }}
                onCheckedChange={(id, on) => setChecked((current) => (on ? [...current, id] : current.filter((entry) => entry !== id)))}
                onClear={() => {
                  setChecked([])
                  setSelecting(false)
                }}
                empty={shown.length === 0 ? "none" : rows.length === 0 ? "filtered" : null}
              />
            </TabsPanel>
            <TabsPanel value="grid">
              <GridView
                items={rows}
                onInspect={(item) => dialogs.viewer.open({ payload: { itemId: item.id } })}
                onMove={(chosen) => {
                  setMovingPurchase(null)
                  setMoving(chosen)
                }}
                empty={shown.length === 0 ? "none" : rows.length === 0 ? "filtered" : null}
              />
            </TabsPanel>
            <TabsPanel value="binders">
              {scopeNode?.role === "binder" && portfolio ? (
                <BinderView
                  portfolio={portfolio.portfolio}
                  cards={shown}
                  singles={singles}
                  onInspect={(id) => dialogs.viewer.open({ payload: { itemId: id } })}
                  onEdit={(item) => dialogs.item.open({ payload: { item } })}
                  onMove={(chosen) => {
                    setMovingPurchase(null)
                    setMoving(chosen)
                  }}
                  onBack={backToShelf}
                  customize={customizeCover}
                />
              ) : bindersWithin(scopeNode ? [scopeNode] : directory).length === 0 ? (
                <div className="tui-panel tui-binders-empty">
                  <h2>Binders</h2>
                  <p className="tui-empty">No binders here yet. A binder holds raw singles and opens like a book.</p>
                  {scopeNode?.role !== "bin" && scopeNode?.role !== "binder" && (
                    <Button
                      className="tui-text-btn"
                      aria-label={portfolio ? `New binder inside ${portfolio.portfolio.name}` : "New collection"}
                      onClick={() => (portfolio ? createPlace("binder", portfolio.portfolio.id) : createPlace("portfolio", null))}
                    >
                      {portfolio ? "New binder" : "New collection"}
                    </Button>
                  )}
                </div>
              ) : (
                <Bookcase binders={bindersWithin(scopeNode ? [scopeNode] : directory)} />
              )}
            </TabsPanel>
            <TabsPanel value="sets">
              <SetsView items={shown} />
            </TabsPanel>
            <TabsPanel value="collections">
              <PortfoliosView
                directory={directory}
                currentId={portfolio?.portfolio.id}
                onQr={setQr}
                onCreate={createPlace}
              />
            </TabsPanel>
          </div>
          </BinderReaderContext.Provider>
            </div>
          </div>
        </Tabs>

        <StatusBar pricing={pricing} value={totals.value} />
      </div>
      <CardViewer
        items={shown}
        onMovePurchase={(item, purchase) => {
          setMovingPurchase(purchase)
          setMoving([item])
        }}
        onMove={(item) => {
          setMovingPurchase(null)
          setMoving([item])
        }}
        onSale={setSale}
      />
      <Dialog open={placesOpen} onOpenChange={setPlacesOpen}>
        <DialogBackdrop className="tui-backdrop" />
        <DialogContent className="tui-sheet tui-places-sheet">
          <div className="tui-places-sheet-head">
            <DialogTitle>Places</DialogTitle>
            <DialogClose className="tui-text-btn">Close</DialogClose>
          </div>
          {placesOpen && (
            <PlaceNav
              directory={directory}
              currentId={portfolio?.portfolio.id}
              view={view}
              section={section}
              onCreate={(place, parentId) => {
                setPlacesOpen(false)
                createPlace(place, parentId)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <SaleDialog item={sale} onDone={() => setSale(null)} />
      <MoveDialog
        items={moving}
        purchase={movingPurchase}
        directory={directory}
        onDone={() => {
          setMoving([])
          setMovingPurchase(null)
          setChecked([])
          setSelecting(false)
        }}
      />
      {qr && (
        <QrDialog
          portfolio={qr.portfolio}
          path={qr.path}
          open
          hideTrigger
          onOpenChange={(next) => {
            if (!next) setQr(null)
          }}
        />
      )}
    </div>
  )
}
