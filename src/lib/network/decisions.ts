import 'server-only'
import { randomUUID } from 'node:crypto'
import type { Prisma, RecommendationType } from '@prisma/client'
import { db } from '@/lib/db'
import { NEXT_RELEASE_SPRINT_NAME, roundMoney } from './constants'
import { describeWriteBack, writeBackScopeMove } from '@/lib/integrations/jira/writeback'
import { parseEventPayload, type OptionKind, type StoredNetworkEvent } from './events'
import { runDeveloperStep, type AffectedIssueRecord } from './agents/developer-agent'
import { selectLowestPriorityIssues } from './agents/options-agent'
import { hydrateEvent, runChain, type RunChainResult } from './runner'
import { loadInputsFingerprint } from './fingerprint'
import type { CandidateIssue } from './agents/types'

export class StalePlanError extends Error {
  constructor(
    message = 'The project changed since this plan was made. Check again to get an up-to-date plan.',
  ) {
    super(message)
    this.name = 'StalePlanError'
  }
}

interface MovedIssueUndoRecord {
  id: string
  number: number
  title: string
  priority: string
  assigneeId: string | null
  assigneeName: string | null
  previousSprintId: string | null
  previousSprintName: string | null
}

interface UndoSnapshot {
  kind: OptionKind
  createdNextReleaseSprintId?: string
  movedIssues?: MovedIssueUndoRecord[]
  createdAllocationId?: string
  createdPlaceholderUserId?: string
  overtimePrevConfig?: {
    hadConfig: boolean
    previousOverworkHoursWeekly: number
    previousAllocations: Array<{ id: string; allocatedHours: number; availableHours: number }>
  }
  previousContractValue?: number | null
}

export interface DecisionMutationResult {
  decisionId: string
  actionEvents: StoredNetworkEvent[]
  followUpChain: RunChainResult | null
}

