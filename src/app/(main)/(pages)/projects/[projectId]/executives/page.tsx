import React, { Suspense } from 'react'
import { getProjectById } from '../../_actions/project-actions'
import { notFound } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Crown, Loader2 } from 'lucide-react'
import { ExecutiveSummary } from './_components/executive-summary'
import { getLatestEventByType, getRoleFeedEvents, hydrateEvent } from '@/lib/network'
import type { StoredNetworkEvent } from '@/lib/network/events'
import { db } from '@/lib/db'
import { ExecutiveStatusCard } from '@/components/network/role-cards'
import { NetworkFeed } from '@/components/network/network-feed'

type Props = {
  params: { projectId: string }
}

const ExecutiveDashboardContent = async ({ projectId }: { projectId: string }) => {
  const [latestStatus, execFeedEvents, latestForecast, latestCommitment, historyRows, pendingDecisions] = await Promise.all([
    getLatestEventByType(projectId, 'STATUS_PUBLISHED').catch(() => null),
    getRoleFeedEvents(projectId, 'EXECUTIVE', 6).catch(() => []),
    getLatestEventByType(projectId, 'FORECAST_UPDATED').catch(() => null),
    getLatestEventByType(projectId, 'COMMITMENT_ASSESSED').catch(() => null),
    db.networkEvent
      .findMany({ where: { projectId, type: 'FORECAST_UPDATED' }, orderBy: { createdAt: 'desc' }, take: 12 })
      .catch(() => []),
    db.agentDecision
      .count({ where: { projectId, status: 'PENDING_HUMAN', relatedThreadId: { startsWith: 'network:' } } })
      .catch(() => 0),
  ])
  const history = historyRows.map((r) => hydrateEvent(r) as StoredNetworkEvent<'FORECAST_UPDATED'>)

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
      <div className="pt-4">
        <ExecutiveSummary
          projectId={projectId}
          status={latestStatus}
          forecast={latestForecast}
          commitment={latestCommitment}
          history={history}
          pendingDecisions={pendingDecisions}
        />
      </div>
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
      <div className="p-6 bg-background/50 backdrop-blur-lg border-b">
        <div className="flex items-center gap-4">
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
                {project.name}: on track or not, by when, and what was decided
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
