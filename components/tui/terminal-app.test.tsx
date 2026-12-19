import { render, screen, within } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { OverlayHost } from "@ui-sdk/react/overlays"
import { expect, test, vi } from "vitest"
import { withPurchases } from "@/lib/lots"
import type { LocatedItem, PricingState } from "@/lib/queries"
import type { ItemKind } from "@/lib/types"
import { moveItems, movePurchaseTo } from "@/app/actions"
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
  moveItems: vi.fn(),
  movePurchaseTo: vi.fn(),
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
  expect(screen.getByText("collection.value")).toBeTruthy()
  expect(screen.getByText(/all time/)).toBeTruthy()

  const range = await agent.act({ steps: [{ ref: "Range", action: "setValue", args: ["1m"] }] })
  expect(range.ok, range.error?.message).toBe(true)
  expect(screen.getByText(/past month/)).toBeTruthy()

  const vault = await agent.act({ steps: [{ ref: "Views", action: "setValue", args: ["vault"] }] })
  expect(vault.ok, vault.error?.message).toBe(true)
  expect(screen.getByRole("listbox", { name: "Item table" })).toBeTruthy()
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

test("singles, graded, and sealed each get their own view of the vault", async () => {
  renderApp()
  expect(screen.getByRole("navigation", { name: "Show" })).toBeTruthy()
  await agent.act({ steps: [{ ref: "Views", action: "setValue", args: ["vault"] }] })
  const graded = await agent.act({ steps: [{ ref: "Singles, graded, or sealed", action: "setValue", args: ["graded"] }] })
  expect(graded.ok, graded.error?.message).toBe(true)
  const ledger = screen.getByRole("listbox", { name: "Item table" })
  expect(within(ledger).getAllByRole("option").map((row) => row.textContent)).toEqual([expect.stringMatching(/Charizard V/)])
  await agent.act({ steps: [{ ref: "Singles, graded, or sealed", action: "setValue", args: ["singles"] }] })
  expect(within(screen.getByRole("listbox", { name: "Item table" })).getAllByRole("option").map((row) => row.textContent)).toEqual([expect.stringMatching(/Mew ex/)])
  await agent.act({ steps: [{ ref: "Singles, graded, or sealed", action: "setValue", args: ["sealed"] }] })
  expect(within(screen.getByRole("listbox", { name: "Item table" })).getAllByRole("option").map((row) => row.textContent)).toEqual([expect.stringMatching(/Prismatic ETB/)])
  expect(window.location.search).toContain("kind=sealed")
  await agent.act({ steps: [{ ref: "Singles, graded, or sealed", action: "setValue", args: ["all"] }] })
  expect(window.location.search).not.toContain("kind=")
})

test("the collections tab lists folders, bins, and their qr codes", async () => {
  const now = "2026-01-01T00:00:00.000Z"
  render(
    <DialogsProvider>
      <TerminalApp
        items={items}
        pricing={pricing}
        initialView="collections"
        crumb="tui"
        scopeLabel="collection"
        directory={[
          {
            portfolio: { id: "sealed", name: "Sealed", description: "", parentId: null, createdAt: now },
            depth: 0,
            role: "portfolio",
            count: 4,
            value: 1200,
            path: "Sealed",
            children: [
              {
                portfolio: { id: "bin-1", name: "Bin 1", description: "", parentId: "sealed", createdAt: now },
                depth: 1,
                role: "bin",
                count: 4,
                value: 1200,
                path: "Sealed / Bin 1",
                children: [],
              },
            ],
          },
        ]}
      />
      <OverlayHost />
    </DialogsProvider>
  )
  expect(screen.getByRole("tree", { name: "Collections" })).toBeTruthy()
  expect(screen.getAllByRole("button", { name: "New collection" }).length).toBeGreaterThan(0)
  expect(screen.getAllByText("collection").length).toBeGreaterThan(0)
  expect(screen.getByRole("navigation", { name: "Places" })).toBeTruthy()
  expect(screen.getAllByRole("link", { name: /All collections/ }).length).toBeGreaterThan(0)
  expect(screen.getByRole("link", { name: /^Bin 1$/ }).getAttribute("href")).toBe("/p/bin-1")
  expect(screen.getByRole("link", { name: /^Sealed$/ }).getAttribute("href")).toBe("/p/sealed")
  expect(screen.getByRole("button", { name: "QR code for Bin 1" })).toBeTruthy()
  expect(screen.getByRole("link", { name: "Print label for Bin 1" }).getAttribute("href")).toBe("/p/bin-1/label")
  expect(screen.getByRole("link", { name: "Print label for Sealed" }).getAttribute("href")).toBe("/p/sealed/label")
  expect(screen.getByRole("button", { name: "New folder inside Sealed" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "New bin inside Bin 1" })).toBeTruthy()
  const open = await agent.act({ steps: [{ ref: "QR code for Sealed", action: "press" }] })
  expect(open.ok, open.error?.message).toBe(true)
  expect(await screen.findByRole("dialog", { name: "QR code for Sealed" })).toBeTruthy()
})

