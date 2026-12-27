import React from 'react'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { db } from '@/lib/db'
import { buildTeamFinished, buildTeamLoad } from '@/lib/evidence'
import { NEXT_RELEASE_SPRINT_NAME } from '@/lib/network/constants'
import { TeamClient, type TeamPersonRow } from './_components/team-client'

type Props = {
  params: { projectId: string }
}

const FOUR_WEEKS_MS = 28 * 24 * 60 * 60 * 1000

export default async function ProjectManagerTeamPage({ params }: Props) {
  let canEditRates = false

  try {
    const access = await requireProjectAccess(params.projectId)
    canEditRates = access.role === 'OWNER' || access.role === 'ADMIN'
  } catch (err) {
    if (!(err instanceof AccessError)) throw err
    if (err.code === 'UNAUTHENTICATED') redirect('/sign-in')
    const { userId } = auth()
    const user = userId
      ? await db.user.findUnique({ where: { clerkId: userId }, select: { isSuperUser: true } })
      : null
    if (!user?.isSuperUser) notFound()
    // Super users can look, but project actions only accept members, so offer no buttons.
  }

  const now = new Date()
  const nowIso = now.toISOString()
  const fourWeeksAgo = new Date(now.getTime() - FOUR_WEEKS_MS)

  const [project, members, openIssues, doneChanges, totalHistoryCount, allocations] =
    await Promise.all([
      db.project.findUnique({
        where: { id: params.projectId },
        select: {
          id: true,
          owner: { select: { clerkId: true, name: true, email: true } },
        },
      }),
      db.projectMember.findMany({
        where: { projectId: params.projectId },
        include: { user: { select: { clerkId: true, name: true, email: true } } },
      }),
      db.issue.findMany({
        where: {
          projectId: params.projectId,
          status: { not: 'DONE' },
          isArchived: false,
          NOT: { sprint: { is: { status: 'PLANNED', name: NEXT_RELEASE_SPRINT_NAME } } },
        },
        select: { assigneeId: true, status: true },
      }),
      db.issueStatusChange.findMany({
        where: {
          projectId: params.projectId,
          toStatus: 'DONE',
          changedAt: { gte: fourWeeksAgo, lte: now },
        },
        select: { issueId: true, issue: { select: { assigneeId: true } } },
      }),
      db.issueStatusChange.count({ where: { projectId: params.projectId } }),
      db.resourceAllocation.findMany({
        where: { projectId: params.projectId },
        orderBy: { updatedAt: 'asc' },
      }),
    ])

  if (!project) notFound()

  // Deduplicate people (owner + members)
  const peopleMap = new Map<string, { userId: string; name: string; role: string }>()
  peopleMap.set(project.owner.clerkId, {
    userId: project.owner.clerkId,
    name: project.owner.name || project.owner.email,
    role: 'Owner',
  })
  for (const m of members) {
    peopleMap.set(m.userId, {
      userId: m.userId,
      name: m.user.name || m.user.email,
      role: m.departmentRole ? m.departmentRole.replace(/_/g, ' ').toLowerCase() : m.role.toLowerCase(),
    })
  }

  // Latest ResourceAllocation per person (matches project-data.ts)
  const allocByUser = new Map<string, (typeof allocations)[number]>()
  for (const a of allocations) {
    allocByUser.set(a.userId, a)
  }

  // Distinct issues finished per assignee in last 4 weeks from IssueStatusChange
  const finishedByUser = new Map<string, Set<string>>()
  for (const ch of doneChanges) {
    const uid = ch.issue.assigneeId
    if (!uid) continue
    if (!finishedByUser.has(uid)) finishedByUser.set(uid, new Set())
    finishedByUser.get(uid)!.add(ch.issueId)
  }

  const rows: TeamPersonRow[] = []
  let overCount = 0
  let enteredCount = 0

  for (const person of Array.from(peopleMap.values())) {
    const personOpen = openIssues.filter((i) => i.assigneeId === person.userId)
    const openCount = personOpen.length
    const inProgressCount = personOpen.filter(
      (i) => i.status === 'IN_PROGRESS' || i.status === 'IN_REVIEW',
    ).length
    const finishedCount = totalHistoryCount > 0 ? (finishedByUser.get(person.userId)?.size ?? 0) : null
    const alloc = allocByUser.get(person.userId)
    const hasAllocation = Boolean(alloc && alloc.totalCapacityHours > 0)
    const allocatedHours = hasAllocation ? alloc!.allocatedHours : null
    const capacityHours = hasAllocation ? alloc!.totalCapacityHours : null
    const overByHours =
      allocatedHours !== null && capacityHours !== null && allocatedHours > capacityHours
        ? allocatedHours - capacityHours
        : null

    if (hasAllocation) enteredCount++
    if (overByHours !== null && overByHours > 0) overCount++

    rows.push({
      userId: person.userId,
      name: person.name,
      role: person.role,
      openCount,
      inProgressCount,
      finishedEvidence: buildTeamFinished(params.projectId, finishedCount, nowIso),
      loadEvidence: buildTeamLoad(params.projectId, allocatedHours, capacityHours, nowIso),
      hasAllocation,
      allocatedHours,
      capacityHours,
      hourlyRate: alloc?.hourlyRate ?? null,
      overByHours,
    })
  }

  // Deterministic alphabetical order by name (never ranked by finished count)
  rows.sort((a, b) => a.name.localeCompare(b.name))

  return (
    <TeamClient
      projectId={params.projectId}
      rows={rows}
      overCount={overCount}
      enteredCount={enteredCount}
      canEditRates={canEditRates}
    />
  )
}
