"use client"

import { Button } from "@ui-sdk/react/button"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { logout } from "@/app/login/actions"
import type { NavData } from "@/lib/queries"
import { ItemDialog } from "./item-dialog"
import { PortfolioDialog } from "./portfolio-dialog"

const MAIN = /^\/$|^\/p\/[^/]+$/

export function TopNav({ data, canSignOut = false }: { data: NavData; canSignOut?: boolean }) {
  const pathname = usePathname()
  const main = MAIN.test(pathname)

  return (
    <>
      {!main && (
        <div className="tui-bar no-print">
          <div className="tui-titlebar">
            <span className="tui-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <p className="tui-brand">
              <span aria-hidden="true">▲ </span>
              <Link href="/">vault</Link>
            </p>
            {pathname.startsWith("/import") && <span className="tui-dim">/ import</span>}
          </div>
        </div>
      )}
      {canSignOut && (
        <form action={logout} className="no-print fixed top-3 right-3 z-40">
          <Button type="submit" className="tui-quiet" aria-label="Sign out">
            sign out
          </Button>
        </form>
      )}
      <ItemDialog options={data.options} settings={data.settings} />
      <PortfolioDialog options={data.options} nested={data.nested} />
    </>
  )
}
