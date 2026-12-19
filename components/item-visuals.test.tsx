import { fireEvent, render, screen } from "@testing-library/react"
import { act } from "react"
import { describe, expect, test } from "vitest"
import { gradeName, Slab } from "./item-visuals"

const slab = {
  kind: "graded" as const,
  name: "Mew ex",
  set: "151",
  number: "205/165",
  imageUrl: "https://images.pokemontcg.io/sv3pt5/205_hires.png",
  grader: "PSA",
  grade: "10",
  certNumber: "98765432",
  sealedType: "",
}

describe("slabs", () => {
  test("grades read like the label on a real slab", () => {
    expect(gradeName("PSA", "10")).toBe("Gem Mt")
    expect(gradeName("TAG", "10")).toBe("Gem Mint")
    expect(gradeName("TAG", "9.5")).toBe("Gem Mint")
    expect(gradeName("PSA", "8")).toBe("NM-MT")
    expect(gradeName("CGC", "")).toBe("")
  })

  test("a PSA card sits in the photographed slab with its label printed on", () => {
    const { container } = render(<Slab item={slab} />)
    expect(container.querySelector('img[src="/images/slab-templates/psa.webp"]')).toBeTruthy()
    expect(screen.getByText("GEM MT")).toBeTruthy()
    expect(screen.getByText("Pokemon 151")).toBeTruthy()
    expect(screen.getByText("#205")).toBeTruthy()
    expect(screen.getByText("98765432")).toBeTruthy()
    expect(container.querySelector(`img[src="${slab.imageUrl}"]`)).toBeTruthy()
  })

  test("a TAG card uses the TAG slab with a QR code", () => {
    const { container } = render(<Slab item={{ ...slab, grader: "TAG", certNumber: "R7601387" }} />)
    expect(container.querySelector('img[src="/images/slab-templates/tag.webp"]')).toBeTruthy()
    expect(screen.getByText("Gem Mint")).toBeTruthy()
    expect(container.querySelector('svg[shape-rendering="crispEdges"] path')).toBeTruthy()
  })

  test("other graders get a drawn slab", () => {
    render(<Slab item={{ ...slab, grader: "CGC", grade: "9.5" }} />)
    expect(screen.getByText("CGC")).toBeTruthy()
    expect(screen.getByText("98765432")).toBeTruthy()
  })

  test("a photo of a slab is shown as it is", () => {
    const { container } = render(<Slab item={{ ...slab, imageUrl: "/images/slabs/mew_ex_cn_psa_10.webp" }} />)
    expect(screen.queryByText("GEM MT")).toBeNull()
    expect(container.querySelector('img[src*="slab-templates"]')).toBeNull()
  })
})

describe("3D slab", () => {
  test("shows the card on the front and can be turned from the keyboard", async () => {
    const { Slab3D } = await import("./slab-3d")
    const { container } = render(<Slab3D item={slab} />)
    const model = screen.getByRole("group", { name: /PSA 10 Mew ex/ })
    expect(model.getAttribute("tabindex")).toBe("0")
    expect(container.querySelector(`.slab-3d__front img[src="${slab.imageUrl}"]`)).toBeTruthy()
    expect(container.querySelector(".slab-3d__back")?.textContent).toContain("Cert 98765432")
    expect(container.querySelectorAll(".slab-3d__edge")).toHaveLength(4)
    expect(screen.getByRole("group", { name: "Slab zoom" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Zoom in" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Reset zoom" }).textContent).toBe("100%")
  })

  test("zoom buttons and keys change the slab zoom and stay in range", async () => {
    const { Slab3D } = await import("./slab-3d")
    render(<Slab3D item={slab} />)
    const model = screen.getByRole("group", { name: /PSA 10 Mew ex/ })
    act(() => screen.getByRole("button", { name: "Zoom in" }).click())
    expect(screen.getByRole("button", { name: "Reset zoom" }).textContent).not.toBe("100%")
    act(() => fireEvent.keyDown(model, { key: "-" }))
    act(() => screen.getByRole("button", { name: "Reset zoom" }).click())
    expect(screen.getByRole("button", { name: "Reset zoom" }).textContent).toBe("100%")
    act(() => fireEvent.keyDown(model, { key: "+" }))
    expect(screen.getByRole("button", { name: "Reset zoom" }).textContent).not.toBe("100%")
    act(() => fireEvent.keyDown(model, { key: "0" }))
    expect(screen.getByRole("button", { name: "Reset zoom" }).textContent).toBe("100%")
    for (let i = 0; i < 12; i++) act(() => screen.getByRole("button", { name: "Zoom in" }).click())
    expect(screen.getByRole("button", { name: "Reset zoom" }).textContent).toBe("260%")
    expect(screen.getByRole("button", { name: "Zoom in" })).toHaveProperty("disabled", true)
    for (let i = 0; i < 16; i++) act(() => screen.getByRole("button", { name: "Zoom out" }).click())
    expect(screen.getByRole("button", { name: "Reset zoom" }).textContent).toBe("72%")
    expect(screen.getByRole("button", { name: "Zoom out" })).toHaveProperty("disabled", true)
  })
})