export async function approveAndApplyDecision(
  projectId: string,
  decisionId: string,
  actorId: string,
  note?: string,
  options: { asOf?: Date } = {},
): Promise<DecisionMutationResult> {
  const decision = await db.agentDecision.findFirst({
    where: { id: decisionId, projectId },
    include: { project: { select: { id: true, key: true, contractValue: true } } },
  })
  if (!decision) {
    throw new Error('Decision not found in this project')
  }
  if (decision.status !== 'PENDING_HUMAN') {
    throw new Error(`Decision cannot be approved in status ${decision.status}`)
  }

  // Server-side staleness check (section 5.3): refuse if project inputs changed since the plan was made.
  const sourceChainId = decision.relatedThreadId?.startsWith('network:')
    ? decision.relatedThreadId.slice('network:'.length)
    : null
  const sourceEvent = sourceChainId
    ? await db.networkEvent.findFirst({
        where: { projectId, chainId: sourceChainId, type: 'FORECAST_UPDATED' },
        select: { inputsHash: true },
      })
    : await db.networkEvent.findFirst({
        where: { projectId, decisionId: decision.id },
        select: { inputsHash: true },
      })
  if (sourceEvent?.inputsHash) {
    const { inputsHash: currentHash } = await loadInputsFingerprint(projectId, {
      asOf: options.asOf,
    })
    if (currentHash !== sourceEvent.inputsHash) {
      throw new StalePlanError()
    }
  }

  const actionPayload = (decision.actionPayload ?? {}) as {
    optionId?: string
    kind?: OptionKind
    parameters?: {
      cutItems?: number
      addPeople?: number
      weeklyCostPerPerson?: number
      overtimeShare?: number
      overtimeWeeks?: number
      changeOrderRevenue?: number
    }
    targetIssueIds?: string[]
  }

  const kind: OptionKind = actionPayload.kind ?? 'REDUCE_SCOPE'
  const optionId = actionPayload.optionId ?? decision.id
  const chainId = randomUUID()
  const now = new Date()

  // 1. Record DECISION_APPROVED
  const approvedPayload = parseEventPayload('DECISION_APPROVED', {
    decisionId: decision.id,
    optionId,
    title: decision.title,
    kind,
    actorId,
    note: note ?? null,
    summary: `PM approved: ${decision.title}`,
  })
  const approvedRow = await db.networkEvent.create({
    data: {
      projectId,
      chainId,
      type: 'DECISION_APPROVED',
      source: 'HUMAN',
      audience: ['PROJECT_MANAGER', 'EXECUTIVE', 'FINANCE', 'SALES', 'DEVELOPER'],
      title: `Approved: ${decision.title}`,
      payload: approvedPayload as unknown as Prisma.InputJsonValue,
      inputsHash: `decision:${decision.id}:approved`,
      decisionId: decision.id,
      actorId,
    },
  })

  // 2. Apply the real change and capture exact undoSnapshot
  const undoSnapshot: UndoSnapshot = { kind }
  let affectedIssues: AffectedIssueRecord[] = []
  let workAction: 'MOVED_TO_NEXT_RELEASE' | 'ALLOCATION_ADDED' | 'OVERTIME_SCHEDULED' | 'CHANGE_ORDER_RECORDED' =
    'MOVED_TO_NEXT_RELEASE'
  let workSummary = ''
  let targetSprintName: string | null = null

  if (kind === 'REDUCE_SCOPE') {
    const cutItems = actionPayload.parameters?.cutItems ?? actionPayload.targetIssueIds?.length ?? 0
    let nextReleaseSprint = await db.sprint.findFirst({
      where: { projectId, name: NEXT_RELEASE_SPRINT_NAME, status: 'PLANNED' },
    })
    if (!nextReleaseSprint) {
      nextReleaseSprint = await db.sprint.create({
        data: {
          projectId,
          name: NEXT_RELEASE_SPRINT_NAME,
          status: 'PLANNED',
          goal: 'Deferred items moved out of the current release to protect the launch date.',
        },
      })
      undoSnapshot.createdNextReleaseSprintId = nextReleaseSprint.id
    }
    targetSprintName = nextReleaseSprint.name

    // Prefer the exact targetIssueIds proposed by the Options agent (if still open)
    const openIssues = await db.issue.findMany({
      where: {
        projectId,
        status: { not: 'DONE' },
        isArchived: false,
        NOT: { sprintId: nextReleaseSprint.id },
      },
      select: {
        id: true,
        number: true,
        title: true,
        priority: true,
        status: true,
        createdAt: true,
        sprintId: true,
        sprint: { select: { name: true } },
        assigneeId: true,
        assignee: { select: { name: true, email: true } },
      },
    })

    const openMap = new Map(openIssues.map((i) => [i.id, i]))
    const chosen: typeof openIssues = []
    for (const id of actionPayload.targetIssueIds ?? []) {
      const hit = openMap.get(id)
      if (hit) chosen.push(hit)
    }

    if (chosen.length < cutItems) {
      const chosenSet = new Set(chosen.map((i) => i.id))
      const remainingCandidates: CandidateIssue[] = openIssues
        .filter((i) => !chosenSet.has(i.id))
        .map((i) => ({
          id: i.id,
          number: i.number,
          title: i.title,
          priority: i.priority,
          status: i.status,
          createdAt: i.createdAt.toISOString(),
          sprintId: i.sprintId,
          sprintName: i.sprint?.name ?? null,
          assigneeId: i.assigneeId,
          assigneeName: i.assignee?.name ?? i.assignee?.email ?? null,
        }))
      const extra = selectLowestPriorityIssues(remainingCandidates, cutItems - chosen.length)
      for (const e of extra) {
        const raw = openMap.get(e.id)
        if (raw) chosen.push(raw)
      }
    }

    const toMove = chosen.slice(0, Math.max(cutItems, chosen.length))
    undoSnapshot.movedIssues = toMove.map((i) => ({
      id: i.id,
      number: i.number,
      title: i.title,
      priority: i.priority,
      assigneeId: i.assigneeId,
      assigneeName: i.assignee?.name ?? i.assignee?.email ?? null,
      previousSprintId: i.sprintId,
      previousSprintName: i.sprint?.name ?? null,
    }))

    if (toMove.length > 0) {
      await db.issue.updateMany({
        where: { id: { in: toMove.map((i) => i.id) } },
        data: { sprintId: nextReleaseSprint.id },
      })
    }

    affectedIssues = undoSnapshot.movedIssues.map((m) => ({
      id: m.id,
      number: m.number,
      title: m.title,
      priority: m.priority,
      assigneeId: m.assigneeId,
      assigneeName: m.assigneeName,
      previousSprintName: m.previousSprintName,
      newSprintName: nextReleaseSprint.name,
    }))

    // Mirror the move into Jira when the project syncs from Jira with write-back on.
    const jira = await writeBackScopeMove(
      projectId,
      undoSnapshot.movedIssues.map((m) => ({ issueId: m.id, previousSprintName: m.previousSprintName })),
      'defer',
    )

    workAction = 'MOVED_TO_NEXT_RELEASE'
    workSummary = `Moved ${toMove.length} lowest-priority item${toMove.length === 1 ? '' : 's'} to ${nextReleaseSprint.name}${describeWriteBack(jira)}`
  } else if (kind === 'ADD_PEOPLE') {
    const existingAllocs = await db.resourceAllocation.findMany({
      where: { projectId },
      select: { hourlyRate: true, totalCapacityHours: true },
    })
    const avgRate =
      existingAllocs.length > 0
        ? roundMoney(
            existingAllocs.reduce((sum, a) => sum + a.hourlyRate, 0) / existingAllocs.length
          )
        : 75

    const placeholderClerkId = `new-hire-planned-${decision.project.key.toLowerCase()}-${decision.id.slice(0, 6)}`
    await db.user.upsert({
      where: { clerkId: placeholderClerkId },
      update: {},
      create: {
        clerkId: placeholderClerkId,
        email: `${placeholderClerkId}@planned.local`,
        name: 'New hire (planned)',
      },
    })

    const createdAlloc = await db.resourceAllocation.create({
      data: {
        projectId,
        userId: placeholderClerkId,
        hourlyRate: avgRate,
        totalCapacityHours: 40,
        allocatedHours: 40,
        availableHours: 0,
      },
    })
    undoSnapshot.createdAllocationId = createdAlloc.id
    undoSnapshot.createdPlaceholderUserId = placeholderClerkId
    workAction = 'ALLOCATION_ADDED'
    workSummary = `Added planned developer allocation at $${avgRate}/hr (40h/wk)`
  } else if (kind === 'OVERTIME') {
    const extraShare = actionPayload.parameters?.overtimeShare ?? 0.2
    const weeks = actionPayload.parameters?.overtimeWeeks ?? 3
    const endDate = new Date(now.getTime() + weeks * 7 * 24 * 60 * 60 * 1000)

    const existingConfig = await db.resourceConfig.findUnique({ where: { projectId } })
    const existingAllocs = await db.resourceAllocation.findMany({ where: { projectId } })

    undoSnapshot.overtimePrevConfig = {
      hadConfig: Boolean(existingConfig),
      previousOverworkHoursWeekly: existingConfig?.overworkHoursWeekly ?? 50,
      previousAllocations: existingAllocs.map((a) => ({
        id: a.id,
        allocatedHours: a.allocatedHours,
        availableHours: a.availableHours,
      })),
    }

    const tempLimit = Math.round(40 * (1 + extraShare))
    await db.resourceConfig.upsert({
      where: { projectId },
      update: { overworkHoursWeekly: Math.max(tempLimit, existingConfig?.overworkHoursWeekly ?? 50) },
      create: { projectId, overworkHoursWeekly: tempLimit },
    })

    for (const a of existingAllocs) {
      const baseHours = a.allocatedHours || a.totalCapacityHours || 40
      const boosted = Math.round(baseHours * (1 + extraShare))
      await db.resourceAllocation.update({
        where: { id: a.id },
        data: { allocatedHours: boosted },
      })
    }

    workAction = 'OVERTIME_SCHEDULED'
    workSummary = `Scheduled temporary +${Math.round(extraShare * 100)}% capacity for ${weeks} weeks (through ${endDate.toISOString().slice(0, 10)})`
  } else if (kind === 'CHANGE_ORDER') {
    const addedRevenue = actionPayload.parameters?.changeOrderRevenue ?? 0
    undoSnapshot.previousContractValue = decision.project.contractValue ?? null
    const nextValue = (decision.project.contractValue ?? 0) + addedRevenue
    await db.project.update({
      where: { id: projectId },
      data: { contractValue: nextValue },
    })
    workAction = 'CHANGE_ORDER_RECORDED'
    workSummary = `Recorded change order of +$${Math.round(addedRevenue).toLocaleString('en-US')} (contract value now $${Math.round(nextValue).toLocaleString('en-US')})`
  }

  // Write audit log
  await db.resourceAuditLog.create({
    data: {
      projectId,
      action: 'NETWORK_DECISION_APPLIED',
      actorId,
      entityType: 'AGENT_DECISION',
      entityId: decision.id,
      details: JSON.parse(JSON.stringify({ optionId, kind, workSummary, undoSnapshot })),
    },
  })

  // Update AgentDecision as approved & executed
  await db.agentDecision.update({
    where: { id: decision.id },
    data: {
      status: 'APPROVED_BY_HUMAN',
      reviewedBy: actorId,
      reviewedAt: now,
      reviewNote: note ?? null,
      wasExecuted: true,
      executedAt: now,
      actualOutcome: JSON.parse(JSON.stringify({ undoSnapshot, workSummary })),
    },
  })

  // Record approval in Thompson sampling learning history
  await recordDecisionLearningOutcome({
    projectId,
    decisionId: decision.id,
    kind,
    title: decision.title,
    accepted: true,
    actorId,
  })

  // 3. Emit DECISION_APPLIED and WORK_CHANGED
  const appliedPayload = parseEventPayload('DECISION_APPLIED', {
    decisionId: decision.id,
    optionId,
    title: decision.title,
    kind,
    actorId,
    note: note ?? null,
    summary: workSummary,
    affectedIssueCount: affectedIssues.length,
  })

  const appliedRow = await db.networkEvent.create({
    data: {
      projectId,
      chainId,
      causedById: approvedRow.id,
      type: 'DECISION_APPLIED',
      source: 'OPTIONS',
      audience: ['PROJECT_MANAGER', 'EXECUTIVE', 'FINANCE', 'SALES', 'DEVELOPER'],
      title: `Applied: ${workSummary}`,
      payload: appliedPayload as unknown as Prisma.InputJsonValue,
      inputsHash: `decision:${decision.id}:applied`,
      decisionId: decision.id,
      actorId,
    },
  })

  const workDraft = runDeveloperStep({
    decisionId: decision.id,
    action: workAction,
    targetSprintName,
    summary: workSummary,
    affectedIssues,
  })

  const workRow = await db.networkEvent.create({
    data: {
      projectId,
      chainId,
      causedById: appliedRow.id,
      type: 'WORK_CHANGED',
      source: 'DEVELOPER',
      audience: workDraft.audience,
      title: workDraft.title,
      payload: parseEventPayload('WORK_CHANGED', workDraft.payload) as unknown as Prisma.InputJsonValue,
      inputsHash: `decision:${decision.id}:work`,
      decisionId: decision.id,
      actorId,
    },
  })

  // 4. Re-run Delivery -> Cost -> Commitment -> Status as a follow-up chain
  const followUpChain = await runChain(projectId, {
    trigger: 'decision_applied',
    actorId,
    causedByEventId: appliedRow.id,
    bypassDebounce: true,
  })

  return {
    decisionId: decision.id,
    actionEvents: [hydrateEvent(approvedRow), hydrateEvent(appliedRow), hydrateEvent(workRow)],
    followUpChain,
  }
}

