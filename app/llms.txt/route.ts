import type { NextRequest } from "next/server"
import { hasSession } from "@/lib/auth"
import { llmsTxt } from "@/lib/llm"
import { readKeyAllows } from "@/lib/llm-access"

// Where an AI tool looks first (llmstxt.org): what this site is, and where its data is.
export async function GET(request: NextRequest) {
  const url = request.nextUrl
  if (!readKeyAllows(url) && !(await hasSession())) return new Response("Sign in first.\n", { status: 401 })
  const key = url.searchParams.get("key")
  let text = llmsTxt(url.origin)
  // Passed on, so the links work for a tool that came in with the key.
  if (key && readKeyAllows(url)) {
    text = text.replace(/\((https?:\/\/[^)]+)\)/g, (_, link: string) => `(${link}${link.includes("?") ? "&" : "?"}key=${encodeURIComponent(key)})`)
  }
  return new Response(text, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
  })
}
