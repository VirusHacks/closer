import React, { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import { notFound } from 'next/navigation'
import IssuesList from './_components'
import type { TicketFilters } from '@/lib/tickets/filters'
import { WorkBar } from '../_components/work-bar'
import { getProjectById } from '../../../_actions/project-actions'

type Props = {
  params: { projectId: string }
  searchParams?: TicketFilters
}

const IssuesPage = async ({ params, searchParams }: Props) => {
  const { data: project, error } = await getProjectById(params.projectId)

  if (error || !project) {
    notFound()
  }

  return (
    <div className="flex flex-col relative">
      <Suspense fallback={null}>
        <WorkBar projectId={params.projectId} activeView="issues" />
      </Suspense>

      <Suspense
        fallback={
          <div className="flex items-center justify-center mt-28">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <IssuesList projectId={params.projectId} filters={searchParams} />
      </Suspense>
    </div>
  )
}

export default IssuesPage
