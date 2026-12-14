import type { NextRequest } from "next/server"
import { hasSession } from "@/lib/auth"
import { buildReport, REPORT_SECTIONS, type ReportSection } from "@/lib/llm"
import { readKeyAllows } from "@/lib/llm-access"
import { today } from "@/lib/pricing"
import { readCollectionChecked } from "@/lib/store"

// The same report as /collection.md, as JSON.
export async function GET(request: NextRequest) {
  const url = request.nextUrl
  const collection = await readCollectionChecked(async () => readKeyAllows(url) || (await hasSession()))
  if (!collection) return Response.json({ error: "Sign in first, or add ?key= with the read key." }, { status: 401 })
  const asked = url.searchParams.get("section") ?? ""
  const section = (REPORT_SECTIONS as readonly string[]).includes(asked) ? (asked as ReportSection) : undefined
  const report = buildReport(collection, today(), new Date().toISOString(), section)
  return Response.json(
    {
      about:
        "Pokémon TCG collection holdings. Money in USD. valueTotal = marketEach × quantity; costTotal = paid for the copies held (null when no price was recorded); gain = valueTotal − costTotal; multiple = valueTotal ÷ costTotal; change*Percent = change in market price per copy over that many days; shareOfCollectionPercent = share of the whole collection's value. priceSource 'entered by hand' means no live price.",
      ...report,
    },
    { headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } },
  )
}
