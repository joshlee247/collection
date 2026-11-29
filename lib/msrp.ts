import { SEALED_TYPES, type PurchaseSettings } from "./types"

export const PC_ETB = "Pokémon Center Elite Trainer Box"

// Typical US MSRPs for current Scarlet & Violet and Mega Evolution era product. They're a
// starting point: edit them (and the tax rate) from the item form, and the changes are saved.
export const DEFAULT_MSRP: Record<string, number> = {
  "Booster Pack": 4.49,
  "Booster Bundle": 26.94,
  "Booster Box": 161.64,
  "Elite Trainer Box": 49.99,
  [PC_ETB]: 59.99,
  "Ultra Premium Collection": 119.99,
  Tin: 26.99,
  Blister: 14.99,
}

export const MSRP_TYPES = [
  ...SEALED_TYPES.filter((type) => type !== "Other").flatMap((type) =>
    type === "Elite Trainer Box" ? [type, PC_ETB] : [type]
  ),
]

export const DEFAULT_SETTINGS: PurchaseSettings = { taxRate: 0, msrp: DEFAULT_MSRP }

const round = (value: number) => Math.round(value * 100) / 100

export function normalizeSettings(raw: unknown): PurchaseSettings {
  const value = (raw ?? {}) as Partial<PurchaseSettings>
  const taxRate = Number(value.taxRate)
  const msrp: Record<string, number> = { ...DEFAULT_MSRP }
  if (value.msrp && typeof value.msrp === "object") {
    for (const type of MSRP_TYPES) {
      const price = (value.msrp as Record<string, unknown>)[type]
      if (price === null) delete msrp[type]
      else if (typeof price === "number" && Number.isFinite(price) && price > 0) msrp[type] = round(price)
    }
  }
  return { taxRate: Number.isFinite(taxRate) ? Math.min(Math.max(taxRate, 0), 25) : 0, msrp }
}

// Which MSRP applies: a Pokémon Center ETB has its own, everything else goes by product type.
export function msrpFor(name: string, sealedType: string, settings: PurchaseSettings) {
  const type =
    sealedType === "Elite Trainer Box" && /pok[eé]mon\s*center|\bpc\b/i.test(name) ? PC_ETB : sealedType
  const price = settings.msrp[type]
  return typeof price === "number" ? { type, price } : null
}

export const withTax = (price: number, taxRate: number) => round(price * (1 + taxRate / 100))
