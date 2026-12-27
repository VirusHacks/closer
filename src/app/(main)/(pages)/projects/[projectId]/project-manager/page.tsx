import React from 'react'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { db } from '@/lib/db'
import { loadProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import { ManagerHomeClient } from './_components/manager-home-client'

type Props = {
  params: { projectId: string }
}

const ProjectManagerHomePage = async ({ params }: Props) => {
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

  const bundle = await loadProjectEvidenceBundle(params.projectId, {
    userId,
    role: 'PROJECT_MANAGER',
    canManage,
    canEditTickets,
  })

  return (
    <ManagerHomeClient
      projectId={params.projectId}
      headlineState={bundle.headlineState}
      targetDate={bundle.events.latestForecast?.payload.targetDate ?? bundle.project.targetDate}
      targetChance={bundle.evidence.targetChance}
      dateSafe={bundle.evidence.dateSafe}
      dateEven={bundle.evidence.dateEven}
      workLeft={bundle.evidence.workLeft}
      finishedTickets={bundle.counts.finishedTickets}
      tuned={bundle.tuned}
      staleness={bundle.staleness}
      jiraSync={bundle.jiraSync}
      attention={bundle.attention}
      checkedSummary={bundle.checkedSummary}
      sinceLastCheck={bundle.sinceLastCheck}
      setupFlags={bundle.setupFlags}
      canManage={canManage}
    />
  )
}

export default ProjectManagerHomePage
