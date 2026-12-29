import { applyEmailImport } from "./email-import"
import { EMAIL_TEXT_LIMIT, parseEmailOrder } from "./email-parse"
import { importKeyConfigured, importRequestAllows } from "./import-auth"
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
  if (length > EMAIL_TEXT_LIMIT + 8_000) {
    return json({ status: "failed", message: "That email is too large to import." }, 413)
  }

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return json(
      {
        status: "failed",
        message: "Couldn't read product and price from this email. Copy the email text and try Add order from clipboard.",
      },
      422
    )
  }
  const body = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  const text = typeof body.text === "string" ? body.text : ""
  if (text.length > EMAIL_TEXT_LIMIT) {
    return json({ status: "failed", message: "That email is too large to import." }, 413)
  }

  const parsed = parseEmailOrder({
    subject: typeof body.subject === "string" ? body.subject : "",
    sender: typeof body.sender === "string" ? body.sender : "",
    receivedAt: typeof body.receivedAt === "string" ? body.receivedAt : "",
    text,
  })
  if (!parsed.ok) {
    return json({ status: parsed.status, message: parsed.message, lines: [], skipped: [] }, parsed.http)
  }

  const { default: products } = await import("@/imports/collectr-sealed.json")
  const catalog = sealedCatalog()
  const result = await mutateStore((collection) =>
    applyEmailImport(collection, parsed.order, {
      match: productMatcher(catalog, products as CollectrProduct[]),
      catalog,
      market: (id) => catalog.market.get(id) ?? null,
      now: new Date().toISOString(),
      confirm: body.confirm === true,
    })
  )
  if (result.status === "added") await refreshImportedPrices()
  return json(result)
}
