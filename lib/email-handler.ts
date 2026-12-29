import { applyEmailImport } from "./email-import"
import { importKeyConfigured, importRequestAllows } from "./import-auth"
import { ORDER_BODY_LIMIT, parseOrderPayload } from "./order-import"
import { productMatcher } from "./purchases"
import { sealedCatalog } from "./tcgcsv"
import { mutateStore } from "./store"
import type { CollectrProduct } from "./collectr"

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

async function refreshImportedPrices() {
  if (process.env.VITEST) return
  try {
    const { refreshPrices } = await import("@/app/actions")
    await refreshPrices()
  } catch {
    // The purchase is already saved; live prices can catch up later.
  }
}

export async function handleEmailImport(request: Request) {
  if (!importKeyConfigured()) {
    return json({ status: "failed", message: "Email import isn't set up on the vault yet." }, 401)
  }
  if (!(await importRequestAllows(request.headers.get("authorization")))) {
    return json({ status: "failed", message: "The vault key in this shortcut is wrong or missing." }, 401)
  }

  const length = Number(request.headers.get("content-length") ?? "0")
  if (length > ORDER_BODY_LIMIT) {
    return json({ status: "failed", message: "That order payload is too large." }, 413)
  }

  let raw: unknown
  try {
    const text = await request.text()
    if (text.length > ORDER_BODY_LIMIT) {
      return json({ status: "failed", message: "That order payload is too large." }, 413)
    }
    raw = JSON.parse(text)
  } catch {
    return json({ status: "failed", message: "Send the extracted order fields only." }, 422)
  }

  const parsed = parseOrderPayload(raw, new Date().toISOString().slice(0, 10))
  if (!parsed.ok) {
    return json({ status: "failed", message: parsed.message, lines: [], skipped: [] }, parsed.status)
  }

  try {
    const { default: products } = await import("@/imports/collectr-sealed.json")
    const catalog = sealedCatalog()
    const result = await mutateStore((collection) =>
      applyEmailImport(collection, parsed.order, {
        match: productMatcher(catalog, products as CollectrProduct[]),
        catalog,
        market: (id) => catalog.market.get(id) ?? null,
        now: new Date().toISOString(),
        confirm: parsed.order.confirm,
      })
    )
    if (result.status === "added") await refreshImportedPrices()
    return json(result)
  } catch {
    return json({ status: "failed", message: "Couldn't save this order. Try again." }, 500)
  }
}
