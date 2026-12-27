'use client'

import React from 'react'
import IssueCard from '@/app/(main)/(pages)/projects/[projectId]/project-manager/issues/_components/issue-card'
import { TicketFilters } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/issues/_components/ticket-filters'
import { WorkBar } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/_components/work-bar'
import {
  TeamClient,
  type TeamPersonRow,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/team/_components/team-client'
import DevKanbanBoard from '@/app/(main)/(pages)/projects/[projectId]/developer/_components/dev-kanban-board'
import { buildTeamFinished, buildTeamLoad } from '@/lib/evidence/metrics'
import { matchesTicketFilters, type TicketFilters as Filters } from '@/lib/tickets/filters'
import type { IssuePriority, IssueStatus, IssueType } from '@/lib/types'

const PEOPLE = [
  { userId: 'u-asha', name: 'Asha' },
  { userId: 'u-marco', name: 'Marco' },
]
const person = (i: number) => ({ clerkId: PEOPLE[i].userId, name: PEOPLE[i].name, email: '', profileImage: null })

const TICKETS: Array<{
  id: string
  number: number
  title: string
  type: IssueType
  status: IssueStatus
  priority: IssuePriority
  assignee: ReturnType<typeof person> | null
}> = [
  { id: 't1', number: 1, title: 'Payment fails for saved cards when the bank asks for a second confirmation', type: 'BUG', status: 'TODO', priority: 'CRITICAL', assignee: null },
  { id: 't2', number: 2, title: 'Export invoices', type: 'STORY', status: 'IN_PROGRESS', priority: 'HIGH', assignee: person(0) },
  { id: 't3', number: 3, title: 'Update help text', type: 'TASK', status: 'IN_REVIEW', priority: 'LOW', assignee: person(1) },
  { id: 't4', number: 4, title: 'Login page', type: 'TASK', status: 'DONE', priority: 'CRITICAL', assignee: person(0) },
]

export function TicketsPreview({ projectId, projectKey, filters }: { projectId: string; projectKey: string; filters: Filters }) {
  const shown = TICKETS.filter((t) => matchesTicketFilters(t, filters, projectKey))
  return (
    <>
      <WorkBar projectId={projectId} activeView="issues" />
      <div className="flex flex-col gap-4 px-4 py-4 sm:px-6">
        <TicketFilters filters={filters} people={PEOPLE} shown={shown.length} total={TICKETS.length} />
        {shown.map((t) => (
          <IssueCard
            key={t.id}
            {...t}
            description={null}
            projectId={projectId}
            projectKey={projectKey}
            people={PEOPLE}
            canEdit
            canManage
            inRecommendedPlan={t.id === 't3'}
          />
        ))}
      </div>
    </>
  )
}

export function DevBoardPreview({ projectId, projectKey }: { projectId: string; projectKey: string }) {
  const issues = TICKETS.map((t) => ({ ...t, sprint: null, parent: null, _count: { children: 0 } }))
  return <DevKanbanBoard issues={issues as any} projectId={projectId} projectKey={projectKey} allowedTransitions={{}} />
}

export function TeamPreview({ projectId }: { projectId: string }) {
  const at = '2026-12-24T09:00:00.000Z'
  const row = (i: number, planned: number | null, capacity: number | null): TeamPersonRow => ({
    userId: PEOPLE[i].userId,
    name: PEOPLE[i].name,
    role: 'developer',
    openCount: 12 - i * 4,
    inProgressCount: 2,
    finishedEvidence: buildTeamFinished(projectId, 9 + i, at),
    loadEvidence: buildTeamLoad(projectId, planned, capacity, at),
    hasAllocation: planned !== null,
    allocatedHours: planned,
    capacityHours: capacity,
    hourlyRate: planned === null ? null : 90,
    overByHours: planned !== null && capacity !== null && planned > capacity ? planned - capacity : null,
  })
  return <TeamClient projectId={projectId} rows={[row(0, 44, 40), row(1, null, null)]} overCount={1} enteredCount={1} canEditRates />
}
