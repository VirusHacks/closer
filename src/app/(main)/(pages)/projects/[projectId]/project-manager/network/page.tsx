import React from 'react'
import { notFound } from 'next/navigation'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { getLatestEventByType, getNetworkSnapshot } from '@/lib/network'
import { NetworkWorkspace } from './_components/network-workspace'
import { db } from '@/lib/db'
import type { JiraSourceSummary } from '@/components/jira/jira-source-badge'

export const dynamic = 'force-dynamic'

type Props = {
  params: { projectId: string }
  searchParams?: { chain?: string }
}

export default async function AgentNetworkPage({ params, searchParams }: Props) {
  let canAct = false
  try {
    const access = await requireProjectAccess(params.projectId)
    canAct =
      access.role === 'OWNER' ||
      access.role === 'ADMIN' ||
      access.departmentRole === 'PROJECT_MANAGER'
  } catch (err) {
    if (err instanceof AccessError && (err.code === 'NOT_FOUND' || err.code === 'FORBIDDEN')) {
      notFound()
    }
    throw err
  }

  const [snapshot, latestWorkChanged, jira] = await Promise.all([
    getNetworkSnapshot(params.projectId, searchParams?.chain),
    getLatestEventByType(params.projectId, 'WORK_CHANGED'),
    db.jiraConnection.findUnique({
      where: { projectId: params.projectId },
      select: { jiraProjectKey: true, baseUrl: true, mode: true, currentVersion: true, lastSyncedAt: true, lastSyncStatus: true },
    }),
  ])
  const jiraSource: JiraSourceSummary | null = jira
    ? {
        jiraProjectKey: jira.jiraProjectKey,
        host: new URL(jira.baseUrl).host,
        mode: jira.mode,
        currentVersion: jira.currentVersion,
        lastSyncedAt: jira.lastSyncedAt?.toISOString() ?? null,
        lastSyncStatus: jira.lastSyncStatus,
      }
    : null

  return (
    <NetworkWorkspace
      projectId={params.projectId}
      initialSnapshot={snapshot}
      initialCanAct={canAct}
      latestWorkChanged={latestWorkChanged}
      jiraSource={jiraSource}
    />
  )
}
