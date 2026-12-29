const encoder = new TextEncoder()

export const IMPORT_WRITE_KEY_MIN = 32

function base64url(bytes: ArrayBuffer) {
  let text = ""
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte)
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export function importWriteKey(env: Record<string, string | undefined> = process.env) {
  return env.IMPORT_WRITE_KEY ?? ""
}

export function importKeyConfigured(env: Record<string, string | undefined> = process.env) {
  return importWriteKey(env).length >= IMPORT_WRITE_KEY_MIN
}

export function bearerToken(header: string | null) {
  if (!header) return ""
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header)
  return match?.[1] ?? ""
}

// Hashing first keeps the comparison constant-time whatever the lengths.
export async function importKeyMatches(given: string, expected: string) {
  if (!expected || expected.length < IMPORT_WRITE_KEY_MIN) return false
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(given)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ])
  return sameText(base64url(a), base64url(b))
}

export async function importRequestAllows(
  authorization: string | null,
  env: Record<string, string | undefined> = process.env
) {
  if (!importKeyConfigured(env)) return false
  return importKeyMatches(bearerToken(authorization), importWriteKey(env))
}
