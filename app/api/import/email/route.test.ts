// @vitest-environment node
import { mkdtemp, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import { handleEmailImport as POST } from "@/lib/email-handler"

const key = "test-import-write-key-32chars!!x"
const text = [
  "retailer: Pokémon Center",
  "date: 2026-12-29",
  "taxRate: 0",
  "item: 151 Elite Trainer Box | 1 | 65.62 | sealed",
].join("\n")
const payload = { text, orderHash: "c".repeat(64) }

async function post(body: unknown, authorization?: string) {
  return POST(
    new NextRequest("http://localhost/api/import/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(authorization ? { authorization } : {}),
      },
      body: JSON.stringify(body),
    })
  )
}

describe("POST /api/import/email", () => {
  const previous = { key: process.env.IMPORT_WRITE_KEY, file: process.env.COLLECTION_DATA_FILE }

  beforeEach(async () => {
    process.env.IMPORT_WRITE_KEY = key
    process.env.COLLECTION_DATA_FILE = path.join(await mkdtemp(path.join(tmpdir(), "vault-email-")), "collection.json")
    delete process.env.DATABASE_URL
    delete process.env.POSTGRES_URL
  })

  afterEach(() => {
    process.env.IMPORT_WRITE_KEY = previous.key
    process.env.COLLECTION_DATA_FILE = previous.file
  })

  test("missing or wrong keys return 401 with a message", async () => {
    const missing = await post(payload)
    const wrong = await post(payload, "Bearer nope")
    expect(missing.status).toBe(401)
    expect(wrong.status).toBe(401)
    expect(typeof (await missing.json()).message).toBe("string")
    expect(typeof (await wrong.json()).message).toBe("string")
  })

  test("a valid key adds the purchase and stores no order number", async () => {
    const response = await post(payload, `Bearer ${key}`)
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.status).toBe("added")
    expect(typeof body.message).toBe("string")
    const saved = JSON.parse(await readFile(process.env.COLLECTION_DATA_FILE!, "utf8"))
    expect(saved.items[0].purchases[0].price).toBe(65.62)
    expect(saved.items[0].purchases[0].note).toBe("Pokémon Center")
    expect(JSON.stringify(saved)).not.toContain("orderId")
    expect(saved.emailImports[0].shipping).toBeUndefined()
    expect(saved.emailImports[0].subject).toBeUndefined()
  })

  test("a second POST of the same hash is a duplicate", async () => {
    await post(payload, `Bearer ${key}`)
    const again = await post(payload, `Bearer ${key}`)
    expect(await again.json()).toMatchObject({ status: "duplicate" })
  })

  test("raw email text and an order number are refused", async () => {
    const raw = await post({ ...payload, subject: "Order" }, `Bearer ${key}`)
    const order = await post({ ...payload, text: `1020\n${text}` }, `Bearer ${key}`)
    expect(raw.status).toBe(422)
    expect(order.status).toBe(422)
    expect(typeof (await raw.json()).message).toBe("string")
    expect(typeof (await order.json()).message).toBe("string")
  })

  test("an oversized body is refused", async () => {
    const response = await post({ ...payload, text: "x".repeat(20_000) }, `Bearer ${key}`)
    expect(response.status).toBe(413)
    expect(typeof (await response.json()).message).toBe("string")
  })

  test("confirm accepts the string true", async () => {
    const tied = {
      text: text.replace("151 Elite Trainer Box", "Booster Bundle"),
      orderHash: "d".repeat(64),
    }
    const preview = await post(tied, `Bearer ${key}`)
    expect((await preview.json()).status).toBe("needsReview")
    const confirmed = await post({ ...tied, confirm: "true" }, `Bearer ${key}`)
    expect((await confirmed.json()).status).toBe("added")
  })

  test("an unset key refuses the request", async () => {
    delete process.env.IMPORT_WRITE_KEY
    const refused = await post(payload, `Bearer ${key}`)
    expect(refused.status).toBe(401)
    expect(typeof (await refused.json()).message).toBe("string")
  })
})