export async function undoAppliedDecision(
  projectId: string,
  decisionId: string,
  actorId: string
): Promise<DecisionMutationResult> {
  const decision = await db.agentDecision.findFirst({
    where: { id: decisionId, projectId },
  })
  if (!decision) {
    throw new Error('Decision not found in this project')
  }

  const outcome = (decision.actualOutcome ?? {}) as {
    undoSnapshot?: UndoSnapshot
    undoneAt?: string
  }
  if (!decision.wasExecuted || !outcome.undoSnapshot || outcome.undoneAt) {
    throw new Error('This decision cannot be undone')
  }

  const snap = outcome.undoSnapshot
  const actionPayload = (decision.actionPayload ?? {}) as { optionId?: string; kind?: OptionKind }
  const optionId = actionPayload.optionId ?? decision.id
  const now = new Date()
  const chainId = randomUUID()
  let affectedIssues: AffectedIssueRecord[] = []
  let summary = `Undid: ${decision.title}`

  if (snap.kind === 'REDUCE_SCOPE' && snap.movedIssues) {
    for (const m of snap.movedIssues) {
      await db.issue.update({
        where: { id: m.id },
        data: { sprintId: m.previousSprintId },
      })
    }
    affectedIssues = snap.movedIssues.map((m) => ({
      id: m.id,
      number: m.number,
      title: m.title,
      priority: m.priority,
      assigneeId: m.assigneeId,
      assigneeName: m.assigneeName,
      previousSprintName: NEXT_RELEASE_SPRINT_NAME,
      newSprintName: m.previousSprintName,
    }))

    // Remove the "Next release" sprint if we created it and it is now empty
    if (snap.createdNextReleaseSprintId) {
      const remainingInSprint = await db.issue.count({
        where: { sprintId: snap.createdNextReleaseSprintId },
      })
      if (remainingInSprint === 0) {
        await db.sprint
          .delete({ where: { id: snap.createdNextReleaseSprintId } })
          .catch(() => {})
      }
    }

    const jira = await writeBackScopeMove(
      projectId,
      snap.movedIssues.map((m) => ({ issueId: m.id, previousSprintName: m.previousSprintName })),
      'restore',
    )
    summary = `Restored ${snap.movedIssues.length} item${snap.movedIssues.length === 1 ? '' : 's'} back from ${NEXT_RELEASE_SPRINT_NAME}${describeWriteBack(jira)}`
  } else if (snap.kind === 'ADD_PEOPLE' && snap.createdAllocationId) {
    await db.resourceAllocation
      .delete({ where: { id: snap.createdAllocationId } })
      .catch(() => {})
    summary = 'Removed planned developer allocation'
  } else if (snap.kind === 'OVERTIME' && snap.overtimePrevConfig) {
    const prev = snap.overtimePrevConfig
    for (const a of prev.previousAllocations) {
      await db.resourceAllocation
        .update({
          where: { id: a.id },
          data: { allocatedHours: a.allocatedHours, availableHours: a.availableHours },
        })
        .catch(() => {})
    }
    if (prev.hadConfig) {
      await db.resourceConfig
        .update({
          where: { projectId },
          data: { overworkHoursWeekly: prev.previousOverworkHoursWeekly },
        })
        .catch(() => {})
    } else {
      await db.resourceConfig.delete({ where: { projectId } }).catch(() => {})
    }
    summary = 'Reverted temporary overtime capacity change'
  } else if (snap.kind === 'CHANGE_ORDER') {
    await db.project.update({
      where: { id: projectId },
      data: { contractValue: snap.previousContractValue ?? null },
    })
    summary = 'Reverted change order contract value update'
  }

  await db.agentDecision.update({
    where: { id: decision.id },
    data: {
      status: 'EXPIRED',
      wasExecuted: false,
      actualOutcome: JSON.parse(
        JSON.stringify({
          ...outcome,
          undoneAt: now.toISOString(),
          undoneBy: actorId,
        })
      ),
    },
  })

  await db.resourceAuditLog.create({
    data: {
      projectId,
      action: 'NETWORK_DECISION_UNDONE',
      actorId,
      entityType: 'AGENT_DECISION',
      entityId: decision.id,
      details: JSON.parse(JSON.stringify({ optionId, kind: snap.kind, summary })),
    },
  })

  const undonePayload = parseEventPayload('DECISION_UNDONE', {
    decisionId: decision.id,
    optionId,
    title: decision.title,
    kind: snap.kind,
    actorId,
    summary,
    affectedIssueCount: affectedIssues.length,
  })

  const undoneRow = await db.networkEvent.create({
    data: {
      projectId,
      chainId,
      type: 'DECISION_UNDONE',
      source: 'HUMAN',
      audience: ['PROJECT_MANAGER', 'EXECUTIVE', 'FINANCE', 'SALES', 'DEVELOPER'],
      title: `Undone: ${summary}`,
      payload: undonePayload as unknown as Prisma.InputJsonValue,
      inputsHash: `decision:${decision.id}:undone`,
      decisionId: decision.id,
      actorId,
    },
  })

  const workDraft = runDeveloperStep({
    decisionId: decision.id,
    action: 'RESTORED',
    targetSprintName: null,
    summary,
    affectedIssues,
  })

  const workRow = await db.networkEvent.create({
    data: {
      projectId,
      chainId,
      causedById: undoneRow.id,
      type: 'WORK_CHANGED',
      source: 'DEVELOPER',
      audience: workDraft.audience,
      title: workDraft.title,
      payload: parseEventPayload('WORK_CHANGED', workDraft.payload) as unknown as Prisma.InputJsonValue,
      inputsHash: `decision:${decision.id}:restored`,
      decisionId: decision.id,
      actorId,
    },
  })

  // Re-run chain so forecast and options return to exact pre-approval numbers
  const followUpChain = await runChain(projectId, {
    trigger: 'decision_undone',
    actorId,
    causedByEventId: undoneRow.id,
    bypassDebounce: true,
  })

  return {
    decisionId: decision.id,
    actionEvents: [hydrateEvent(undoneRow), hydrateEvent(workRow)],
    followUpChain,
  }
}

