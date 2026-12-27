import React from 'react'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { db } from '@/lib/db'
import { loadProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import { ExecutiveView, type LastDecisionRecord } from './_components/executive-view'

type Props = {
  params: { projectId: string }
}

const ExecutiveDashboard = async ({ params }: Props) => {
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

  const [bundle, lastDecRow] = await Promise.all([
    loadProjectEvidenceBundle(params.projectId, {
      userId,
      role: 'EXECUTIVE',
      canManage,
    }),
    db.agentDecision.findFirst({
      where: {
        projectId: params.projectId,
        status: { in: ['APPROVED_BY_HUMAN', 'REJECTED_BY_HUMAN'] },
        relatedThreadId: { startsWith: 'network:' },
      },
      orderBy: { reviewedAt: 'desc' },
      select: { title: true, status: true, reviewedAt: true, actualOutcome: true },
    }),
  ])

  const lastDecision: LastDecisionRecord | null = lastDecRow
    ? {
        title: lastDecRow.title,
        status: lastDecRow.status === 'APPROVED_BY_HUMAN' ? 'Approved' : 'Rejected',
        reviewedAt: lastDecRow.reviewedAt?.toISOString() ?? null,
        summary:
          ((lastDecRow.actualOutcome as { workSummary?: string } | null)?.workSummary) ?? null,
      }
    : null

  return <ExecutiveView projectId={params.projectId} bundle={bundle} lastDecision={lastDecision} />
}

export default ExecutiveDashboard
