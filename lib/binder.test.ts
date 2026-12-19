import { expect, test } from "vitest"
import { addItem, addPortfolio, emptyCollection, fileInBinder, fileSingles, moveCopies, normalizeCollection, parseItemInput, parsePortfolioInput } from "./collection"
import { binderFromRaw, defaultBinder, normalizeBinder, orderedCards, pocketPages, pocketsOf } from "./binder"
import { directoryOf, placeRole } from "./directory"

test("a binder keeps its grid, texture, and stickers", () => {
  const parsed = binderFromRaw({
    place: "binder",
    grid: "2x2",
    style: "toploader",
    texture: "carbon",
    coverColor: "#1c3d6e",
    spine: "Grails",
    stickers: JSON.stringify([{ id: "s1", stickerId: "tape-grail", label: "GRAIL", x: 0.2, y: 0.4, scale: 1.2, rotation: -8 }]),
    slots: JSON.stringify(["card-1"]),
  })
  expect(parsed).toMatchObject({
    grid: "2x2",
    style: "toploader",
    texture: "carbon",
    coverColor: "#1c3d6e",
    spine: "Grails",
    slots: ["card-1"],
  })
  expect(parsed?.stickers[0]).toMatchObject({ stickerId: "tape-grail", label: "GRAIL", rotation: -8 })
  expect(normalizeBinder({ grid: "nope", coverColor: "red" })?.grid).toBe("3x3")
  expect(pocketsOf("4x4")).toBe(16)
  expect(pocketPages(0, 4)).toBe(1)
  expect(pocketPages(4, 4)).toBe(2)
  expect(pocketPages(5, 4)).toBe(2)
})

test("creating a binder persists the cover, and singles file into its slots", () => {
  const collection = emptyCollection()
  const now = "2026-06-01T00:00:00.000Z"
  addPortfolio(collection, { name: "Singles", description: "", parentId: null }, "singles", now)
  const input = parsePortfolioInput(collection, {
    place: "binder",
    name: "Vintage",
    parentId: "singles",
    grid: "3x3",
    style: "regular",
    texture: "leather",
    coverColor: "#6e1d2c",
    spine: "Vintage",
    stickers: "[]",
    slots: "[]",
  })
  const binder = addPortfolio(collection, input, "vintage", now)
  expect(binder.binder).toMatchObject({ grid: "3x3", texture: "leather", spine: "Vintage" })
  expect(directoryOf(collection).find((node) => node.portfolio.id === "singles")?.children[0].role).toBe("binder")
  expect(placeRole(1, 0, true)).toBe("binder")

  const card = parseItemInput(collection, { kind: "card", name: "Mew ex", portfolioId: "singles", quantity: "2", purchasePrice: "20" })
  collection.items.push({ ...card, id: "mew", purchases: [{ id: "p1", date: "2026-01-01", quantity: 2, price: 20, note: "" }], market: null, priceHistory: [], createdAt: now, updatedAt: now })
  const filed = fileInBinder(collection, "vintage", "mew", now, "mew-copy")
  expect(filed.portfolioId).toBe("vintage")
  expect(filed.quantity).toBe(1)
  expect(collection.items.find((item) => item.id === "mew")?.quantity).toBe(1)
  expect(binder.binder?.slots).toContain(filed.id)

  const other = parseItemInput(collection, { kind: "card", name: "Umbreon", portfolioId: "singles", quantity: "1" })
  collection.items.push({ ...other, id: "umbreon", purchases: [{ id: "p1", date: "2026-01-01", quantity: 1, price: null, note: "" }], market: null, priceHistory: [], createdAt: now, updatedAt: now })
  expect(fileSingles(collection, "vintage", ["umbreon"], now)).toBe(1)
  expect(orderedCards(collection.items.filter((item) => item.portfolioId === "vintage"), binder.binder?.slots ?? []).map((item) => item.name)).toEqual(["Mew ex", "Umbreon"])
  expect(defaultBinder("Shelf").spine).toBe("Shelf")
})

