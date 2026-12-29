// @vitest-environment node
import { describe, expect, test } from "vitest"
import { bearerToken, importKeyConfigured, importKeyMatches, importRequestAllows } from "./import-auth"

const key = "a".repeat(32)

describe("import auth", () => {
  test("A1/A2: missing or wrong bearer is rejected", async () => {
    expect(await importRequestAllows(null, { IMPORT_WRITE_KEY: key })).toBe(false)
    expect(await importRequestAllows("Bearer wrong-key-wrong-key-wrong-key", { IMPORT_WRITE_KEY: key })).toBe(false)
    expect(bearerToken("Bearer " + key)).toBe(key)
  })

  test("an unset or short key refuses every request", async () => {
    expect(importKeyConfigured({})).toBe(false)
    expect(importKeyConfigured({ IMPORT_WRITE_KEY: "short" })).toBe(false)
    expect(await importRequestAllows(`Bearer ${key}`, {})).toBe(false)
    expect(await importKeyMatches(key, "")).toBe(false)
  })

  test("A3: the matching bearer is accepted", async () => {
    expect(await importRequestAllows(`Bearer ${key}`, { IMPORT_WRITE_KEY: key })).toBe(true)
  })
})
