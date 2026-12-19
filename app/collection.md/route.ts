import type { NextRequest } from "next/server"
import { hasSession } from "@/lib/auth"
import { buildReport, REPORT_SECTIONS, reportMarkdown, type ReportSection } from "@/lib/llm"
import { readKeyAllows } from "@/lib/llm-access"
import { today } from "@/lib/pricing"
import { readCollectionChecked } from "@/lib/store"

// The whole collection as Markdown, for Claude, Grok and other LLMs to read.
export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const collection = await readCollectionChecked(async () => readKeyAllows(url) || (await hasSession()))
  if (!collection) return new Response("Sign in first, or add ?key= with the read key.\n", { status: 401 })
  const asked = url.searchParams.get("section") ?? ""
  const section = (REPORT_SECTIONS as readonly string[]).includes(asked) ? (asked as ReportSection) : undefined
  const report = buildReport(collection, today(), new Date().toISOString(), section)
  return new Response(reportMarkdown(report, url.origin), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "private, no-store",
      // For AI tools a person points at it, not for search engines to list.
      "X-Robots-Tag": "noindex, nofollow",
    },
  })
}
