import type { NextRequest } from "next/server"
import { hasSession } from "@/lib/auth"
import { searchSealed } from "@/lib/tcgcsv"

export async function GET(request: NextRequest) {
  if (!(await hasSession())) return Response.json({ error: "Sign in first." }, { status: 401 })
  const query = request.nextUrl.searchParams.get("q")?.slice(0, 80) ?? ""
  return Response.json(searchSealed(query))
}
