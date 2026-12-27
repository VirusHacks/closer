import React from 'react'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { db } from '@/lib/db'
import { loadProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import { NEXT_RELEASE_SPRINT_NAME } from '@/lib/network/constants'
import { hydrateEvent } from '@/lib/network/runner'
import type { StoredNetworkEvent } from '@/lib/network/events'
import { getAllProjectIssuesForDev, getMyPullRequests } from './_actions/developer-actions'
import { getProjectWorkflow } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/settings/workflow/_actions/workflow-actions'
import {
  DeveloperViewClient,
  type DeveloperChangedTicket,
  type DeveloperOpenPR,
  type DeveloperWorkItem,
} from './_components/developer-view-client'

type Props = {
  params: { projectId: string }
}

const STATUS_RANK: Record<string, number> = { IN_PROGRESS: 0, IN_REVIEW: 1, TODO: 2 }
const PRIORITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }
const DAY_MS = 24 * 60 * 60 * 1000

const DeveloperPage = async ({ params }: Props) => {
  let userId = ''
  let canManage = false

  try {
    const access = await requireProjectAccess(params.projectId)
    userId = access.userId
    canManage =
      access.role === 'OWNER' ||
      access.role === 'ADMIN' ||
      access.departmentRole === 'PROJECT_MANAGER'
  } catch (err) {
    if (!(err instanceof AccessError)) throw err
    if (err.code === 'UNAUTHENTICATED') redirect('/sign-in')
    const { userId: authUserId } = auth()
    const user = authUserId
      ? await db.user.findUnique({ where: { clerkId: authUserId }, select: { isSuperUser: true } })
      : null
    if (!user?.isSuperUser) notFound()
    // Super users can look, but project actions only accept members, so offer no buttons.
    userId = authUserId ?? ''
  }

  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS)

  const [bundle, myOpenRaw, allIssuesResult, workflowResult, prsResult, recentWorkEvents] =
    await Promise.all([
      loadProjectEvidenceBundle(params.projectId, {
        userId,
        role: 'DEVELOPER',
        canManage,
      }),
      db.issue.findMany({
        where: {
          projectId: params.projectId,
          assigneeId: userId,
          status: { not: 'DONE' },
          isArchived: false,
        },
        select: {
          id: true,
          number: true,
          title: true,
          status: true,
          priority: true,
          type: true,
          createdAt: true,
          externalUrl: true,
          sprint: { select: { name: true, status: true } },
        },
      }),
      getAllProjectIssuesForDev(params.projectId),
      getProjectWorkflow(params.projectId),
      getMyPullRequests(params.projectId),
      db.networkEvent.findMany({
        where: {
          projectId: params.projectId,
          type: 'WORK_CHANGED',
          createdAt: { gte: sevenDaysAgo },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ])

  // Resolve actor names for WORK_CHANGED events
  const actorIds = Array.from(
    new Set(recentWorkEvents.map((e) => e.actorId).filter((v): v is string => Boolean(v))),
  )
  const actors = actorIds.length
    ? await db.user.findMany({
        where: { clerkId: { in: actorIds } },
        select: { clerkId: true, name: true, email: true },
      })
    : []
  const actorNameMap = new Map(actors.map((a) => [a.clerkId, a.name || a.email]))

  const changedForMe: DeveloperChangedTicket[] = []
  for (const row of recentWorkEvents) {
    const ev = hydrateEvent(row) as StoredNetworkEvent<'WORK_CHANGED'>
    const mine = ev.payload.byDeveloper.find((d) => d.userId === userId)
    if (!mine) continue
    const approvedBy = ev.actorId ? (actorNameMap.get(ev.actorId) ?? 'Project manager') : 'Project manager'
    for (const iss of mine.issues) {
      changedForMe.push({
        id: iss.id,
        number: iss.number,
        title: iss.title,
        previousSprintName: iss.previousSprintName,
        newSprintName: iss.newSprintName,
        summary: ev.payload.summary,
        approvedBy,
        changedAt: ev.createdAt,
      })
    }
  }

  // Sort my open work: In progress first, then priority, then age (oldest first)
  // Tickets a plan moved out of this release are counted separately, so they don't read as "do now".
  const isLater = (i: (typeof myOpenRaw)[number]) =>
    i.sprint?.name === NEXT_RELEASE_SPRINT_NAME && i.sprint.status === 'PLANNED'
  const myLaterCount = myOpenRaw.filter(isLater).length
  const myOpenWork: DeveloperWorkItem[] = myOpenRaw
    .filter((i) => !isLater(i))
    .map((i) => ({
      id: i.id,
      number: i.number,
      title: i.title,
      status: i.status,
      priority: i.priority,
      type: i.type,
      ageDays: Math.max(0, Math.floor((now.getTime() - i.createdAt.getTime()) / DAY_MS)),
      href: i.externalUrl ?? `/projects/${params.projectId}/project-manager/issues/${i.id}`,
      isExternal: Boolean(i.externalUrl),
      sprintName: i.sprint?.name ?? null,
    }))
    .sort((a, b) => {
      const s = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9)
      if (s !== 0) return s
      const p = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9)
      if (p !== 0) return p
      return b.ageDays - a.ageDays
    })

  // Workflow transitions map
  const transitionMap: Record<string, string[]> = {}
  if (workflowResult.data) {
    workflowResult.data.statuses.forEach((status: { status: string }) => {
      transitionMap[status.status] = []
    })
    workflowResult.data.transitions.forEach(
      (t: { fromStatus: { status: string }; toStatus: { status: string } }) => {
        const fromStatus = t.fromStatus.status
        const toStatus = t.toStatus.status
        if (!transitionMap[fromStatus]) transitionMap[fromStatus] = []
        transitionMap[fromStatus].push(toStatus)
      },
    )
  }

  const openPrs: DeveloperOpenPR[] = [
    ...(prsResult.data?.inReview ?? []),
    ...(prsResult.data?.draft ?? []),
  ].map((pr: any) => ({
    number: pr.number,
    title: pr.title,
    html_url: pr.html_url,
    draft: pr.draft,
  }))

  return (
    <DeveloperViewClient
      projectId={params.projectId}
      projectKey={bundle.project.key}
      changedForMe={changedForMe}
      myOpenWork={myOpenWork}
      myLaterCount={myLaterCount}
      staleness={bundle.staleness}
      openPrs={openPrs}
      targetDate={bundle.events.latestForecast?.payload.targetDate ?? bundle.project.targetDate}
      targetChance={bundle.evidence.targetChance}
      dateSafe={bundle.evidence.dateSafe}
      workLeft={bundle.evidence.workLeft}
      tuned={bundle.tuned}
      allProjectIssues={(allIssuesResult.data ?? []) as any}
      allowedTransitions={transitionMap}
    />
  )
}

export default DeveloperPage
