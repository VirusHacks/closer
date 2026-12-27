'use client'

import React from 'react'
import Link from 'next/link'
import { useParams, usePathname } from 'next/navigation'
import { ArrowLeft, Info } from 'lucide-react'
import { DashboardDataProvider } from './_components/DashboardDataProvider'

export default function SalesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname() ?? ''
  const params = useParams<{ projectId: string }>()
  const projectId = params?.projectId ?? ''
  const salesRoot = `/projects/${projectId}/sales`
  const isToolSubpage =
    projectId.length > 0 &&
    pathname !== salesRoot &&
    pathname !== `${salesRoot}/` &&
    pathname.startsWith(`${salesRoot}/`)

  return (
    <DashboardDataProvider>
      {isToolSubpage && (
        <div
          role="note"
          className="border-b border-white/15 bg-[#111111] px-4 py-2.5 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-300"
        >
          <span className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
            <span>This is your uploaded data. It is not part of this project&rsquo;s forecast.</span>
          </span>
          <Link
            href={salesRoot}
            className="inline-flex min-h-[24px] items-center gap-1 text-white underline underline-offset-4 hover:text-neutral-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Sales</span>
          </Link>
        </div>
      )}
      {children}
    </DashboardDataProvider>
  )
}