const places = [
  {
    portfolio: { id: "sealed", name: "Sealed", description: "", parentId: null, createdAt: now },
    depth: 0,
    role: "portfolio" as const,
    count: 0,
    value: 0,
    path: "Sealed",
    children: [
      {
        portfolio: { id: "bin-1", name: "Bin 1", description: "", parentId: "sealed", createdAt: now },
        depth: 1,
        role: "bin" as const,
        count: 0,
        value: 0,
        path: "Sealed / Bin 1",
        children: [],
      },
    ],
  },
]

test("part of a stack and several rows can move into a bin", async () => {
  vi.mocked(moveItems).mockResolvedValue({ ok: true, data: { moved: 1, destination: "Bin 1" } })
  render(
    <DialogsProvider>
      <TerminalApp items={items} pricing={pricing} initialView="vault" crumb="tui" scopeLabel="collection" directory={places} />
      <OverlayHost />
    </DialogsProvider>
  )

  screen.getByRole("option", { name: /Prismatic ETB/ }).click()
  expect(await screen.findByRole("dialog", { name: "Prismatic ETB" })).toBeTruthy()
  const opened = await agent.act({ steps: [{ ref: "Move Prismatic ETB from this card", action: "press" }] })
  expect(opened.ok, opened.error?.message).toBe(true)
  const copies = await agent.act({ steps: [{ ref: "Copies of Prismatic ETB", action: "setValue", args: [1] }] })
  expect(copies.ok, copies.error?.message).toBe(true)
  screen.getByRole("option", { name: /Bin 1/ }).click()
  const moved = await agent.act({ steps: [{ ref: "Confirm move", action: "press" }] })
  expect(moved.ok, moved.error?.message).toBe(true)
  expect(moveItems).toHaveBeenCalledWith([{ id: "box", quantity: 1 }], "bin-1")

  const select = await agent.act({ steps: [{ ref: "Select items", action: "press" }] })
  expect(select.ok, select.error?.message).toBe(true)
  screen.getByRole("checkbox", { name: "Select Prismatic ETB" }).click()
  screen.getByRole("checkbox", { name: "Select Mew ex" }).click()
  const batch = await agent.act({ steps: [{ ref: "Move selected items", action: "press" }] })
  expect(batch.ok, batch.error?.message).toBe(true)
  expect(screen.getByRole("dialog", { name: "move" })).toBeTruthy()
  expect(screen.getByText(/Move 2 items/)).toBeTruthy()
  expect(screen.getByRole("option", { name: /Sealed/ })).toBeTruthy()
  expect(screen.getByRole("option", { name: /collection/ })).toBeTruthy()
  expect(screen.getByRole("option", { name: /Bin 1/ })).toBeTruthy()
})

