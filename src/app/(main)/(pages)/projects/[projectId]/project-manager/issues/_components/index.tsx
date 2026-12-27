import React from 'react'
import { ListTodo } from 'lucide-react'
import { db } from '@/lib/db'
import IssueCard from './issue-card'
import { TicketFilters } from './ticket-filters'
import { getAssignablePeople, getProjectIssues } from '../_actions/issue-actions'
import { AccessError, canDoWork, requireProjectAccess } from '@/lib/auth/project-access'
import { hasTicketFilters, matchesTicketFilters, type TicketFilters as TicketFilterValues } from '@/lib/tickets/filters'

type Props = {
  projectId: string
  filters?: TicketFilterValues
}

const IssuesList = async ({ projectId, filters }: Props) => {
  const filtering = hasTicketFilters(filters)
  const [{ data: issues, error, project }, people, access, pendingDecisions] = await Promise.all([
    // Subtasks sit under their parent in the full list, but a filter must be able to find them.
    getProjectIssues(projectId, { includeSubtasks: filtering }),
    getAssignablePeople(projectId),
    requireProjectAccess(projectId).catch((err) => {
      if (err instanceof AccessError) return null
      throw err
    }),
    db.agentDecision
      .findMany({
        where: {
          projectId,
          status: 'PENDING_HUMAN',
          relatedThreadId: { startsWith: 'network:' },
          // Alternatives to the recommended plan must not mark tickets.
          actionPayload: { path: ['recommended'], equals: true },
        },
        select: { actionPayload: true },
        orderBy: { createdAt: 'desc' },
      })
      .catch(() => []),
  ])

  if (error) {
    return (
      <div className="mt-28 flex text-muted-foreground items-center justify-center flex-col gap-2">
        <p>Failed to load tickets</p>
        <p className="text-sm">{error}</p>
      </div>
    )
  }

  // Identify tickets that the pending recommended plan would move
  const planPayload = pendingDecisions[0]?.actionPayload as { targetIssueIds?: string[] } | null | undefined
  const plannedIds = new Set<string>(Array.isArray(planPayload?.targetIssueIds) ? planPayload.targetIssueIds : [])

  const filtered = (issues ?? []).filter((issue) => matchesTicketFilters(issue, filters, project?.key))
  const canEdit = access ? canDoWork(access, 'edit') : false
  const canManage = access ? canDoWork(access, 'manage') : false

  return (
    <div className="relative flex flex-col gap-4 px-4 py-4 sm:px-6">
      {((issues?.length ?? 0) > 0 || filtering) && (
        <TicketFilters filters={filters ?? {}} people={people} shown={filtered.length} total={issues?.length ?? 0} />
      )}
      <section aria-label="Tickets" className="flex flex-col gap-2">
        {filtered.length ? (
          filtered.map((issue) => (
            <IssueCard
              key={issue.id}
              id={issue.id}
              number={issue.number}
              title={issue.title}
              description={issue.description}
              type={issue.type}
              status={issue.status}
              priority={issue.priority}
              projectId={projectId}
              projectKey={project?.key || ''}
              assignee={issue.assignee}
              subtaskCount={issue._count.children}
              people={people}
              canEdit={canEdit}
              canManage={canManage}
              inRecommendedPlan={plannedIds.has(issue.id)}
            />
          ))
        ) : (
          <div className="mt-20 flex text-muted-foreground items-center justify-center flex-col gap-3">
            <ListTodo className="h-10 w-10 opacity-50" />
            <p className="text-base text-white">{filtering ? 'No tickets match' : 'No tickets yet'}</p>
            <p className="text-sm text-center max-w-md">
              {filtering
                ? 'Clear the filters to see all tickets.'
                : 'Create your first ticket or import from Jira to start tracking work.'}
            </p>
          </div>
        )}
      </section>
    </div>
  )
}

export default IssuesList
