import React from 'react'
import { db } from '@/lib/db'
import { ProjectNav } from './_components/project-nav'
import { loadProjectAccess } from './_components/load-project-access'

/**
 * Shared project bar: Projects / Name KEY [Replay], View as menu, Settings gear,
 * and (for Manager only) the 4 tabs: Home, Plan (with waiting count), Work, Team.
 */
export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: { projectId: string }
}) {
  const [{ project, myRoute }, pendingDecisionsCount, jiraConn] = await Promise.all([
    loadProjectAccess(params.projectId),
    db.agentDecision
      .count({
        where: {
          projectId: params.projectId,
          status: 'PENDING_HUMAN',
          relatedThreadId: { startsWith: 'network:' },
          // Alternatives to the recommended plan are the same decision, so they don't add to the count.
          actionPayload: { path: ['recommended'], equals: true },
        },
      })
      .catch(() => 0),
    db.jiraConnection
      .findUnique({
        where: { projectId: params.projectId },
        select: { mode: true },
      })
      .catch(() => null),
  ])

  return (
    <div className="flex min-h-full flex-col">
      <ProjectNav
        projectId={params.projectId}
        name={project.name}
        projectKey={project.key}
        myRoute={myRoute}
        pendingDecisionsCount={pendingDecisionsCount}
        isReplay={jiraConn?.mode === 'replay'}
      />
      {children}
    </div>
  )
}
