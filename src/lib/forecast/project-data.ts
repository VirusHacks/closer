import 'server-only'
import { db } from '@/lib/db'
import type { TeamEconomics } from './interventions'
import { DAY_MS, weeklyThroughput, WEEK_MS } from './throughput'

/**
 * Loads real delivery and money signals for a project from the database and
 * turns them into forecast-engine inputs. Every number carries its source so
 * the UI can show *why* the forecast says what it says.
 */

export type ForecastScope =
  | { type: 'PROJECT' }
  | { type: 'SPRINT'; sprintId: string }
  | { type: 'ISSUE'; issueId: string }

export interface ProjectSignals {
  projectId: string
  projectName: string
  asOf: Date
  weeklyThroughput: number[]
  weeklyArrivals: number[]
  historyWeeks: number
  /** Share of completions in the window that come from approximated (backfilled) history. */
  backfilledShare: number
  remainingItems: number
  scopeLabel: string
  targetDate: Date | null
  economics: TeamEconomics
  economicsSources: {
    teamSize: 'resource-allocations' | 'project-members' | 'default'
    weeklyTeamCost: 'resource-allocations' | 'none'
    costToDate: string
    budget: 'project' | 'none'
    contractValue: 'project' | 'none'
  }
  contractType: string
}

const DEFAULT_HISTORY_WEEKS = 12
const PRIORITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }

export async function loadProjectSignals(
  projectId: string,
  scope: ForecastScope = { type: 'PROJECT' },
  options: { asOf?: Date; historyWeeks?: number } = {},
): Promise<ProjectSignals> {
  const asOf = options.asOf ?? new Date()
  const historyWeeks = options.historyWeeks ?? DEFAULT_HISTORY_WEEKS
  const windowStart = new Date(asOf.getTime() - (historyWeeks + 1) * WEEK_MS)

  const project = await db.project.findUniqueOrThrow({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      createdAt: true,
      totalBudget: true,
      budgetStartDate: true,
      contractValue: true,
      contractType: true,
      targetDate: true,
      _count: { select: { members: true } },
    },
  })

  // --- Delivery history (real completions, plus approximated backfill) -------------
  const [completedIssues, createdIssues, backfilled] = await Promise.all([
    db.issue.findMany({
      where: { projectId, status: 'DONE', completedAt: { gte: windowStart, lt: asOf }, isArchived: false },
      select: { completedAt: true },
    }),
    db.issue.findMany({
      where: { projectId, createdAt: { gte: windowStart, lt: asOf } },
      select: { createdAt: true },
    }),
    db.issueStatusChange.count({
      where: { projectId, source: 'BACKFILL', toStatus: 'DONE', changedAt: { gte: windowStart, lt: asOf } },
    }),
  ])
  const completions = completedIssues.map((i) => i.completedAt!).filter(Boolean)
  const throughput = weeklyThroughput(completions, { asOf, weeks: historyWeeks }).map((b) => b.completed)
  const arrivals = weeklyThroughput(
    createdIssues.map((i) => i.createdAt),
    { asOf, weeks: historyWeeks },
  ).map((b) => b.completed)

  // --- Remaining work for the requested scope ---------------------------------------
  const { remainingItems, scopeLabel } = await remainingForScope(projectId, scope)

  // --- Money -------------------------------------------------------------------------
  const allocations = await db.resourceAllocation.findMany({
    where: { projectId },
    select: { userId: true, hourlyRate: true, allocatedHours: true, totalCapacityHours: true },
  })
  // One row per person (latest allocation wins when several sprints exist).
  const perPerson = new Map<string, (typeof allocations)[number]>()
  for (const a of allocations) perPerson.set(a.userId, a)
  const people = Array.from(perPerson.values())

  let teamSize = people.length
  let teamSizeSource: ProjectSignals['economicsSources']['teamSize'] = 'resource-allocations'
  if (teamSize === 0) {
    teamSize = project._count.members + 1 // members plus owner
    teamSizeSource = project._count.members > 0 ? 'project-members' : 'default'
  }
  const weeklyTeamCost = people.reduce((sum, p) => sum + p.hourlyRate * (p.allocatedHours || p.totalCapacityHours), 0)

  const approvedExpenses = await db.expense.aggregate({
    where: { projectId, status: 'APPROVED', date: { lt: asOf } },
    _sum: { amount: true },
  })
  const costStart = project.budgetStartDate ?? project.createdAt
  const weeksElapsed = Math.max(0, (asOf.getTime() - costStart.getTime()) / WEEK_MS)
  const laborToDate = weeklyTeamCost * weeksElapsed
  const expensesToDate = approvedExpenses._sum.amount ?? 0

  return {
    projectId,
    projectName: project.name,
    asOf,
    weeklyThroughput: throughput,
    weeklyArrivals: arrivals,
    historyWeeks,
    backfilledShare: completions.length ? Math.min(1, backfilled / completions.length) : 0,
    remainingItems,
    scopeLabel,
    targetDate: project.targetDate,
    contractType: project.contractType,
    economics: {
      teamSize: Math.max(1, teamSize),
      weeklyTeamCost,
      costToDate: laborToDate + expensesToDate,
      budget: project.totalBudget && project.totalBudget > 0 ? project.totalBudget : undefined,
      contractValue: project.contractValue && project.contractValue > 0 ? project.contractValue : undefined,
    },
    economicsSources: {
      teamSize: teamSizeSource,
      weeklyTeamCost: weeklyTeamCost > 0 ? 'resource-allocations' : 'none',
      costToDate: `estimated: team weekly cost x ${weeksElapsed.toFixed(1)} weeks since ${
        project.budgetStartDate ? 'budget start' : 'project creation'
      } + approved expenses`,
      budget: project.totalBudget && project.totalBudget > 0 ? 'project' : 'none',
      contractValue: project.contractValue && project.contractValue > 0 ? 'project' : 'none',
    },
  }
}