export async function rejectNetworkDecision(
  projectId: string,
  decisionId: string,
  actorId: string,
  note?: string
): Promise<DecisionMutationResult> {
  const decision = await db.agentDecision.findFirst({
    where: { id: decisionId, projectId },
  })
  if (!decision) {
    throw new Error('Decision not found in this project')
  }
  if (decision.status !== 'PENDING_HUMAN') {
    throw new Error(`Decision cannot be rejected in status ${decision.status}`)
  }

  const actionPayload = (decision.actionPayload ?? {}) as {
    optionId?: string
    kind?: OptionKind
  }
  const kind: OptionKind = actionPayload.kind ?? 'REDUCE_SCOPE'
  const optionId = actionPayload.optionId ?? decision.id
  const now = new Date()

  await db.agentDecision.update({
    where: { id: decision.id },
    data: {
      status: 'REJECTED_BY_HUMAN',
      reviewedBy: actorId,
      reviewedAt: now,
      reviewNote: note ?? null,
    },
  })

  await db.resourceAuditLog.create({
    data: {
      projectId,
      action: 'NETWORK_DECISION_REJECTED',
      actorId,
      entityType: 'AGENT_DECISION',
      entityId: decision.id,
      details: JSON.parse(JSON.stringify({ optionId, kind, note: note ?? null })),
    },
  })

  await recordDecisionLearningOutcome({
    projectId,
    decisionId: decision.id,
    kind,
    title: decision.title,
    accepted: false,
    actorId,
    note,
  })

  const payload = parseEventPayload('DECISION_REJECTED', {
    decisionId: decision.id,
    optionId,
    title: decision.title,
    kind,
    actorId,
    note: note ?? null,
    summary: note ? `PM rejected: ${decision.title} (${note})` : `PM rejected: ${decision.title}`,
  })

  const rejectedRow = await db.networkEvent.create({
    data: {
      projectId,
      chainId: randomUUID(),
      type: 'DECISION_REJECTED',
      source: 'HUMAN',
      audience: ['PROJECT_MANAGER', 'EXECUTIVE'],
      title: `Rejected: ${decision.title}`,
      payload: payload as unknown as Prisma.InputJsonValue,
      inputsHash: `decision:${decision.id}:rejected`,
      decisionId: decision.id,
      actorId,
    },
  })

  return {
    decisionId: decision.id,
    actionEvents: [hydrateEvent(rejectedRow)],
    followUpChain: null,
  }
}

