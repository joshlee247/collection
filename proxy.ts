import { NextResponse, type NextRequest } from "next/server"
import { readKeyAllows } from "./lib/llm-access"
import { authConfig, SESSION_COOKIE, verifyToken } from "./lib/session"

export async function proxy(request: NextRequest) {
  const config = authConfig()
  if (!config.enabled) return NextResponse.next()
  if (await verifyToken(request.cookies.get(SESSION_COOKIE)?.value, config.secret, Date.now())) {
    return NextResponse.next()
  }
  // The read-only LLM exports also open with the read key.
  if (readKeyAllows(request.nextUrl)) return NextResponse.next()
  // Shortcuts authenticate with IMPORT_WRITE_KEY, not the site session.
  if (request.nextUrl.pathname === "/api/import/email") return NextResponse.next()
  const { pathname, search } = request.nextUrl
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in first." }, { status: 401 })
  }
  const login = new URL("/login", request.url)
  if (pathname !== "/") login.searchParams.set("next", `${pathname}${search}`)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: ["/((?!login|_next/static|_next/image|images/|favicon\\.ico).*)"],
}
