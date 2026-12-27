import React from 'react'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { db } from '@/lib/db'
import { getForecast } from '@/lib/forecast/service'
import { loadProjectTrackRecord } from '@/lib/forecast/track-record-service'
import { getNetworkSnapshot } from '@/lib/network'
import { loadProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import { PlanClient } from './_components/plan-client'

type Props = {
  params: { projectId: string }
  searchParams?: { chain?: string }
}

export default async function ProjectManagerPlanPage({ params, searchParams }: Props) {
  let userId = ''
  let canManage = false
  let canEditTickets = false

  try {
    const access = await requireProjectAccess(params.projectId)
    userId = access.userId
    canManage =
      access.role === 'OWNER' ||
      access.role === 'ADMIN' ||
      access.departmentRole === 'PROJECT_MANAGER'
    canEditTickets = access.role !== 'VIEWER'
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

  const requestedChainId = searchParams?.chain || undefined

  const [bundle, snapshot, forecastCurveDto, trackRecord, jiraConn, sprints, actorUsers] =
    await Promise.all([
      loadProjectEvidenceBundle(params.projectId, {
        userId,
        role: 'PROJECT_MANAGER',
        canManage,
        canEditTickets,
      }),
      getNetworkSnapshot(params.projectId, requestedChainId),
      getForecast(params.projectId, { type: 'PROJECT' }).catch(() => null),
      loadProjectTrackRecord(params.projectId).catch(() => ({
        enoughData: false,
        completedSprints: 0,
        scoredCheckpoints: 0,
        p85Hits: 0,
        p85HitRate: null,
        tunedCheckpoints: 0,
        summarySentence: 'Not enough finished sprints to score our forecasts for this team yet.',
        overlapNote: 'Needs at least 3 completed sprints and 10 scored checkpoints.',
      })),
      db.jiraConnection.findUnique({
        where: { projectId: params.projectId },
        select: { writeBack: true, deferVersionName: true },
      }),
      db.sprint.findMany({
        where: { projectId: params.projectId, status: { in: ['ACTIVE', 'PLANNED'] } },
        select: {
          id: true,
          name: true,
          status: true,
          _count: { select: { issues: { where: { status: { not: 'DONE' }, isArchived: false } } } },
        },
        orderBy: [{ status: 'asc' }, { startDate: 'asc' }],
      }),
      db.projectMember.findMany({
        where: { projectId: params.projectId },
        include: { user: { select: { clerkId: true, name: true, email: true } } },
      }),
    ])

  const owner = await db.project.findUnique({
    where: { id: params.projectId },
    select: { owner: { select: { clerkId: true, name: true, email: true } } },
  })
  const userNames: Record<string, string> = {}
  if (owner?.owner) {
    userNames[owner.owner.clerkId] = owner.owner.name || owner.owner.email
  }
  for (const m of actorUsers) {
    userNames[m.user.clerkId] = m.user.name || m.user.email
  }

  return (
    <PlanClient
      projectId={params.projectId}
      projectKey={bundle.project.key}
      bundle={bundle}
      snapshot={snapshot}
      curveForecast={forecastCurveDto}
      trackRecord={trackRecord}
      jiraWriteBackEnabled={Boolean(jiraConn?.writeBack)}
      jiraDeferVersionName={jiraConn?.deferVersionName || 'Next release'}
      sprints={sprints.map((s) => ({
        id: s.id,
        name: s.name,
        status: s.status,
        openItems: s._count.issues,
      }))}
      userNames={userNames}
      canManage={canManage}
      initialChainRequested={Boolean(requestedChainId)}
    />
  )
}