async function recordDecisionLearningOutcome(params: {
  projectId: string
  decisionId: string
  kind: OptionKind
  title: string
  accepted: boolean
  actorId: string
  note?: string
}) {
  try {
    const recType: RecommendationType =
      params.kind === 'REDUCE_SCOPE'
        ? 'DELAY_TASK'
        : params.kind === 'ADD_PEOPLE'
          ? 'SUGGEST_EXTERNAL'
          : 'REBALANCE_WORKLOAD'

    const snapshot = await db.planningCycleSnapshot.create({
      data: {
        projectId: params.projectId,
        taskBacklog: {},
        currentAssignments: {},
        capacityMap: {},
        sprintDeadlines: {},
        costRates: {},
        overworkIndicators: {},
        deliveryConfidence: 0,
        cycleType: 'NETWORK',
      },
    })

    const rec = await db.recommendation.create({
      data: {
        snapshotId: snapshot.id,
        type: recType,
        status: params.accepted ? 'ACCEPTED' : 'REJECTED',
        title: params.title,
        description: `Agent network decision (${params.kind})`,
        reason: params.note || 'PM decision from Agent Network',
        actionPayload: { decisionId: params.decisionId, kind: params.kind },
        decidedBy: params.actorId,
        decidedAt: new Date(),
        rejectionReason: params.accepted ? null : params.note ?? null,
      },
    })

    await db.recommendationOutcome.create({
      data: {
        recommendationId: rec.id,
        taskCompletedOnTime: params.accepted,
        notes: params.accepted
          ? 'Approved and applied from Agent Network'
          : `Rejected from Agent Network${params.note ? `: ${params.note}` : ''}`,
      },
    })
  } catch (err) {
    console.warn('[network.learning] skipped recording outcome:', err)
  }
}