test("a collection opens on its own overview and can move a highlight", async () => {
  render(
    <DialogsProvider>
      <TerminalApp
        items={items}
        pricing={pricing}
        initialView="overview"
        crumb="sealed"
        scopeLabel="sealed"
        portfolio={{
          portfolio: places[0].portfolio,
          trail: [],
          children: [],
          nestedIds: ["bin-1"],
          path: "Sealed",
        }}
        directory={places}
      />
      <OverlayHost />
    </DialogsProvider>
  )
  expect(screen.getByRole("heading", { name: "sealed.value" })).toBeTruthy()
  expect(screen.getByText("0 folders · 1 bin")).toBeTruthy()
  expect(screen.getByRole("link", { name: /^Sealed$/ }).getAttribute("href")).toBe("/p/sealed")
  expect(screen.getByRole("link", { name: /^Bin 1$/ }).getAttribute("href")).toBe("/p/bin-1")
  const opened = await agent.act({ steps: [{ ref: "Move Charizard V", action: "press" }] })
  expect(opened.ok, opened.error?.message).toBe(true)
  expect(screen.getByRole("dialog", { name: "move" })).toBeTruthy()
  expect(screen.getByRole("option", { name: /collection/ })).toBeTruthy()
})

test("one purchase of a stack can move into a bin", async () => {
  vi.mocked(moveItems).mockClear()
  vi.mocked(movePurchaseTo).mockResolvedValue({ ok: true, data: { moved: 1, destination: "Bin 1" } })
  const stacked = item("box", "sealed", "Prismatic ETB", {
    quantity: 4,
    purchases: [
      { id: "p1", date: "2026-04-01", quantity: 2, price: 140, note: "shop" },
      { id: "p2", date: "2026-05-01", quantity: 2, price: 200, note: "later" },
    ],
  })
  render(
    <DialogsProvider>
      <TerminalApp items={[stacked]} pricing={pricing} initialView="vault" crumb="tui" scopeLabel="collection" directory={places} />
      <OverlayHost />
    </DialogsProvider>
  )
  screen.getByRole("option", { name: /Prismatic ETB/ }).click()
  expect(await screen.findByRole("dialog", { name: "Prismatic ETB" })).toBeTruthy()
  const opened = await agent.act({ steps: [{ ref: "Move the Apr 1, 2026 purchase of Prismatic ETB, 2 at $140.00, shop from this card", action: "press" }] })
  expect(opened.ok, opened.error?.message).toBe(true)
  expect(screen.getByText(/Move the Apr 1, 2026 purchase of Prismatic ETB/)).toBeTruthy()
  const copies = await agent.act({ steps: [{ ref: "Copies from Apr 1, 2026", action: "setValue", args: [1] }] })
  expect(copies.ok, copies.error?.message).toBe(true)
  screen.getByRole("option", { name: /Bin 1/ }).click()
  const moved = await agent.act({ steps: [{ ref: "Confirm move", action: "press" }] })
  expect(moved.ok, moved.error?.message).toBe(true)
  expect(movePurchaseTo).toHaveBeenCalledWith("box", "p1", "bin-1", 1)
  expect(moveItems).not.toHaveBeenCalled()
})

test("places, categories, and table, grid, and binders views stay one click away", async () => {
  render(
    <DialogsProvider>
      <TerminalApp
        items={items}
        pricing={pricing}
        initialView="overview"
        crumb="collection"
        scopeLabel="collection"
        directory={places}
      />
      <OverlayHost />
    </DialogsProvider>
  )
  expect(screen.getByRole("navigation", { name: "Places" })).toBeTruthy()
  expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeTruthy()
  expect(screen.getByRole("tab", { name: "Table" })).toBeTruthy()
  expect(screen.getByRole("tab", { name: "Grid" })).toBeTruthy()
  expect(screen.getByRole("tab", { name: "Binders" })).toBeTruthy()
  const grid = await agent.act({ steps: [{ ref: "Views", action: "setValue", args: ["grid"] }] })
  expect(grid.ok, grid.error?.message).toBe(true)
  expect(screen.getByRole("list", { name: "Item grid" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Open Charizard V" })).toBeTruthy()
  const binders = await agent.act({ steps: [{ ref: "Views", action: "setValue", args: ["binders"] }] })
  expect(binders.ok, binders.error?.message).toBe(true)
  expect(screen.getByRole("heading", { name: "Binders" })).toBeTruthy()
})
