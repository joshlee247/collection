import { Suspense } from "react"
import { PageSkeleton } from "@/components/page-skeleton"
import { TerminalApp } from "@/components/tui/terminal-app"
import { getDashboard } from "@/lib/queries"
import { sectionFrom, viewFrom } from "@/lib/tui"

export const metadata = { title: "Collection" }

async function Dashboard({ searchParams }: { searchParams: Promise<{ view?: string; kind?: string }> }) {
  const { view, kind } = await searchParams
  const data = await getDashboard()
  return (
    <TerminalApp
      items={data.items}
      pricing={data.pricing}
      initialView={viewFrom(view, "overview")}
      initialSection={kind ? sectionFrom(kind) : undefined}
      crumb="tui"
      scopeLabel="collection"
      directory={data.directory}
    />
  )
}

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  )
}
