import { expect, test } from "vitest"
import { directoryOf, flattenDirectory, placeRole } from "./directory"
import type { Collection } from "./types"

const now = "2026-01-01T00:00:00.000Z"

const collection: Collection = {
  pricesRefreshedAt: null,
  settings: { taxRate: 0, msrp: {} },
  emailImports: [],
  portfolios: [
    { id: "sealed", name: "Sealed", description: "", parentId: null, createdAt: now },
    { id: "shelf", name: "Top shelf", description: "", parentId: "sealed", createdAt: now },
    { id: "bin", name: "Bin 1", description: "", parentId: "shelf", createdAt: now },
    { id: "slabs", name: "Slabs", description: "", parentId: null, createdAt: now },
  ],
  items: [],
}

test("a portfolio holds folders, and a folder's leaves are bins", () => {
  const [sealed, slabs] = directoryOf(collection)
  expect(sealed.role).toBe("portfolio")
  expect(sealed.children[0].role).toBe("folder")
  expect(sealed.children[0].children[0]).toMatchObject({ role: "bin", path: "Sealed / Top shelf / Bin 1" })
  expect(slabs.role).toBe("portfolio")
  expect(slabs.children).toEqual([])
  expect(flattenDirectory([sealed]).map((node) => node.portfolio.name)).toEqual(["Sealed", "Top shelf", "Bin 1"])
  expect(placeRole(0, 0)).toBe("portfolio")
  expect(placeRole(1, 2)).toBe("folder")
  expect(placeRole(2, 0)).toBe("bin")
})
