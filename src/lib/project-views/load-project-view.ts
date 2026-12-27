import 'server-only'
import { db } from '@/lib/db'
import { NEXT_RELEASE_SPRINT_NAME } from '@/lib/network/constants'
import { parseEventPayload, type StoredNetworkEvent } from '@/lib/network/events'
import { hydrateEvent } from '@/lib/network/runner'
import { loadInputsFingerprint } from '@/lib/network/fingerprint'
import {
  buildCostBudget,
  buildCostOverChance,
  buildCostP50,
  buildCostP85,
  buildCostToDate,
  buildCostWeekly,
  buildDateEven,
  buildDateSafe,
  buildQualityOpenBugs,
  buildTargetChance,
  buildWorkLeft,
  buildWorkPace,
  isForecastTuned,
  type Evidence,
  type EvidenceContext,
} from '@/lib/evidence'
import {
  buildAttentionList,
  buildCheckedSummary,
  buildSinceLastCheck,
  evaluateForecastStaleness,
  evaluateJiraSyncStaleness,
  type AttentionResult,
  type CheckedSummary,
  type ForecastStaleness,
  type JiraSyncStaleness,
  type PendingPlanInput,
  type SinceLastCheckSummary,
  type ViewerRole,
} from '@/lib/attention'
import type { HeadlineState } from '@/components/project/ProjectHeadline'

export interface ProjectEvidenceBundle {
  project: {
    id: string
    name: string
    key: string
    targetDate: string | null
    totalBudget: number | null
    contractValue: number | null
    contractType: string
  }
  headlineState: HeadlineState
  tuned: boolean
  counts: {
    totalTickets: number
    openTickets: number
    finishedTickets: number
    openBugs: number
    unassignedCritical: number
  }
  events: {
    latestForecast: StoredNetworkEvent<'FORECAST_UPDATED'> | null
    previousForecast: StoredNetworkEvent<'FORECAST_UPDATED'> | null
    latestCost: StoredNetworkEvent<'COST_ASSESSED'> | null
    latestCommitment: StoredNetworkEvent<'COMMITMENT_ASSESSED'> | null
    latestStatus: StoredNetworkEvent<'STATUS_PUBLISHED'> | null
    latestWorkChanged: StoredNetworkEvent<'WORK_CHANGED'> | null
    forecastHistory: StoredNetworkEvent<'FORECAST_UPDATED'>[]
  }
  evidence: {
    targetChance: Evidence
    dateSafe: Evidence
    dateEven: Evidence
    workLeft: Evidence
    workPace: Evidence
    costOverChance: Evidence
    costP85: Evidence
    costP50: Evidence
    costWeekly: Evidence
    costToDate: Evidence
    costBudget: Evidence
    openBugs: Evidence
  }
  staleness: ForecastStaleness
  jiraSync: JiraSyncStaleness
  pendingPlan: PendingPlanInput | null
  /** Decisions waiting for a person: one per recommended plan, however many alternatives it has. */
  pendingDecisionsCount: number
  attention: AttentionResult
  checkedSummary: CheckedSummary
  sinceLastCheck: SinceLastCheckSummary | null
  setupFlags: {
    hasTickets: boolean
    hasTargetDate: boolean
    hasBudget: boolean
    hasHourlyRates: boolean
    hasCompletedCheck: boolean
  }
}

/**
 * Single source-of-truth server loader shared by Manager Home, Plan, Finance, Sales, QA, Developer, and Executive.
 * Reads all forecast numbers from stored NetworkEvent rows (never recomputing), ensuring every role sees identical values.
 */
