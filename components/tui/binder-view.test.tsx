import { render, screen } from "@testing-library/react"
import { act } from "react"
import { OverlayHost } from "@ui-sdk/react/overlays"
import { expect, test, vi } from "vitest"
import * as actions from "@/app/actions"
import type { LocatedItem } from "@/lib/queries"
import { defaultBinder } from "@/lib/binder"
import type { Portfolio } from "@/lib/types"
import { BinderView } from "./binder-view"
import { BinderReaderContext, Bookcase } from "./bookcase"

vi.mock("@/app/actions", () => ({
  addCardsToBinder: vi.fn().mockResolvedValue({ ok: true, data: { filed: 1 } }),
  moveItems: vi.fn().mockResolvedValue({ ok: true, data: { moved: 2, destination: "Singles" } }),
  deleteItem: vi.fn().mockResolvedValue({ ok: true, data: {} }),
  deleteItems: vi.fn().mockResolvedValue({ ok: true, data: [] }),
  undoDeleteItem: vi.fn().mockResolvedValue({ ok: true }),
  undoDeleteItems: vi.fn().mockResolvedValue({ ok: true }),
  savePortfolio: vi.fn().mockResolvedValue({ ok: true, data: { id: "vintage", name: "Vintage" } }),
}))

const now = "2026-01-01T00:00:00.000Z"

function card(id: string, name: string): LocatedItem {
  return {
    id,
    portfolioId: "vintage",
    kind: "card",
    name,
    set: "151",
    number: "1",
    language: "English",
    quantity: 1,
    condition: "Near Mint",
    grader: "",
    grade: "",
    certNumber: "",
    sealedType: "",
    purchasePrice: 10,
    marketValue: 20,
    imageUrl: "",
    notes: "",
    cardId: "",
    priceVariant: "",
    livePrice: false,
    market: null,
    priceHistory: [],
    purchases: [{ id: "p1", date: "2026-01-01", quantity: 1, price: 10, note: "" }],
    createdAt: now,
    updatedAt: now,
    location: "Singles / Vintage",
  }
}

const portfolio: Portfolio = {
  id: "vintage",
  name: "Vintage",
  description: "",
  parentId: "singles",
  createdAt: now,
  binder: { ...defaultBinder("Vintage"), grid: "2x2", texture: "linen", stickers: [{ id: "s1", stickerId: "star", label: "Star", x: 0.2, y: 0.3, scale: 1, rotation: 0 }] },
}

