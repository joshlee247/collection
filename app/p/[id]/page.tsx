import { notFound } from "next/navigation"
import { Suspense } from "react"
import { PageSkeleton } from "@/components/page-skeleton"
import { PortfolioScreen } from "@/components/portfolio-screen"
import { getPortfolioView } from "@/lib/queries"
import { viewFrom } from "@/lib/tui"

async function Portfolio({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ view?: string }>
}) {
  const { id } = await params
  const { view: viewParam } = await searchParams
  const view = await getPortfolioView(id)
  if (!view) notFound()
  return <PortfolioScreen view={view} initialView={viewFrom(viewParam, "overview")} />
}

export default function Page({ params, searchParams }: PageProps<"/p/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Portfolio params={params} searchParams={searchParams} />
    </Suspense>
  )
}
