import { act, render, screen, waitFor, within } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { OverlayHost } from "@ui-sdk/react/overlays"
import { beforeEach, expect, test, vi } from "vitest"
import type { PortfolioView } from "@/lib/queries"
import type { Item } from "@/lib/types"
import { DialogsProvider } from "./dialogs-context"
import { ItemDialog } from "./item-dialog"
import { PortfolioScreen } from "./portfolio-screen"
import { withPurchases } from "@/lib/lots"

const actions = vi.hoisted(() => ({
  saveItem: vi.fn(),
  setItemQuantity: vi.fn(),
  deleteItem: vi.fn(),
  undoDeleteItem: vi.fn(),
  deleteItems: vi.fn(),
  undoDeleteItems: vi.fn(),
  deletePortfolio: vi.fn(),
  savePortfolio: vi.fn(),
  savePurchase: vi.fn(),
  deletePurchase: vi.fn(),
  restorePurchase: vi.fn(),
  refreshPrices: vi.fn(),
  moveItems: vi.fn(),
  movePurchaseTo: vi.fn(),
}))

vi.mock("@/app/actions", () => actions)
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/p/sealed",
}))

const now = "2026-01-01T00:00:00.000Z"

function item(fields: Partial<Item>): Item {
  return withPurchases({
    id: "x",
    portfolioId: "bin-1",
    kind: "sealed",
    name: "",
    set: "",
    number: "",
    language: "English",
    quantity: 1,
    condition: "",
    grader: "",
    grade: "",
    certNumber: "",
    sealedType: "Booster Box",
    purchasePrice: null,
    marketValue: null,
    imageUrl: "",
    notes: "",
    cardId: "",
    priceVariant: "",
    livePrice: false,
    market: null,
    priceHistory: [],
    createdAt: now,
    updatedAt: now,
    ...fields,
  })
}

const view: PortfolioView = {
  portfolio: { id: "sealed", name: "Sealed", description: "Closet", parentId: null, createdAt: now },
  trail: [],
  children: [
    {
      id: "bin-1",
      name: "Bin 1",
      description: "",
      parentId: "sealed",
      createdAt: now,
      childCount: 0,
      totals: { count: 3, cost: 0, value: 0, byKind: { card: 0, graded: 0, sealed: 3 } },
    },
  ],
  items: [
    {
      ...item({
        id: "box",
        name: "Evolving Skies",
        marketValue: 720,
        purchases: [
          { id: "p1", date: "2025-05-15", quantity: 1, price: 85, note: "" },
          { id: "p2", date: "2025-06-01", quantity: 1, price: 95, note: "Target" },
        ],
      }),
      location: "Bin 1",
    },
    { ...item({ id: "etb", name: "Crown Zenith", sealedType: "Elite Trainer Box" }), location: "Bin 1" },
  ],
  totals: { count: 3, cost: 0, value: 1440, byKind: { card: 0, graded: 0, sealed: 3 } },
  insights: { entries: 2, unpriced: 2, best: null, top: null },
  options: [
    { value: "sealed", label: "Sealed", depth: 0 },
    { value: "bin-1", label: "Sealed / Bin 1", depth: 1 },
  ],
  nestedIds: ["bin-1"],
  pricing: { refreshedAt: null, linked: 0, weekChange: null },
  performance: [],
  directory: [],
  singles: [],
}

let approve = false
const agent = createAgent({ allow: (step) => !step.confirm || approve })

function ledger() {
  return screen.getByRole("listbox", { name: "Item table" })
}

function renderScreen() {
  return render(
    <DialogsProvider>
      <PortfolioScreen view={view} initialView="vault" />
      <ItemDialog options={view.options} />
      <OverlayHost />
    </DialogsProvider>
  )
}

beforeEach(() => {
  approve = false
  for (const fn of Object.values(actions)) fn.mockReset()
  actions.setItemQuantity.mockResolvedValue({ ok: true, data: { quantity: 3 } })
  actions.saveItem.mockResolvedValue({ ok: true, data: { id: "new", name: "Paldean Fates" } })
  actions.deleteItem.mockResolvedValue({ ok: true, data: view.items[1] })
})

