import React, { Suspense } from 'react'
import { getProjectById } from '../../_actions/project-actions'
import { notFound } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Crown, ArrowLeft, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { getResourcePlanningData } from '../project-manager/resource-planning/_actions/resource-actions'
import ExecutiveDashboardClient from './_components/executive-dashboard-client'
import { getLatestEventByType, getRoleFeedEvents } from '@/lib/network'
import { ExecutiveStatusCard } from '@/components/network/role-cards'
import { NetworkFeed } from '@/components/network/network-feed'

type Props = {
  params: { projectId: string }
}

const ExecutiveDashboardContent = async ({ projectId }: { projectId: string }) => {
  const [result, latestStatus, execFeedEvents] = await Promise.all([
    getResourcePlanningData(projectId),
    getLatestEventByType(projectId, 'STATUS_PUBLISHED').catch(() => null),
    getRoleFeedEvents(projectId, 'EXECUTIVE', 6).catch(() => []),
  ])

  return (
    <>
      <div className="grid grid-cols-1 gap-4 px-6 pt-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <ExecutiveStatusCard projectId={projectId} event={latestStatus} />
        <NetworkFeed
          projectId={projectId}
          events={execFeedEvents}
          title="Executive network feed"
        />
      </div>
      {result.error || !result.data ? (
        <div className="p-6 text-center text-muted-foreground">
          No resource planning data available yet.
        </div>
      ) : (
        <ExecutiveDashboardClient data={result.data} />
      )}
    </>
  )
}

const ExecutiveDashboard = async ({ params }: Props) => {
  const { data: project, error } = await getProjectById(params.projectId)

  if (error || !project) {
    notFound()
  }

  return (
    <div className="flex flex-col relative">
      <div className="sticky top-0 z-[10] p-6 bg-background/50 backdrop-blur-lg border-b">
        <div className="flex items-center gap-4">
          <Link href="/projects">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-amber-500/10">
              <Crown className="h-6 w-6 text-amber-500" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold">Executive Dashboard</h1>
                <Badge variant="secondary" className="font-mono text-sm">
                  {project.key}
                </Badge>
              </div>
              <p className="text-muted-foreground text-sm">
                {project.name} — High-level delivery intelligence & resource insights
              </p>
            </div>
          </div>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="flex items-center justify-center flex-1 py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <ExecutiveDashboardContent projectId={params.projectId} />
      </Suspense>
    </div>
  )
}

export default ExecutiveDashboard
