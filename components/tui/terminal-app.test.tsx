import { render, screen } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { OverlayHost } from "@ui-sdk/react/overlays"
import { expect, test, vi } from "vitest"
import { withPurchases } from "@/lib/lots"
import type { LocatedItem, PricingState } from "@/lib/queries"
import type { ItemKind } from "@/lib/types"
import { DialogsProvider } from "../dialogs-context"
import { ItemDialog } from "../item-dialog"
import { PortfolioDialog } from "../portfolio-dialog"
import { TerminalApp } from "./terminal-app"

vi.mock("@/app/actions", () => ({
  refreshPrices: vi.fn().mockResolvedValue({ ok: true, data: { updated: 0, failed: 0 } }),
  setItemQuantity: vi.fn(),
  deleteItem: vi.fn(),
  undoDeleteItem: vi.fn(),
  deletePortfolio: vi.fn(),
  saveItem: vi.fn(),
  savePortfolio: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}))

const now = "2026-01-01T00:00:00.000Z"
const agent = createAgent()

function item(id: string, kind: ItemKind, name: string, extra: Partial<LocatedItem> = {}): LocatedItem {
  return withPurchases({
    id,
    portfolioId: "slabs",
    kind,
    name,
    set: kind === "sealed" ? "Prismatic Evolutions" : "Phantasmal Flames",
    number: "125",
    language: "English",
    quantity: 1,
    condition: "",
    grader: kind === "graded" ? "PSA" : "",
    grade: kind === "graded" ? "10" : "",
    certNumber: "",
    sealedType: kind === "sealed" ? "Elite Trainer Box" : "",
    purchasePrice: 100,
    marketValue: kind === "graded" ? 800 : 250,
    imageUrl: "",
    notes: "",
    cardId: "",
    priceVariant: "",
    livePrice: false,
    market: null,
    priceHistory: [],
    createdAt: now,
    updatedAt: now,
    location: "Slabs",
    ...extra,
  })
}

const items = [
  item("slab", "graded", "Charizard V"),
  item("box", "sealed", "Prismatic ETB", { purchasePrice: 40, marketValue: 200, quantity: 2 }),
  item("dip", "card", "Mew ex", { purchasePrice: 80, marketValue: 20, set: "151" }),
]

const pricing: PricingState = { refreshedAt: null, linked: 0, weekChange: null }

function renderApp() {
  return render(
    <DialogsProvider>
      <TerminalApp items={items} pricing={pricing} initialView="overview" crumb="tui" scopeLabel="collection" />
      <ItemDialog options={[{ value: "slabs", label: "Slabs", depth: 0 }]} />
      <PortfolioDialog options={[{ value: "slabs", label: "Slabs", depth: 0 }]} nested={{}} />
      <OverlayHost />
    </DialogsProvider>
  )
}

test("an agent can run the terminal views, range, and command palette", async () => {
  renderApp()
  const components = agent.snapshot().filter((entry) => !entry.offPage && entry.component !== "more")
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of ["Views", "Range", "Add item", "Search the vault", "Inspect Charizard V", "Open Charizard V"]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }
  expect(screen.getByText("portfolio.value")).toBeTruthy()
  expect(screen.getByText(/all time/)).toBeTruthy()

  const range = await agent.act({ steps: [{ ref: "Range", action: "setValue", args: ["1m"] }] })
  expect(range.ok, range.error?.message).toBe(true)
  expect(screen.getByText(/past month/)).toBeTruthy()

  const vault = await agent.act({ steps: [{ ref: "Views", action: "setValue", args: ["vault"] }] })
  expect(vault.ok, vault.error?.message).toBe(true)
  expect(screen.getByRole("listbox", { name: "Vault ledger" })).toBeTruthy()
  expect(screen.getByRole("option", { name: /Charizard V/ })).toBeTruthy()

  const sets = await agent.act({ steps: [{ ref: "Views", action: "setValue", args: ["sets"] }] })
  expect(sets.ok, sets.error?.message).toBe(true)
  expect(screen.getByRole("heading", { name: "expansions" })).toBeTruthy()
  expect(screen.getAllByText(/Phantasmal Flames/i).length).toBeGreaterThan(0)

  const palette = await agent.act({ steps: [{ ref: "Search the vault", action: "press" }] })
  expect(palette.ok, palette.error?.message).toBe(true)
  const dialog = await screen.findByRole("dialog", { name: "command" })
  expect(dialog).toBeTruthy()
  const found = await agent.act({ steps: [{ ref: "Search commands", action: "setValue", args: ["mew"] }] })
  expect(found.ok, found.error?.message).toBe(true)
  expect(screen.getByRole("option", { name: /Mew ex/ })).toBeTruthy()
})
