import { expect, test } from "vitest"
import type { BinderSticker } from "./types"
import { clampToPanel, coverTone, duplicateSticker, grainAlpha, inStickerSpace, isLightCover, newSticker, reorder } from "./stickers"

const close = ([x, y]: [number, number], [ex, ey]: [number, number]) => {
  expect(x).toBeCloseTo(ex, 6)
  expect(y).toBeCloseTo(ey, 6)
}

test("light fixed to the cover stays put as a sticker turns and grows", () => {
  close(inStickerSpace(0, 1, 0.3, 0.5), [0.3, 0.5])
  // Turned a quarter, "down the cover" runs along the sticker's own x axis.
  close(inStickerSpace(90, 1, 0, 1), [1, 0])
  close(inStickerSpace(90, 1, 1, 0), [0, -1])
  close(inStickerSpace(0, 2, 0.4, 0.2), [0.2, 0.1])
  close(inStickerSpace(-90, 2, 0, 1), [-0.5, 0])
})

const sticker = (id: string): BinderSticker => ({ id, stickerId: "star", label: "Star", x: 0.5, y: 0.5, scale: 1, rotation: 0 })

test("layer order is paint order", () => {
  const stack = ["a", "b", "c", "d"].map(sticker)
  const ids = (list: BinderSticker[]) => list.map((item) => item.id)
  expect(ids(reorder(stack, "b", "front"))).toEqual(["a", "c", "d", "b"])
  expect(ids(reorder(stack, "c", "back"))).toEqual(["c", "a", "b", "d"])
  expect(ids(reorder(stack, "b", "forward"))).toEqual(["a", "c", "b", "d"])
  expect(ids(reorder(stack, "b", "backward"))).toEqual(["b", "a", "c", "d"])
  expect(reorder(stack, "a", "back")).toBe(stack)
  expect(reorder(stack, "nope", "front")).toBe(stack)
})

test("new stickers go somewhere clear, tape has no finish, and copies stay on the panel", () => {
  const first = newSticker({ id: "pokeball", label: "Pokéball" }, [])
  expect(first.finish).toBe("gloss")
  const second = newSticker({ id: "fire", label: "Fire" }, [first])
  expect(Math.hypot(second.x - first.x, second.y - first.y)).toBeGreaterThan(0.2)
  expect(newSticker({ id: "tape-grail", label: "GRAIL" }, [])).not.toHaveProperty("finish")

  const copy = duplicateSticker({ ...first, x: 0.99, y: 0.99, finish: "foil" }, "toploader")
  expect(copy.id).not.toBe(first.id)
  expect(copy.finish).toBe("foil")
  expect(copy).toMatchObject(clampToPanel("toploader", 2, 2))
})

test("grain and lettering adapt to how light the cover is", () => {
  expect(grainAlpha("#141414")).toBeCloseTo(1, 2)
  expect(grainAlpha("#c4b49a")).toBeLessThan(0.6)
  expect(grainAlpha("#ffffff")).toBe(0.45)
  expect(isLightCover("#c4b49a")).toBe(true)
  expect(isLightCover("#1c3d6e")).toBe(false)
  expect(coverTone({ texture: "holo", coverColor: "#4c1d95" })).not.toBe("#4c1d95")
  expect(coverTone({ texture: "leather", coverColor: "#4c1d95" })).toBe("#4c1d95")
})
