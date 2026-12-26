import React from 'react'
import { getProjectById } from '../../_actions/project-actions'
import { notFound } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Code, ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import {
  getMyAssignedIssues,
  getAllProjectIssuesForDev,
  getDevStats,
  getDeveloperVelocity,
  getMyCodeQualityMetrics,
  getFocusTimeAnalysis,
  getMyBlockers,
  getAttentionItems,
  getMyPullRequests,
  getBuildStatuses,
  getDeploymentStatus,
} from './_actions/developer-actions'
import { getProjectWorkflow } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/settings/workflow/_actions/workflow-actions'
import DeveloperDashboardClient from './_components/developer-dashboard-client'
import DevAssistantChat from '@/components/dev-assistant-chat'
import { auth } from '@clerk/nextjs/server'
import { getLatestEventByType, getRoleFeedEvents } from '@/lib/network'
import { DeveloperWorkChangedCard } from '@/components/network/role-cards'
import { NetworkFeed } from '@/components/network/network-feed'

type Props = {
  params: { projectId: string }
}

const DeveloperPage = async ({ params }: Props) => {
  const { userId } = auth()
  const [
    projectResult,
    issuesResult,
    allIssuesResult,
    statsResult,
    workflowResult,
    velocityResult,
    codeQualityResult,
    focusTimeResult,
    blockersResult,
    attentionResult,
    prsResult,
    buildsResult,
    deploymentResult,
    devFeedEvents,
    latestWorkChanged,
  ] = await Promise.all([
    getProjectById(params.projectId),
    getMyAssignedIssues(params.projectId),
    getAllProjectIssuesForDev(params.projectId),
    getDevStats(params.projectId),
    getProjectWorkflow(params.projectId),
    getDeveloperVelocity(params.projectId),
    getMyCodeQualityMetrics(params.projectId),
    getFocusTimeAnalysis(params.projectId),
    getMyBlockers(params.projectId),
    getAttentionItems(params.projectId),
    getMyPullRequests(params.projectId),
    getBuildStatuses(params.projectId),
    getDeploymentStatus(params.projectId),
    getRoleFeedEvents(params.projectId, 'DEVELOPER', 6).catch(() => []),
    getLatestEventByType(params.projectId, 'WORK_CHANGED').catch(() => null),
  ])

  const { data: project, error: projectError } = projectResult

  if (projectError || !project) {
    notFound()
  }

  // Build transition map
  const transitionMap: Record<string, string[]> = {}
  if (workflowResult.data) {
    workflowResult.data.statuses.forEach((status: { status: string }) => {
      transitionMap[status.status] = []
    })
    workflowResult.data.transitions.forEach((t: { fromStatus: { status: string }; toStatus: { status: string } }) => {
      const fromStatus = t.fromStatus.status
      const toStatus = t.toStatus.status
      if (!transitionMap[fromStatus]) {
        transitionMap[fromStatus] = []
      }
      transitionMap[fromStatus].push(toStatus)
    })
  }

  return (
    <div className="flex flex-col relative h-full">
      {/* Header */}
      <div className="sticky top-0 z-[10] p-6 bg-background/50 backdrop-blur-lg border-b">
        <div className="flex items-center gap-4">
          <Link href="/projects">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/10">
              <Code className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold">Developer View</h1>
                <Badge variant="secondary" className="font-mono text-sm">
                  {project.key}
                </Badge>
              </div>
              <p className="text-muted-foreground text-sm">
                {project.name}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Agent Network: Changes to your work & feed */}
      <div className="grid grid-cols-1 gap-4 px-6 pt-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <DeveloperWorkChangedCard
          projectId={params.projectId}
          event={latestWorkChanged}
          currentUserId={userId ?? ''}
        />
        <NetworkFeed
          projectId={params.projectId}
          events={devFeedEvents}
          title="Developer network feed"
        />
      </div>

      {/* Main Content */}
      <DeveloperDashboardClient
        projectId={params.projectId}
        projectKey={project.key}
        projectName={project.name}
        initialIssues={issuesResult.data || []}
        allProjectIssues={allIssuesResult.data || []}
        stats={statsResult.data || null}
        allowedTransitions={transitionMap}
        velocityData={velocityResult.data || null}
        codeQualityData={codeQualityResult.data || null}
        focusTimeData={focusTimeResult.data || null}
        blockersData={blockersResult.data || null}
        attentionData={attentionResult.data || null}
        prsData={prsResult.data || null}
        buildsData={buildsResult.data || null}
        deploymentData={deploymentResult.data || null}
      />

      {/* Floating AI Dev Assistant */}
      <DevAssistantChat projectId={params.projectId} projectName={project.name} />
    </div>
  )
}

export default DeveloperPage
