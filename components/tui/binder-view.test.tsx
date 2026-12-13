import { render, screen } from "@testing-library/react"
import { act } from "react"
import { OverlayHost } from "@ui-sdk/react/overlays"
import { expect, test, vi } from "vitest"
import type { LocatedItem } from "@/lib/queries"
import { defaultBinder } from "@/lib/binder"
import type { Portfolio } from "@/lib/types"
import { BinderView } from "./binder-view"
import { Bookcase } from "./bookcase"

vi.mock("@/app/actions", () => ({
  addCardsToBinder: vi.fn().mockResolvedValue({ ok: true, data: { filed: 1 } }),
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
  screen.getByRole("button", { name: "Next page" }).click()
  expect(await screen.findByText("Page 1 of 2")).toBeTruthy()
  expect(screen.getByRole("button", { name: "Open Mew" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Open Ditto" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Add a card to pocket 6" })).toBeTruthy()
  screen.getByRole("button", { name: "Previous page" }).click()
  expect(await screen.findByText("Cover")).toBeTruthy()
})

test("the bookcase pulls a binder out by its spine", () => {
  render(
    <Bookcase
      binders={[
        {
          portfolio,
          depth: 1,
          role: "binder",
          count: 5,
          value: 100,
          path: "Singles / Vintage",
          children: [],
        },
      ]}
    />
  )
  const pull = screen.getByRole("button", { name: "Pull out Vintage" })
  act(() => pull.click())
  expect(screen.getByRole("link", { name: "Open Vintage" }).getAttribute("href")).toBe("/p/vintage")
})