test("a binder pages through pockets and keeps its cover", async () => {
  render(
    <>
      <BinderView portfolio={portfolio} cards={[card("a", "Mew"), card("b", "Pikachu"), card("c", "Eevee"), card("d", "Snorlax"), card("e", "Ditto")]} singles={[card("f", "Jigglypuff")]} onInspect={() => {}} />
      <OverlayHost />
    </>
  )
  expect(screen.getByText("Cover")).toBeTruthy()
  expect(screen.getByText("Vintage")).toBeTruthy()
  // Opening it shows the inside of the cover and the first page.
  screen.getByRole("button", { name: "Next page" }).click()
  expect(await screen.findByText("Page 1 of 2")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Open Mew" })).toBeTruthy()
  screen.getByRole("button", { name: "Next page" }).click()
  expect(await screen.findByText("Page 2 of 2")).toBeTruthy()
  // It shows once the page has landed on the left.
  expect(await screen.findByRole("button", { name: "Open Ditto" }, { timeout: 3000 })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Add a card to pocket 6" })).toBeTruthy()
  act(() => screen.getByRole("button", { name: "Previous page" }).click())
  act(() => screen.getByRole("button", { name: "Previous page" }).click())
  expect(await screen.findByText("Cover")).toBeTruthy()
})

test("the shut cover takes stickers and saves them", async () => {
  const { savePortfolio } = await import("@/app/actions")
  render(
    <>
      <BinderView portfolio={portfolio} cards={[card("a", "Mew")]} singles={[]} onInspect={() => {}} stickers />
      <OverlayHost />
    </>
  )
  act(() => screen.getByRole("button", { name: "Add Pokéball sticker" }).click())
  expect(screen.getByRole("button", { name: "Move Pokéball" })).toBeTruthy()
  act(() => screen.getByRole("button", { name: "Enlarge Pokéball" }).click())
  await act(async () => screen.getByRole("button", { name: "Save stickers" }).click())
  const sent = vi.mocked(savePortfolio).mock.calls.at(-1)?.[0] as FormData
  const stickers = JSON.parse(String(sent.get("stickers")))
  expect(stickers.map((sticker: { stickerId: string }) => sticker.stickerId)).toEqual(["star", "pokeball"])
  expect(stickers[1].scale).toBeCloseTo(1.15)
  // Saved, the cover opens again.
  expect(await screen.findByRole("button", { name: "Open Vintage" })).toBeTruthy()
})

test("sticker changes undo and redo, and the arrange tools reorder and copy", async () => {
  const { savePortfolio } = await import("@/app/actions")
  render(
    <>
      <BinderView portfolio={portfolio} cards={[card("a", "Mew")]} singles={[]} onInspect={() => {}} stickers />
      <OverlayHost />
    </>
  )
  act(() => screen.getByRole("button", { name: "Add Fire sticker" }).click())
  act(() => screen.getByRole("radio", { name: "Holo" }).click())
  act(() => screen.getByRole("button", { name: "Send Fire to back" }).click())
  act(() => screen.getByRole("button", { name: "Duplicate Fire" }).click())
  expect(screen.getAllByRole("button", { name: "Move Fire" })).toHaveLength(2)
  act(() => screen.getByRole("button", { name: "Undo" }).click())
  expect(screen.getAllByRole("button", { name: "Move Fire" })).toHaveLength(1)
  act(() => screen.getByRole("button", { name: "Undo" }).click())
  act(() => screen.getByRole("button", { name: "Redo" }).click())
  await act(async () => screen.getByRole("button", { name: "Save stickers" }).click())
  const sent = vi.mocked(savePortfolio).mock.calls.at(-1)?.[0] as FormData
  const stickers = JSON.parse(String(sent.get("stickers")))
  expect(stickers.map((sticker: { stickerId: string; finish?: string }) => [sticker.stickerId, sticker.finish])).toEqual([
    ["fire", "holo"],
    ["star", undefined],
  ])
})

test("the cover dialog edits the look and hands stickers over to the cover", async () => {
  render(
    <>
      <BinderView portfolio={portfolio} cards={[card("a", "Mew")]} singles={[]} onInspect={() => {}} customize />
      <OverlayHost />
    </>
  )
  const dialog = await screen.findByRole("dialog")
  expect(dialog.querySelector("[aria-label^='Add ']")).toBeNull()
  expect(dialog.querySelector("[aria-label^='Peel off ']")).toBeNull()
  act(() => screen.getByRole("radio", { name: "Carbon" }).click())
  act(() => screen.getByRole("button", { name: "Decorate with stickers" }).click())
  expect(screen.queryByRole("dialog")).toBeNull()
  expect(screen.getByRole("button", { name: "Move Star" })).toBeTruthy()
  expect(document.querySelector(".sticker-board .binder-cover")?.className).toContain("cover-carbon")
})

const shelf = [
  { portfolio, depth: 1, role: "binder" as const, count: 5, value: 100, path: "Singles / Vintage", children: [] },
  {
    portfolio: { ...portfolio, id: "grails", name: "Grails", binder: { ...defaultBinder("Grails"), style: "toploader" as const } },
    depth: 1,
    role: "binder" as const,
    count: 9,
    value: 900,
    path: "Singles / Grails",
    children: [],
  },
]

test("the bookcase turns a spine to its cover and offers to open it", () => {
  render(<Bookcase binders={shelf} />)
  const spine = screen.getByRole("button", { name: "Vintage, 5 cards" })
  expect(spine.getAttribute("aria-expanded")).toBe("false")
  act(() => spine.click())
  expect(screen.getByRole("button", { name: "Open Vintage" }).getAttribute("aria-expanded")).toBe("true")
  expect(screen.getByText("2×2 · regular · 5 cards")).toBeTruthy()
  expect(screen.getByRole("link", { name: "Open binder" }).getAttribute("href")).toBe("/p/vintage")
  expect(screen.getByRole("link", { name: "Customize the cover of Vintage" }).getAttribute("href")).toBe("/p/vintage?cover=1")

  // Picking another binder puts the first back on the shelf.
  act(() => screen.getByRole("button", { name: "Grails, 9 cards" }).click())
  expect(screen.getByRole("button", { name: "Vintage, 5 cards" })).toBeTruthy()
  expect(screen.getByText("3×3 · toploader · 9 cards")).toBeTruthy()

  // Escape puts it back too.
  act(() => {
    screen.getByRole("button", { name: "Open Grails" }).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
  })
  expect(screen.getByRole("button", { name: "Grails, 9 cards" }).getAttribute("aria-expanded")).toBe("false")
})

test("an open binder reads in place and goes back to the shelf", () => {
  render(
    <BinderReaderContext.Provider
      value={(id, back) => (
        <div>
          <p>reading {id}</p>
          <button type="button" onClick={back}>
            back
          </button>
        </div>
      )}
    >
      <Bookcase binders={shelf} />
    </BinderReaderContext.Provider>
  )
  act(() => screen.getByRole("button", { name: "Vintage, 5 cards" }).click())
  act(() => {
    screen.getByRole("button", { name: "Open Vintage" }).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  expect(screen.getByText("reading vintage")).toBeTruthy()
  act(() => screen.getByRole("button", { name: "back" }).click())
  // Back on the shelf with the same binder still showing its cover.
  expect(screen.getByRole("button", { name: "Open Vintage" })).toBeTruthy()
  act(() => screen.getByRole("button", { name: "Open binder" }).click())
  expect(screen.getByText("reading vintage")).toBeTruthy()
})

test("a binder opened from the shelf can go back", async () => {
  const back = vi.fn()
  render(<BinderView portfolio={portfolio} cards={[card("a", "Mew")]} singles={[]} onInspect={() => {}} onBack={back} />)
  act(() => screen.getByRole("button", { name: "Back to the bookcase" }).click())
  expect(back).toHaveBeenCalledTimes(1)
})

test("the table lists each pocket with quick edit, move, take out and remove", async () => {
  const onEdit = vi.fn()
  const onMove = vi.fn()
  render(
    <>
      <BinderView portfolio={portfolio} cards={[card("a", "Mew"), card("b", "Pikachu"), card("c", "Eevee"), card("d", "Snorlax"), card("e", "Ditto")]} singles={[]} onInspect={() => {}} onEdit={onEdit} onMove={onMove} />
      <OverlayHost />
    </>
  )
  act(() => screen.getByRole("radio", { name: "table" }).click())
  const list = await screen.findByRole("list", { name: "Cards in the binder" })
  expect(list.querySelectorAll("li")).toHaveLength(5)
  // A 2x2 binder: the fifth card is the first pocket of page 2.
  expect(screen.getByText("p2 · 1")).toBeTruthy()

  act(() => screen.getByRole("button", { name: "Edit Pikachu" }).click())
  expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }))
  act(() => screen.getByRole("button", { name: "Move Eevee" }).click())
  expect(onMove).toHaveBeenCalledWith([expect.objectContaining({ id: "c" })])

  act(() => screen.getByRole("checkbox", { name: "Select Mew" }).click())
  act(() => screen.getByRole("checkbox", { name: "Select Ditto" }).click())
  expect(screen.getByText("2 selected")).toBeTruthy()
  await act(async () => screen.getByRole("button", { name: "Take selected cards out of the binder" }).click())
  expect(actions.moveItems).toHaveBeenCalledWith([{ id: "a", quantity: 1 }, { id: "e", quantity: 1 }], "singles")

  act(() => screen.getByRole("checkbox", { name: "Select every card" }).click())
  await act(async () => screen.getByRole("button", { name: "Remove selected cards" }).click())
  expect(actions.deleteItems).toHaveBeenCalledWith(["a", "b", "c", "d", "e"])
  // Back to the book.
  act(() => screen.getByRole("radio", { name: "book" }).click())
  expect(screen.getByRole("button", { name: "Next page" })).toBeTruthy()
})
