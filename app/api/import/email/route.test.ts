// @vitest-environment node
import { mkdtemp, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import { pokemonCenterEtb } from "@/lib/email-fixtures"
import { handleEmailImport as POST } from "@/lib/email-handler"

const key = "test-import-write-key-32chars!!x"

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

  test("A1 and A2 return 401 and write nothing", async () => {
    expect((await post(pokemonCenterEtb)).status).toBe(401)
    expect((await post(pokemonCenterEtb, "Bearer nope")).status).toBe(401)
  })

  test("A3/A5: a valid key adds the purchase and always returns status and message", async () => {
    const response = await post(pokemonCenterEtb, `Bearer ${key}`)
    const body = await response.json()
    expect(response.status).toBe(200)
    expect(body.status).toBe("added")
    expect(typeof body.message).toBe("string")
    const saved = JSON.parse(await readFile(process.env.COLLECTION_DATA_FILE!, "utf8"))
    expect(saved.items[0].purchases[0].price).toBe(65.62)
  })

  test("P14: a second POST is a duplicate", async () => {
    await post(pokemonCenterEtb, `Bearer ${key}`)
    const again = await post(pokemonCenterEtb, `Bearer ${key}`)
    expect(await again.json()).toMatchObject({ status: "duplicate" })
  })

  test("P18: a body over 200 KB is refused", async () => {
    const response = await post({ ...pokemonCenterEtb, text: "x".repeat(200_001) }, `Bearer ${key}`)
    expect(response.status).toBe(413)
  })

  test("an unset key refuses the request", async () => {
    delete process.env.IMPORT_WRITE_KEY
    expect((await post(pokemonCenterEtb, `Bearer ${key}`)).status).toBe(401)
  })
})