async function remainingForScope(
  projectId: string,
  scope: ForecastScope,
): Promise<{ remainingItems: number; scopeLabel: string }> {
  if (scope.type === 'SPRINT') {
    const sprint = await db.sprint.findFirstOrThrow({
      where: { id: scope.sprintId, projectId },
      select: { name: true, _count: { select: { issues: { where: { status: { not: 'DONE' }, isArchived: false } } } } },
    })
    return { remainingItems: sprint._count.issues, scopeLabel: sprint.name }
  }

  // Open items in the current scope. Items explicitly deferred to the PLANNED
  // "Next release" sprint are excluded from the current release's remaining scope
  // so scope-reduction decisions update both the network and Delivery forecast identically.
  const open = await db.issue.findMany({
    where: {
      projectId,
      status: { not: 'DONE' },
      isArchived: false,
      NOT: {
        sprint: {
          is: {
            status: 'PLANNED',
            name: 'Next release',
          },
        },
      },
    },
    select: { id: true, title: true, priority: true, status: true, createdAt: true, sprint: { select: { status: true } } },
  })

  if (scope.type === 'ISSUE') {
    // An issue finishes after the work queued ahead of it. Queue order: in-flight
    // work first, then active sprint, then priority, then age.
    const rank = (i: (typeof open)[number]) => [
      i.status === 'TODO' ? 1 : 0,
      i.sprint?.status === 'ACTIVE' ? 0 : 1,
      PRIORITY_RANK[i.priority] ?? 2,
      i.createdAt.getTime(),
    ]
    const sorted = [...open].sort((a, b) => {
      const ra = rank(a)
      const rb = rank(b)
      for (let k = 0; k < ra.length; k++) if (ra[k] !== rb[k]) return ra[k] - rb[k]
      return 0
    })
    const position = sorted.findIndex((i) => i.id === scope.issueId)
    if (position === -1) {
      const exists = await db.issue.findFirst({ where: { id: scope.issueId, projectId }, select: { title: true } })
      if (!exists) throw new Error('Issue not found in this project')
      return { remainingItems: 0, scopeLabel: exists.title }
    }
    return { remainingItems: position + 1, scopeLabel: sorted[position].title }
  }

  return { remainingItems: open.length, scopeLabel: 'Whole project' }
}

/** Days between two dates, rounded, for display. */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS)
}