test("an agent can find every control on a bin's page", () => {
  renderScreen()
  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more")
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
  }
  const labels = components.map((entry) => entry.label)
  for (const label of [
    "Add item",
    "Search the vault",
    "Views",
    "Filter ledger",
    "Ledger filter",
    "Item table",
    "Include items in folders and bins",
    "Edit Evolving Skies",
    "Log sale of Evolving Skies",
    "Inspect Evolving Skies",
    "Remove Evolving Skies",
    "More actions for Sealed",
    "QR code for Sealed",
  ]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label)
  }
})

test("search, kind filter and the nested switch narrow the ledger", async () => {
  renderScreen()

  const search = await agent.act({ steps: [{ ref: "Filter ledger", action: "setValue", args: ["zenith"] }] })
  expect(search.ok, search.error?.message).toBe(true)
  expect(within(ledger()).getAllByRole("option")).toHaveLength(1)
  expect(within(ledger()).getByRole("option", { name: /Crown Zenith/ })).toBeTruthy()

  await agent.act({ steps: [{ ref: "Filter ledger", action: "setValue", args: [""] }] })
  const graded = await agent.act({ steps: [{ ref: "Singles, graded, or sealed", action: "setValue", args: ["graded"] }] })
  expect(graded.ok, graded.error?.message).toBe(true)
  expect(screen.getByText("Nothing here yet.")).toBeTruthy()

  await agent.act({ steps: [{ ref: "Singles, graded, or sealed", action: "setValue", args: ["all"] }] })
  const dipping = await agent.act({ steps: [{ ref: "Ledger filter", action: "setValue", args: ["dipping"] }] })
  expect(dipping.ok, dipping.error?.message).toBe(true)
  await agent.act({ steps: [{ ref: "Ledger filter", action: "setValue", args: ["all"] }] })
  const nested = await agent.act({
    steps: [{ ref: "Include items in folders and bins", action: "toggle" }],
  })
  expect(nested.ok, nested.error?.message).toBe(true)
  expect(screen.getByText("Nothing here yet.")).toBeTruthy()
})

test("logging a sale saves the quantity that remains", async () => {
  renderScreen()
  const open = await agent.act({ steps: [{ ref: "Log sale of Evolving Skies", action: "press" }] })
  expect(open.ok, open.error?.message).toBe(true)
  const dialog = await screen.findByRole("dialog", { name: "Log a sale" })
  const sold = await agent.act({ steps: [{ ref: "Copies sold", action: "setValue", args: [1] }] })
  expect(sold.ok, sold.error?.message).toBe(true)
  await act(async () => {
    within(dialog).getByRole("button", { name: "Confirm sale of Evolving Skies" }).click()
  })
  await waitFor(() => expect(actions.setItemQuantity).toHaveBeenCalledWith("box", 1))
})

test("removing an item needs a person to agree", async () => {
  renderScreen()
  const remove = { steps: [{ ref: "Remove Evolving Skies", action: "press" }] }
  expect((await agent.act(remove)).ok).toBe(false)
  expect(actions.deleteItem).not.toHaveBeenCalled()
  approve = true
  const result = await agent.act(remove)
  expect(result.ok, result.error?.message).toBe(true)
  await waitFor(() => expect(actions.deleteItem).toHaveBeenCalledWith("box"))
})