export async function loadProjectEvidenceBundle(
  projectId: string,
  viewer: {
    userId: string
    role: ViewerRole
    canManage: boolean
    canEditTickets?: boolean
  },
  options: { now?: Date } = {},
): Promise<ProjectEvidenceBundle> {
  const now = options.now ?? new Date()
  const nowIso = now.toISOString()

  const [
    project,
    totalTickets,
    openTickets,
    finishedTickets,
    openBugs,
    unassignedCriticalIssues,
    allocationsCount,
    jiraConn,
    forecastRows,
    costRow,
    commitmentRow,
    statusRow,
    workChangedRow,
    pendingDecisions,
  ] = await Promise.all([
    db.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        key: true,
        targetDate: true,
        totalBudget: true,
        contractValue: true,
        contractType: true,
      },
    }),
    db.issue.count({ where: { projectId, isArchived: false } }),
    db.issue.count({
      where: {
        projectId,
        status: { not: 'DONE' },
        isArchived: false,
        NOT: { sprint: { is: { status: 'PLANNED', name: NEXT_RELEASE_SPRINT_NAME } } },
      },
    }),
    db.issue.count({ where: { projectId, status: 'DONE', isArchived: false } }),
    db.issue.count({
      where: {
        projectId,
        type: 'BUG',
        status: { not: 'DONE' },
        isArchived: false,
        NOT: { sprint: { is: { status: 'PLANNED', name: NEXT_RELEASE_SPRINT_NAME } } },
      },
    }),
    db.issue.findMany({
      where: {
        projectId,
        priority: 'CRITICAL',
        assigneeId: null,
        status: { not: 'DONE' },
        isArchived: false,
        NOT: { sprint: { is: { status: 'PLANNED', name: NEXT_RELEASE_SPRINT_NAME } } },
      },
      select: { id: true, dueDate: true },
      orderBy: { dueDate: 'asc' },
    }),
    db.resourceAllocation.count({
      where: { projectId, hourlyRate: { gt: 0 } },
    }),
    db.jiraConnection.findUnique({
      where: { projectId },
      select: {
        id: true,
        mode: true,
        writeBack: true,
        deferVersionName: true,
        lastSyncStatus: true,
        lastSyncedAt: true,
        lastSyncError: true,
      },
    }),
    db.networkEvent.findMany({
      where: { projectId, type: 'FORECAST_UPDATED' },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
    db.networkEvent.findFirst({
      where: { projectId, type: 'COST_ASSESSED' },
      orderBy: { createdAt: 'desc' },
    }),
    db.networkEvent.findFirst({
      where: { projectId, type: 'COMMITMENT_ASSESSED' },
      orderBy: { createdAt: 'desc' },
    }),
    db.networkEvent.findFirst({
      where: { projectId, type: 'STATUS_PUBLISHED' },
      orderBy: { createdAt: 'desc' },
    }),
    db.networkEvent.findFirst({
      where: { projectId, type: 'WORK_CHANGED' },
      orderBy: { createdAt: 'desc' },
    }),
    db.agentDecision.findMany({
      where: {
        projectId,
        status: 'PENDING_HUMAN',
        relatedThreadId: { startsWith: 'network:' },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const forecastHistory = forecastRows.map((r) => hydrateEvent(r) as StoredNetworkEvent<'FORECAST_UPDATED'>)
  const latestForecast = forecastHistory[0] ?? null
  const previousForecast = forecastHistory[1] ?? null
  const latestCost = costRow ? (hydrateEvent(costRow) as StoredNetworkEvent<'COST_ASSESSED'>) : null
  const latestCommitment = commitmentRow
    ? (hydrateEvent(commitmentRow) as StoredNetworkEvent<'COMMITMENT_ASSESSED'>)
    : null
  const latestStatus = statusRow
    ? (hydrateEvent(statusRow) as StoredNetworkEvent<'STATUS_PUBLISHED'>)
    : null
  const latestWorkChanged = workChangedRow
    ? (hydrateEvent(workChangedRow) as StoredNetworkEvent<'WORK_CHANGED'>)
    : null

  // Compute current inputsHash to detect staleness since last check
  let currentInputsHash: string | null = null
  if (latestForecast) {
    try {
      const fp = await loadInputsFingerprint(projectId, { asOf: now })
      currentInputsHash = fp.inputsHash
    } catch {
      currentInputsHash = null
    }
  }

  const staleness = evaluateForecastStaleness({
    checkedAt: latestForecast?.createdAt ?? null,
    storedInputsHash: latestForecast?.inputsHash ?? null,
    currentInputsHash,
    now,
  })

  const jiraSync = evaluateJiraSyncStaleness({
    hasConnection: Boolean(jiraConn),
    isReplay: Boolean(jiraConn && jiraConn.mode === 'replay'),
    lastSyncStatus: jiraConn?.lastSyncStatus ?? null,
    lastSyncedAt: jiraConn?.lastSyncedAt?.toISOString() ?? null,
    lastSyncError: jiraConn?.lastSyncError ?? null,
    now,
  })

  const evidenceContext: EvidenceContext = {
    projectId,
    forecastEvent: latestForecast,
    costEvent: latestCost,
    commitmentEvent: latestCommitment,
  }

  const targetChance = buildTargetChance(evidenceContext)
  const dateSafe = buildDateSafe(evidenceContext)
  const dateEven = buildDateEven(evidenceContext)
  const workLeft = buildWorkLeft(evidenceContext, {
    count: latestForecast ? latestForecast.payload.remainingItems : openTickets,
    asOf: latestForecast?.createdAt ?? nowIso,
  })
  const workPace = buildWorkPace(evidenceContext)
  const costOverChance = buildCostOverChance(evidenceContext)
  const costP85 = buildCostP85(evidenceContext)
  const costP50 = buildCostP50(evidenceContext)
  const costWeekly = buildCostWeekly(evidenceContext)
  const costToDate = buildCostToDate(evidenceContext)
  const costBudget = buildCostBudget(evidenceContext)
  const openBugsEvidence = buildQualityOpenBugs(projectId, openBugs, nowIso)

  const tuned = isForecastTuned(latestForecast?.payload.calibrationApplied)

  // Only the plan the arbiter recommended counts as waiting. The other pending rows are alternatives to
  // that same decision, and none of them may be presented as recommended once it has been rejected.
  let pendingPlan: PendingPlanInput | null = null
  const picked = pendingDecisions.find((d) =>
    Boolean((d.actionPayload as Record<string, unknown> | null)?.recommended),
  )
  if (picked) {
    const ap = (picked.actionPayload ?? {}) as Record<string, unknown>
    const neg = (ap.negotiation ?? null) as {
      stances?: Record<string, { stance?: string; reason?: string }>
    } | null
    let supportingCount = 0
    const objections: Array<{ role: string; reason: string }> = []
    if (neg?.stances) {
      for (const [role, entry] of Object.entries(neg.stances)) {
        if (entry?.stance === 'support') supportingCount++
        else if (entry?.stance === 'object' && entry.reason) {
          const prettyRole = role.charAt(0) + role.slice(1).toLowerCase()
          objections.push({ role: prettyRole, reason: entry.reason })
        }
      }
    }

    // Try matching OPTION_PROPOSED / COUNTER_PROPOSED event for exact schema payload
    const chainId = picked.relatedThreadId?.startsWith('network:')
      ? picked.relatedThreadId.slice('network:'.length)
      : null
    let optionPayload = null
    if (chainId) {
      const optEvents = await db.networkEvent.findMany({
        where: { projectId, chainId, type: { in: ['OPTION_PROPOSED', 'COUNTER_PROPOSED'] } },
      })
      const match = optEvents.find((e) => {
        const raw = e.payload as Record<string, unknown>
        return raw?.optionId === ap.optionId
      })
      if (match) {
        try {
          optionPayload = parseEventPayload('OPTION_PROPOSED', match.payload)
        } catch {
          optionPayload = null
        }
      }
    }

    pendingPlan = {
      id: picked.id,
      title: picked.title,
      optionPayload,
      supportingCount,
      objections,
      createdAt: picked.createdAt.toISOString(),
    }
  }

  const pendingDecisionsCount = pendingPlan ? 1 : 0

  // Determine headline state
  let headlineState: HeadlineState
  if (totalTickets === 0) {
    headlineState = 'no_tickets'
  } else if (!latestForecast) {
    headlineState = 'no_check'
  } else if (latestForecast.payload.remainingItems === 0 && openTickets === 0) {
    headlineState = 'all_done'
  } else if (latestForecast.payload.status === 'INSUFFICIENT_DATA') {
    headlineState = 'insufficient_history'
  } else if (!latestForecast.payload.targetDate || latestForecast.payload.onTimeProbability === null) {
    headlineState = 'no_target_date'
  } else {
    headlineState = 'ok'
  }

  const hasTargetDate = Boolean(project.targetDate)
  const hasBudget = Boolean(project.totalBudget && project.totalBudget > 0)
  const hasHourlyRates = allocationsCount > 0 || (latestForecast?.payload.weeklyRunRate ?? 0) > 0

  const attention = buildAttentionList({
    projectId,
    viewerRole: viewer.role,
    viewerUserId: viewer.userId,
    canManage: viewer.canManage,
    canEditTickets: viewer.canEditTickets ?? viewer.canManage,
    evidenceContext,
    staleness,
    jiraSync,
    pendingPlan,
    pendingDecisionsCount,
    unassignedCriticalCount: unassignedCriticalIssues.length,
    unassignedCriticalSoonestDue: unassignedCriticalIssues[0]?.dueDate?.toISOString() ?? null,
    recentWorkChanged: latestWorkChanged,
    hasHourlyRates,
    now,
  })

  const checkedSummary = buildCheckedSummary({
    projectId,
    targetChance,
    budgetOverChance: costOverChance,
    promises: latestCommitment?.payload.commitments ?? [],
    hasForecast: Boolean(latestForecast && latestForecast.payload.status === 'OK'),
    hasBudget,
    hasHourlyRates,
    hasTargetDate,
  })

  const sinceLastCheck = buildSinceLastCheck(latestForecast, previousForecast)

  return {
    project: {
      id: project.id,
      name: project.name,
      key: project.key,
      targetDate: project.targetDate?.toISOString() ?? null,
      totalBudget: project.totalBudget,
      contractValue: project.contractValue,
      contractType: project.contractType,
    },
    headlineState,
    tuned,
    counts: {
      totalTickets,
      openTickets,
      finishedTickets,
      openBugs,
      unassignedCritical: unassignedCriticalIssues.length,
    },
    events: {
      latestForecast,
      previousForecast,
      latestCost,
      latestCommitment,
      latestStatus,
      latestWorkChanged,
      forecastHistory,
    },
    evidence: {
      targetChance,
      dateSafe,
      dateEven,
      workLeft,
      workPace,
      costOverChance,
      costP85,
      costP50,
      costWeekly,
      costToDate,
      costBudget,
      openBugs: openBugsEvidence,
    },
    staleness,
    jiraSync,
    pendingPlan,
    pendingDecisionsCount,
    attention,
    checkedSummary,
    sinceLastCheck,
    setupFlags: {
      hasTickets: totalTickets > 0,
      hasTargetDate,
      hasBudget,
      hasHourlyRates,
      hasCompletedCheck: Boolean(latestForecast),
    },
  }
}
