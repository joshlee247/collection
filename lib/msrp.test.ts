import { describe, expect, test } from "vitest"
import { DEFAULT_SETTINGS, msrpFor, normalizeSettings, PC_ETB, withTax } from "./msrp"

describe("MSRP and tax", () => {
  test("MSRP goes by product type, with Pokémon Center ETBs priced on their own", () => {
    expect(msrpFor("Prismatic Evolutions Elite Trainer Box", "Elite Trainer Box", DEFAULT_SETTINGS)).toEqual({
      type: "Elite Trainer Box",
      price: 49.99,
    })
    expect(
      msrpFor("Destined Rivals Pokemon Center Elite Trainer Box (Exclusive)", "Elite Trainer Box", DEFAULT_SETTINGS)
    ).toEqual({ type: PC_ETB, price: 59.99 })
    expect(msrpFor("Charizard ex Premium Collection", "Collection Box", DEFAULT_SETTINGS)).toBeNull()
  })

  test("tax rounds to the cent", () => {
    expect(withTax(59.99, 8.25)).toBe(64.94)
    expect(withTax(49.99, 0)).toBe(49.99)
    expect(withTax(161.64, 7.5)).toBe(173.76)
  })

  test("saved settings are cleaned up", () => {
    const settings = normalizeSettings({ taxRate: 99, msrp: { "Elite Trainer Box": 54.999, Tin: null, Case: -5, Bogus: 1 } })
    expect(settings.taxRate).toBe(25)
    expect(settings.msrp["Elite Trainer Box"]).toBe(55)
    expect(settings.msrp.Tin).toBeUndefined()
    expect(settings.msrp.Case).toBeUndefined()
    expect(settings.msrp.Bogus).toBeUndefined()
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS)
  })
})
