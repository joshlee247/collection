// The read-only exports for LLMs (/llms.txt, /collection.md, /api/collection) follow the app's own
// lock. With the passcode on, an AI tool can't sign in, so LLM_READ_KEY, when set, lets a link
// with ?key=… read these exports, and nothing else.
export const LLM_PATHS = ["/llms.txt", "/collection.md", "/api/collection"]

export function readKeyAllows(url: URL, env: Record<string, string | undefined> = process.env) {
  const expected = env.LLM_READ_KEY ?? ""
  if (expected.length < 16 || !LLM_PATHS.includes(url.pathname)) return false
  const given = url.searchParams.get("key") ?? ""
  // Compared in constant time, so the key can't be guessed a character at a time.
  let diff = given.length ^ expected.length
  for (let index = 0; index < expected.length; index += 1) {
    diff |= expected.charCodeAt(index) ^ (given.charCodeAt(index) || 0)
  }
  return diff === 0
}
