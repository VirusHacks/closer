import React from 'react'
import { notFound } from 'next/navigation'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { getLatestEventByType, getNetworkSnapshot } from '@/lib/network'
import { NetworkWorkspace } from './_components/network-workspace'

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

  const [snapshot, latestWorkChanged] = await Promise.all([
    getNetworkSnapshot(params.projectId, searchParams?.chain),
    getLatestEventByType(params.projectId, 'WORK_CHANGED'),
  ])

  return (
    <NetworkWorkspace
      projectId={params.projectId}
      initialSnapshot={snapshot}
      initialCanAct={canAct}
      latestWorkChanged={latestWorkChanged}
    />
  )
}