test("a saved 1st ED tape becomes the Edition 1 stamp; other tape keeps its label", () => {
  const binder = normalizeBinder({
    stickers: [
      { id: "a", stickerId: "tape", label: "1ST ED", x: 0.3, y: 0.8, scale: 1, rotation: -8 },
      { id: "b", stickerId: "tape", label: "MINE", x: 0.5, y: 0.5, scale: 1, rotation: 0 },
      { id: "c", stickerId: "first-edition", label: "1st Edition", x: 0.2, y: 0.2, scale: 1.2, rotation: 0 },
    ],
  })
  expect(binder?.stickers.map((sticker) => [sticker.stickerId, sticker.label])).toEqual([
    ["first-edition", "1st Edition"],
    ["tape", "MINE"],
    ["first-edition", "1st Edition"],
  ])
})

test("a sticker's finish survives a save, and a sticker saved before finishes still loads", () => {
  const raw = JSON.stringify([
    { id: "a", stickerId: "pokeball", label: "Pokéball", x: 0.3, y: 0.4, scale: 1, rotation: 10, finish: "holo" },
    { id: "b", stickerId: "star", label: "Star", x: 0.6, y: 0.6, scale: 1.2, rotation: 0 },
    { id: "c", stickerId: "fire", label: "Fire", x: 0.5, y: 0.5, scale: 1, rotation: 0, finish: "glitter" },
  ])
  const first = binderFromRaw({ place: "binder", grid: "3x3", style: "regular", texture: "leather", coverColor: "#141414", spine: "", stickers: raw, slots: "[]" })
  expect(first?.stickers.map((sticker) => sticker.finish)).toEqual(["holo", undefined, undefined])
  expect(first?.stickers[1]).not.toHaveProperty("finish")
  const again = normalizeBinder(JSON.parse(JSON.stringify(first)))
  expect(again?.stickers).toEqual(first?.stickers)
})

test("binders take raw singles only, and graded or sealed already in one moves out", () => {
  const now = "2026-06-01T00:00:00.000Z"
  const collection = emptyCollection()
  addPortfolio(collection, { name: "Singles", description: "", parentId: null }, "singles", now)
  addPortfolio(
    collection,
    parsePortfolioInput(collection, { place: "binder", name: "Zard", parentId: "singles", grid: "3x3", style: "regular", texture: "leather", coverColor: "#6e1d2c", spine: "", stickers: "[]", slots: "[]" }),
    "zard",
    now,
  )
  const slab = addItem(collection, parseItemInput(collection, { kind: "graded", name: "Charizard V", grader: "PSA", grade: "10", portfolioId: "singles", quantity: "1" }), "slab", now)
  const box = addItem(collection, parseItemInput(collection, { kind: "sealed", name: "151 ETB", portfolioId: "singles", quantity: "1" }), "box", now)
  expect(() => fileInBinder(collection, "zard", slab.id, now, "x")).toThrow(/binder/)
  expect(() => moveCopies(collection, box.id, "zard", 1, now, "y")).toThrow(/binder/)
  expect(() => addItem(collection, parseItemInput(collection, { kind: "graded", name: "Mew", portfolioId: "zard", quantity: "1" }), "m", now)).toThrow(/binder/)
  expect(fileSingles(collection, "zard", [slab.id, box.id], now)).toBe(0)

  // A slab filed before the rule: it leaves the binder for the shelf it sits on.
  slab.portfolioId = "zard"
  collection.portfolios.find((portfolio) => portfolio.id === "zard")!.binder!.slots = ["slab"]
  const fixed = normalizeCollection(JSON.parse(JSON.stringify(collection)))
  expect(fixed.items.find((item) => item.id === "slab")?.portfolioId).toBe("singles")
  expect(fixed.portfolios.find((portfolio) => portfolio.id === "zard")?.binder?.slots).toEqual([])
})
