import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, test } from "vitest"

// The detail route is a server page. Calling a function that lives in a client
// module makes Next fail the render ("This page couldn't load") for every id.
test("portfolio, folder, and bin pages resolve their view on the server", () => {
  const page = readFileSync(path.join(process.cwd(), "app/p/[id]/page.tsx"), "utf8")
  const label = readFileSync(path.join(process.cwd(), "app/p/[id]/label/page.tsx"), "utf8")
  expect(page).toContain('from "@/lib/tui"')
  expect(page).toContain('viewFrom(viewParam, "overview")')
  expect(page).not.toContain("portfolioViewFrom")
  expect(page).toContain("getPortfolioView")
  expect(label).toContain("getPortfolioView")
  expect(label).not.toContain("portfolioViewFrom")
})