test("adding an item submits the form to the bin it was opened from", async () => {
  renderScreen()
  const open = await agent.act({ steps: [{ ref: "Add item", action: "press" }] })
  expect(open.ok, open.error?.message).toBe(true)

  const dialog = await screen.findByRole("dialog")
  const filled = await agent.act({
    steps: [
      { ref: "Type", action: "setValue", args: ["Sealed"] },
      { ref: "Card or product name", action: "setValue", args: ["Paldean Fates"] },
      { ref: "Set", action: "setValue", args: ["Scarlet & Violet"] },
      { ref: "Product type", action: "setValue", args: ["Elite Trainer Box"] },
      { ref: "How many", action: "setValue", args: [3] },
      { ref: "Paid (each)", action: "setValue", args: [49.99] },
      { ref: "Stored in", action: "setValue", args: ["Sealed / Bin 1"] },
    ],
  })
  expect(filled.ok, filled.error?.message).toBe(true)

  await act(async () => {
    within(dialog).getByRole("button", { name: "Save item" }).click()
  })
  await waitFor(() => expect(actions.saveItem).toHaveBeenCalled())
  const data = Object.fromEntries(actions.saveItem.mock.calls[0][0] as FormData)
  expect(data).toMatchObject({
    kind: "sealed",
    name: "Paldean Fates",
    set: "Scarlet & Violet",
    sealedType: "Elite Trainer Box",
    quantity: "3",
    purchasePrice: "49.99",
    portfolioId: "bin-1",
  })
})

test("inspecting a row opens its card", async () => {
  renderScreen()
  const open = await agent.act({ steps: [{ ref: "Inspect Evolving Skies", action: "press" }] })
  expect(open.ok, open.error?.message).toBe(true)
  const dialog = await screen.findByRole("dialog", { name: "Evolving Skies" })
  expect(within(dialog).getAllByText("Evolving Skies").length).toBeGreaterThan(0)
})

test("a product shows once at its average cost, and its card lists every purchase", async () => {
  actions.savePurchase.mockResolvedValue({ ok: true, data: { quantity: 3, purchasePrice: 93.33 } })
  renderScreen()
  expect(within(ledger()).getAllByRole("option", { name: /Evolving Skies/ })).toHaveLength(1)

  const open = await agent.act({ steps: [{ ref: "Inspect Evolving Skies", action: "press" }] })
  expect(open.ok, open.error?.message).toBe(true)
  const dialog = await screen.findByRole("dialog", { name: "Evolving Skies" })
  const purchases = within(dialog).getByRole("region", { name: /Purchases/ })
  expect(within(purchases).getByText("May 15, 2025")).toBeTruthy()
  expect(within(purchases).getByText("Jun 1, 2025")).toBeTruthy()
  expect(within(purchases).getByText(/2 copies · \$90\.00 average · \$180\.00 in all/)).toBeTruthy()

  act(() => within(purchases).getByRole("button", { name: "Add purchase" }).click())
  const form = within(purchases).getByRole("form", { name: "Add a purchase" })
  const added = await agent.act({
    steps: [
      { ref: "Copies bought", action: "setValue", args: [1] },
      { ref: "Price paid (each)", action: "setValue", args: [100] },
    ],
  })
  expect(added.ok, added.error?.message).toBe(true)
  act(() => within(form).getByRole("button", { name: "Add purchase" }).click())
  await waitFor(() => expect(actions.savePurchase).toHaveBeenCalledOnce())
  const [itemId, purchaseId, data] = actions.savePurchase.mock.calls[0]
  expect([itemId, purchaseId]).toEqual(["box", null])
  expect(data).toMatchObject({ quantity: "1", price: "100" })
})

test("a collection page opens on its overview", () => {
  render(
    <DialogsProvider>
      <PortfolioScreen view={view} />
      <ItemDialog options={view.options} />
      <OverlayHost />
    </DialogsProvider>
  )
  expect(screen.getByRole("heading", { name: "sealed.value" })).toBeTruthy()
  expect(screen.getByRole("tab", { name: "Overview" })).toBeTruthy()
  expect(screen.getByRole("tab", { name: "Table" })).toBeTruthy()
})

test("the vault view can switch to the collection chart", async () => {
  renderScreen()
  const result = await agent.act({ steps: [{ ref: "Views", action: "setValue", args: ["overview"] }] })
  expect(result.ok, result.error?.message).toBe(true)
  expect(screen.getByRole("heading", { name: "sealed.value" })).toBeTruthy()
  expect(screen.getByText(/0 folders · 0 bins/)).toBeTruthy()
  expect(screen.getByRole("radiogroup", { name: "Range" })).toBeTruthy()
})
