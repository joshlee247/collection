import type { NextRequest } from "next/server"
import { handleEmailImport } from "@/lib/email-handler"

export async function POST(request: NextRequest) {
  return handleEmailImport(request)
}
