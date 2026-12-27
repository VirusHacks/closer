import 'server-only'
import { randomUUID } from 'node:crypto'
import type {
  AgentDecisionStatus,
  AgentDecisionType,
  AutonomyLevel,
  DepartmentRole,
  NetworkEventType,
  NetworkRole,
  Prisma,
} from '@prisma/client'
import { db } from '@/lib/db'
import {
  compareDeliveryOptions,
  getForecast,
  saveForecast,
} from '@/lib/forecast/service'
import { probabilityFromForecast } from '@/lib/forecast/commitments'
import { generateRecommendations } from '@/lib/resource-allocation/engine'
import { loadRecommendationHistory } from '@/lib/resource-allocation/learning'
import type { CapacityInfo, PlanningState, TaskInfo } from '@/lib/resource-allocation/types'
import {
  DEFAULT_DEBOUNCE_MS,
  NEXT_RELEASE_SPRINT_NAME,
  roundProb,
} from './constants'
import {
  computeInputsHash,
  parseEventPayload,
  type NetworkEventDraft,
  type NetworkPayloadMap,
  type OptionKind,
  type StoredNetworkEvent,
} from './events'
import { hashInputsFingerprint } from './fingerprint'
import { runDeliveryAgent } from './agents/delivery-agent'
import { runOptionsAgent } from './agents/options-agent'
import { runCostAgent } from './agents/cost-agent'
import { runCommitmentAgent } from './agents/commitment-agent'
import { phraseStatusWithGuardrail, runStatusAgent } from './agents/status-agent'
import type { AgentRunContext, CandidateIssue, CommitmentSnapshot } from './agents/types'
import { runNegotiation, type NegotiationOutput } from './negotiation/run'

export type ChainTrigger =
  | 'manual'
  | 'daily_schedule'
  | 'status_change'
  | 'sprint_change'
  | 'decision_applied'
  | 'decision_undone'
  | 'source_sync'

export interface RunChainOptions {
  trigger?: ChainTrigger
  actorId?: string
  causedByEventId?: string
  bypassDebounce?: boolean
  debounceMs?: number
  enableLlmPhrasing?: boolean
  asOf?: Date
  /** Override options generation even if on-time odds are not currently below threshold. */
  alwaysIncludeOptions?: boolean
}

export interface RunChainResult {
  chainId: string
  skipped: boolean
  skipReason?: string
  inputsHash: string
  events: StoredNetworkEvent[]
  createdDecisionIds: string[]
  durationMs: number
}

export interface NetworkDecisionSummary {
  id: string
  optionId: string
  chainId: string | null
  kind: OptionKind
  status: AgentDecisionStatus
  title: string
  description: string
  reasoning: string
  recommended: boolean
  wasExecuted: boolean
  executedAt: string | null
  reviewedAt: string | null
  reviewNote: string | null
  createdAt: string
  impactEstimate: {
    onTimeBefore: number | null
    onTimeAfter: number | null
    onTimeDelta: number | null
    safeDateBefore: string | null
    safeDateAfter: string | null
    p85DaysDelta: number | null
    costDelta: number | null
    marginDelta: number | null
  }
  actionPayload: Record<string, unknown>
  canUndo: boolean
}

export interface NetworkChainSummary {
  chainId: string
  createdAt: string
  eventCount: number
  headline: string
  riskBand: 'safe' | 'watch' | 'at_risk' | null
  onTimeProbability: number | null
}

export interface NetworkSnapshot {
  projectId: string
  projectName: string
  autonomyLevel: AutonomyLevel
  selectedChainId: string | null
  chains: NetworkChainSummary[]
  events: StoredNetworkEvent[]
  pendingDecisions: NetworkDecisionSummary[]
  appliedDecisions: NetworkDecisionSummary[]
  /** Events of the most recent chain in which the agents negotiated (router, critiques, arbiter). */
  negotiationEvents: StoredNetworkEvent[]
  recentDecisions: NetworkDecisionSummary[]
  latestStatus: StoredNetworkEvent<'STATUS_PUBLISHED'> | null
  latestForecast: StoredNetworkEvent<'FORECAST_UPDATED'> | null
  lastRunAt: string | null
}

// Per-project in-flight lock so double-clicks cannot spawn duplicate concurrent chains.
const inFlightChains = new Map<string, Promise<RunChainResult>>()

export function runChain(
  projectId: string,
  options: RunChainOptions = {}
): Promise<RunChainResult> {
  const existing = inFlightChains.get(projectId)
  if (existing && !options.causedByEventId) {
    return existing
  }

  const work = executeChain(projectId, options).finally(() => {
    if (inFlightChains.get(projectId) === work) {
      inFlightChains.delete(projectId)
    }
  })

  if (!options.causedByEventId) {
    inFlightChains.set(projectId, work)
  }
  return work
}

async function executeChain(
  projectId: string,
  options: RunChainOptions
): Promise<RunChainResult> {
  const started = Date.now()
  const trigger = options.trigger ?? 'manual'
  const debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS

  const project = await db.project.findUniqueOrThrow({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      ownerId: true,
      targetDate: true,
      totalBudget: true,
      contractValue: true,
      contractType: true,
    },
  })

  // Load latest forecast + options comparison from the real deterministic engine
  const [forecast, openIssuesRaw, commitmentsRaw, allocations, latestForecastEvent, pendingCount, reviewedCount] =
    await Promise.all([
      getForecast(projectId, { type: 'PROJECT' }, { asOf: options.asOf }),
      db.issue.findMany({
        where: {
          projectId,
          status: { not: 'DONE' },
          isArchived: false,
          NOT: {
            sprint: {
              is: {
                status: 'PLANNED',
                name: NEXT_RELEASE_SPRINT_NAME,
              },
            },
          },
        },
        select: {
          id: true,
          number: true,
          title: true,
          priority: true,
          status: true,
          type: true,
          createdAt: true,
          sprintId: true,
          sprint: { select: { name: true } },
          assigneeId: true,
          assignee: { select: { name: true, email: true } },
        },
      }),
      db.deliveryCommitment.findMany({
        where: {
          projectId,
          status: { in: ['PENDING', 'ON_TRACK', 'AT_RISK', 'DELAYED'] },
        },
        orderBy: { committedDate: 'asc' },
      }),
      db.resourceAllocation.findMany({
        where: { projectId },
        include: { user: { select: { name: true, email: true } } },
      }),
      db.networkEvent.findFirst({
        where: { projectId, type: 'FORECAST_UPDATED' },
        orderBy: { createdAt: 'desc' },
      }),
      db.agentDecision.count({
        where: {
          projectId,
          status: 'PENDING_HUMAN',
          relatedThreadId: { startsWith: 'network:' },
        },
      }),
      // PM approvals/rejections train the arbiter, so a new one is a new input.
      db.agentDecision.count({
        where: {
          projectId,
          status: { in: ['APPROVED_BY_HUMAN', 'REJECTED_BY_HUMAN'] },
          relatedThreadId: { startsWith: 'network:' },
        },
      }),
    ])

  // Compute deterministic inputsHash for traceability and idempotency (shared helper)
  const inputsHash = hashInputsFingerprint({
    remainingItems: forecast.remainingItems,
    weeklyThroughput: forecast.history.weeklyThroughput,
    targetDate: forecast.target?.date ?? null,
    budget: forecast.money.budget,
    contractValue: forecast.money.revenue,
    weeklyRunRate: Math.round(forecast.money.weeklyRunRate * 100) / 100,
    commitments: commitmentsRaw.map((c) => ({
      id: c.id,
      date: c.committedDate.toISOString(),
      status: c.status,
    })),
    openIssueIds: openIssuesRaw.map((i) => i.id).sort(),
    reviewedDecisions: reviewedCount,
  })

  // Debounce: if the same inputsHash ran within the debounce window, skip creating duplicate events.
  if (
    !options.bypassDebounce &&
    latestForecastEvent &&
    latestForecastEvent.inputsHash === inputsHash &&
    Date.now() - latestForecastEvent.createdAt.getTime() < debounceMs
  ) {
    const existingEvents = await db.networkEvent.findMany({
      where: { projectId, chainId: latestForecastEvent.chainId },
      orderBy: { createdAt: 'asc' },
    })
    return {
      chainId: latestForecastEvent.chainId,
      skipped: true,
      skipReason: 'Project inputs unchanged within debounce window',
      inputsHash,
      events: existingEvents.map(hydrateEvent),
      createdDecisionIds: [],
      durationMs: Date.now() - started,
    }
  }

  // Deduplicate allocations by userId (same rule as project-data.ts)
  const perPerson = new Map<string, (typeof allocations)[number]>()
  for (const a of allocations) perPerson.set(a.userId, a)
  const people = Array.from(perPerson.values())
  const teamSize = Math.max(1, people.length)
  const weeklyCostPerPerson =
    people.length > 0 ? forecast.money.weeklyRunRate / people.length : 0

  const openIssues: CandidateIssue[] = openIssuesRaw.map((i) => ({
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
    type: i.type,
  }))

  const commitments: CommitmentSnapshot[] = commitmentsRaw.map((c) => {
    const prob = probabilityFromForecast(forecast, c.committedDate)
    return {
      id: c.id,
      targetTitle: c.targetTitle,
      committedTo: c.committedTo,
      committedDate: c.committedDate.toISOString(),
      onTimeProbability: roundProb(prob),
      riskLevel: c.riskLevel,
      status: c.status,
    }
  })

  // Previous forecast snapshot for delta detection
  let previousForecast: AgentRunContext['previousForecast'] = null
  if (latestForecastEvent) {
    try {
      const prevPayload = parseEventPayload('FORECAST_UPDATED', latestForecastEvent.payload)
      previousForecast = {
        onTimeProbability: prevPayload.onTimeProbability,
        riskBand: prevPayload.riskBand,
        inputsHash: latestForecastEvent.inputsHash,
        createdAt: latestForecastEvent.createdAt.toISOString(),
      }
    } catch {
      previousForecast = null
    }
  }

  // Step 1: Delivery agent
  const baseCtx: AgentRunContext = {
    projectId,
    projectName: project.name,
    forecast,
    comparison: null,
    previousForecast,
    openIssues,
    commitments,
    resourceRecommendations: [],
    weeklyCostPerPerson,
    teamSize,
    pendingDecisionsCount: pendingCount,
  }

  const deliveryDrafts = runDeliveryAgent(baseCtx)
  const riskDraft = deliveryDrafts.find((d) => d.type === 'RISK_RAISED')

  // Step 2: Options agent (triggered on RISK_RAISED, or manual/forced when project is forecastable)
  const shouldRunOptions =
    forecast.status !== 'INSUFFICIENT_DATA' &&
    forecast.remainingItems > 0 &&
    (Boolean(riskDraft) || Boolean(options.alwaysIncludeOptions))

  let optionDrafts: NetworkEventDraft<'OPTION_PROPOSED'>[] = []
  if (shouldRunOptions) {
    const [comparison, recHistory] = await Promise.all([
      compareDeliveryOptions(projectId, { type: 'PROJECT' }, undefined, { asOf: options.asOf }),
      loadRecommendationHistory(projectId).catch(() => []),
    ])

    const resourceRecommendations = computeResourceHints(openIssues, people, recHistory)
    baseCtx.comparison = comparison
    baseCtx.resourceRecommendations = resourceRecommendations

    const triggerKey = riskDraft?.key ?? 'delivery:forecast'
    optionDrafts = runOptionsAgent(baseCtx, triggerKey)
  }

  // Step 2b: Negotiation. The router consults the relevant experts, they critique every
  // plan, objections become counter-plans scored by the engine, and the arbiter picks one.
  let negotiation: NegotiationOutput | null = null
  if (optionDrafts.some((d) => !d.payload.isRiskCheck)) {
    negotiation = await runNegotiation({
      projectId,
      ctx: baseCtx,
      optionDrafts,
      trigger,
      inputsHash,
      causedByKey: optionDrafts[optionDrafts.length - 1]?.key ?? riskDraft?.key ?? 'delivery:forecast',
      asOf: options.asOf,
    }).catch((err) => {
      console.error('[network] negotiation failed; continuing with engine ranking', err instanceof Error ? err.message : err)
      return null
    })
  }
  // Counter-plans are options the PM can approve, like the engine's own.
  const counterOptionDrafts = (negotiation?.counters ?? []) as unknown as NetworkEventDraft<'OPTION_PROPOSED'>[]
  if (negotiation?.winnerPlanId) {
    for (const d of [...optionDrafts, ...counterOptionDrafts]) {
      d.payload.recommended = !d.payload.isRiskCheck && d.payload.optionId === negotiation.winnerPlanId
    }
  }
  const allOptionDrafts = [...optionDrafts, ...counterOptionDrafts]

  // Step 3: Cost agent (listens to OPTION_PROPOSED or FORECAST_UPDATED)
  const costCausedByKey = negotiation ? 'arbiter:decision' : optionDrafts[0]?.key ?? 'delivery:forecast'
  const costDrafts = runCostAgent(baseCtx, costCausedByKey, allOptionDrafts)

  // Step 4: Commitment agent (listens to FORECAST_UPDATED)
  const commitmentDrafts = runCommitmentAgent(baseCtx, 'delivery:forecast')

  // Step 5: Status agent (end of chain)
  const statusCausedByKey = costDrafts[0]?.key ?? commitmentDrafts[0]?.key ?? 'delivery:forecast'
  const deterministicStatus = runStatusAgent(
    baseCtx,
    statusCausedByKey,
    allOptionDrafts,
    costDrafts[0] ?? null,
    commitmentDrafts[0] ?? null
  )
  const statusDraft = await phraseStatusWithGuardrail(deterministicStatus, {
    enableLlm: options.enableLlmPhrasing ?? process.env.LLM_STATUS_PHRASING === 'true',
    projectId,
  })

  // Persist forecast snapshot if forecastable
  if (forecast.status !== 'INSUFFICIENT_DATA' && forecast.remainingItems > 0) {
    await saveForecast(forecast).catch(() => {})
  }

  // Create AgentDecision rows for actionable OPTION_PROPOSED events
  const chainId = randomUUID()
  const createdDecisionIds: string[] = []
  const decisionIdByOptionKey = new Map<string, string>()

  const actionableOptions = allOptionDrafts.filter((d) => !d.payload.isRiskCheck)
  if (actionableOptions.length > 0) {
    const agentProfile = await ensureNetworkOptionsAgentProfile(projectId, project.ownerId)

    // Mark prior pending network decisions as EXPIRED so the queue only shows fresh options
    await db.agentDecision.updateMany({
      where: {
        projectId,
        status: 'PENDING_HUMAN',
        relatedThreadId: { startsWith: 'network:' },
      },
      data: { status: 'EXPIRED' },
    })

    for (const draft of actionableOptions) {
      const p = draft.payload
      const decision = await db.agentDecision.create({
        data: {
          projectId,
          agentId: agentProfile.id,
          decisionType: mapOptionKindToDecisionType(p.kind),
          status: 'PENDING_HUMAN',
          title: p.name,
          description: p.summary,
          reasoning: p.assumptions.join(' '),
          confidence: p.recommended ? 0.85 : 0.72,
          actionPayload: JSON.parse(
            JSON.stringify({
              networkOption: true,
              optionId: p.optionId,
              kind: p.kind,
              recommended: p.recommended,
              parameters: p.parameters,
              targetIssueIds: p.targetIssueIds ?? [],
              targetIssuesPreview: p.targetIssuesPreview ?? [],
              // Expert stances on this plan; the PM's decision trains the arbiter's trust in each expert.
              negotiation: negotiation?.perPlan.get(p.optionId) ?? undefined,
            })
          ),
          impactEstimate: JSON.parse(
            JSON.stringify({
              onTimeBefore: p.onTimeBefore,
              onTimeAfter: p.onTimeAfter,
              onTimeDelta: p.onTimeDelta,
              safeDateBefore: p.safeDateBefore,
              safeDateAfter: p.safeDateAfter,
              p85DaysDelta: p.p85DaysDelta,
              costDelta: p.costDelta,
              marginDelta: p.marginDelta,
            })
          ),
          relatedThreadId: `network:${chainId}`,
        },
      })
      createdDecisionIds.push(decision.id)
      if (draft.key) {
        decisionIdByOptionKey.set(draft.key, decision.id)
      }
      draft.decisionId = decision.id
    }
  } else if (trigger === 'decision_applied') {
    // After an approval brings risk down, expire any remaining superseded pending options
    await db.agentDecision.updateMany({
      where: {
        projectId,
        status: 'PENDING_HUMAN',
        relatedThreadId: { startsWith: 'network:' },
      },
      data: { status: 'EXPIRED' },
    })
  }

  // Persist all events in dependency order with validated payloads and real causedById links
  const allDrafts: NetworkEventDraft[] = [
    ...deliveryDrafts,
    ...optionDrafts,
    ...(negotiation
      ? [negotiation.routed, ...negotiation.critiques, ...negotiation.counters, negotiation.arbitrated]
      : []),
    ...costDrafts,
    ...commitmentDrafts,
    statusDraft,
  ]

  const keyToId = new Map<string, string>()
  const storedEvents: StoredNetworkEvent[] = []

  for (const draft of allDrafts) {
    // Validate payload against zod schema on write
    const validatedPayload = parseEventPayload(draft.type, draft.payload)
    const causedById = draft.causedByKey
      ? keyToId.get(draft.causedByKey) ?? options.causedByEventId ?? null
      : options.causedByEventId ?? null

    const row = await db.networkEvent.create({
      data: {
        projectId,
        chainId,
        causedById,
        type: draft.type,
        source: draft.source,
        audience: draft.audience,
        title: draft.title,
        payload: validatedPayload as unknown as Prisma.InputJsonValue,
        inputsHash,
        decisionId: draft.decisionId ?? (draft.key ? decisionIdByOptionKey.get(draft.key) ?? null : null),
        actorId: draft.actorId ?? options.actorId ?? null,
      },
    })

    if (draft.key) {
      keyToId.set(draft.key, row.id)
    }
    storedEvents.push(hydrateEvent(row))
  }

  const durationMs = Date.now() - started
  if (process.env.NODE_ENV !== 'test') {
    console.info(
      JSON.stringify({
        event: 'network.chain',
        projectId,
        chainId,
        trigger,
        inputsHash,
        eventsCreated: storedEvents.length,
        decisionsCreated: createdDecisionIds.length,
        durationMs,
      })
    )
  }

  return {
    chainId,
    skipped: false,
    inputsHash,
    events: storedEvents,
    createdDecisionIds,
    durationMs,
  }
}

export async function ensureNetworkOptionsAgentProfile(projectId: string, ownerId: string) {
  return db.agentProfile.upsert({
    where: {
      projectId_userId_agentType: {
        projectId,
        userId: ownerId,
        agentType: 'OPTIMIZER',
      },
    },
    update: {},
    create: {
      projectId,
      userId: ownerId,
      agentType: 'OPTIMIZER',
      status: 'ACTIVE',
      preferences: { autonomyLevel: 'SUGGEST' },
    },
  })
}

export async function getProjectAutonomyLevel(projectId: string): Promise<AutonomyLevel> {
  const profile = await db.agentProfile.findFirst({
    where: { projectId, agentType: 'OPTIMIZER' },
    select: { preferences: true },
  })
  const prefs = (profile?.preferences ?? {}) as { autonomyLevel?: AutonomyLevel }
  const valid: AutonomyLevel[] = ['MONITOR', 'SUGGEST', 'NEGOTIATE', 'LOW_RISK', 'FULL_AUTO']
  return prefs.autonomyLevel && valid.includes(prefs.autonomyLevel)
    ? prefs.autonomyLevel
    : 'SUGGEST'
}

export async function getNetworkSnapshot(
  projectId: string,
  requestedChainId?: string
): Promise<NetworkSnapshot> {
  const [project, recentEvents, decisions, autonomyLevel] = await Promise.all([
    db.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { id: true, name: true },
    }),
    db.networkEvent.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
    db.agentDecision.findMany({
      where: {
        projectId,
        relatedThreadId: { startsWith: 'network:' },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    getProjectAutonomyLevel(projectId),
  ])

  // Group into chains ordered newest first
  const chainMap = new Map<string, typeof recentEvents>()
  for (const ev of recentEvents) {
    const arr = chainMap.get(ev.chainId)
    if (arr) arr.push(ev)
    else chainMap.set(ev.chainId, [ev])
  }

  const chains: NetworkChainSummary[] = Array.from(chainMap.entries())
    .map(([chainId, rows]) => {
      const sorted = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      const statusRow = [...sorted].reverse().find((r) => r.type === 'STATUS_PUBLISHED')
      const forecastRow = [...sorted].reverse().find((r) => r.type === 'FORECAST_UPDATED')
      const lastRow = sorted[sorted.length - 1]

      let riskBand: 'safe' | 'watch' | 'at_risk' | null = null
      let onTimeProbability: number | null = null
      if (forecastRow) {
        try {
          const p = parseEventPayload('FORECAST_UPDATED', forecastRow.payload)
          riskBand = p.riskBand
          onTimeProbability = p.onTimeProbability
        } catch {}
      }

      return {
        chainId,
        createdAt: lastRow.createdAt.toISOString(),
        eventCount: sorted.length,
        headline: statusRow?.title ?? sorted[0]?.title ?? 'Network chain',
        riskBand,
        onTimeProbability,
      }
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 15)

  const selectedChainId =
    requestedChainId && chainMap.has(requestedChainId)
      ? requestedChainId
      : chains[0]?.chainId ?? null

  const selectedRows = selectedChainId
    ? [...(chainMap.get(selectedChainId) ?? [])].sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime()
      )
    : []

  const negotiationChainId = recentEvents.find((e) => e.type === 'ARBITRATED')?.chainId ?? null
  const negotiationRows = negotiationChainId
    ? [...(chainMap.get(negotiationChainId) ?? [])].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    : []

  const latestStatusRow = recentEvents.find((e) => e.type === 'STATUS_PUBLISHED') ?? null
  const latestForecastRow = recentEvents.find((e) => e.type === 'FORECAST_UPDATED') ?? null

  const decisionSummaries = decisions.map(hydrateDecision)
  const pendingDecisions = decisionSummaries.filter((d) => d.status === 'PENDING_HUMAN')
  const appliedDecisions = decisionSummaries.filter(
    (d) => d.status === 'APPROVED_BY_HUMAN' && d.wasExecuted
  )

  return {
    projectId: project.id,
    projectName: project.name,
    autonomyLevel,
    selectedChainId,
    chains,
    events: selectedRows.map(hydrateEvent),
    negotiationEvents: negotiationRows.map(hydrateEvent),
    pendingDecisions,
    appliedDecisions,
    recentDecisions: decisionSummaries.slice(0, 12),
    latestStatus: latestStatusRow
      ? (hydrateEvent(latestStatusRow) as StoredNetworkEvent<'STATUS_PUBLISHED'>)
      : null,
    latestForecast: latestForecastRow
      ? (hydrateEvent(latestForecastRow) as StoredNetworkEvent<'FORECAST_UPDATED'>)
      : null,
    lastRunAt: recentEvents[0]?.createdAt.toISOString() ?? null,
  }
}

export async function getRoleFeedEvents(
  projectId: string,
  role: DepartmentRole,
  limit = 12
): Promise<StoredNetworkEvent[]> {
  const rows = await db.networkEvent.findMany({
    where: {
      projectId,
      audience: { has: role },
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
  return rows.map(hydrateEvent)
}

export async function getLatestEventByType<T extends NetworkEventType>(
  projectId: string,
  type: T
): Promise<StoredNetworkEvent<T> | null> {
  const row = await db.networkEvent.findFirst({
    where: { projectId, type },
    orderBy: { createdAt: 'desc' },
  })
  return row ? (hydrateEvent(row) as StoredNetworkEvent<T>) : null
}

export function hydrateEvent(row: {
  id: string
  projectId: string
  chainId: string
  causedById: string | null
  type: NetworkEventType
  source: NetworkRole
  audience: DepartmentRole[]
  title: string
  payload: unknown
  inputsHash: string
  decisionId: string | null
  actorId: string | null
  createdAt: Date
}): StoredNetworkEvent {
  return {
    id: row.id,
    projectId: row.projectId,
    chainId: row.chainId,
    causedById: row.causedById,
    type: row.type,
    source: row.source,
    audience: row.audience,
    title: row.title,
    payload: parseEventPayload(row.type, row.payload) as NetworkPayloadMap[NetworkEventType],
    inputsHash: row.inputsHash,
    decisionId: row.decisionId,
    actorId: row.actorId,
    createdAt: row.createdAt.toISOString(),
  }
}

function hydrateDecision(row: {
  id: string
  relatedThreadId?: string | null
  status: AgentDecisionStatus
  title: string
  description: string
  reasoning: string
  wasExecuted: boolean
  executedAt: Date | null
  reviewedAt: Date | null
  reviewNote: string | null
  createdAt: Date
  impactEstimate: unknown
  actionPayload: unknown
  actualOutcome: unknown
}): NetworkDecisionSummary {
  const actionPayload = (row.actionPayload ?? {}) as Record<string, unknown>
  const impact = (row.impactEstimate ?? {}) as Record<string, unknown>
  const outcome = (row.actualOutcome ?? {}) as Record<string, unknown>

  return {
    id: row.id,
    optionId: String(actionPayload.optionId ?? row.id),
    chainId: row.relatedThreadId?.startsWith('network:') ? row.relatedThreadId.slice('network:'.length) : null,
    kind: (actionPayload.kind as OptionKind) ?? 'REDUCE_SCOPE',
    status: row.status,
    title: row.title,
    description: row.description,
    reasoning: row.reasoning,
    recommended: Boolean(actionPayload.recommended),
    wasExecuted: row.wasExecuted,
    executedAt: row.executedAt?.toISOString() ?? null,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewNote: row.reviewNote,
    createdAt: row.createdAt.toISOString(),
    impactEstimate: {
      onTimeBefore: typeof impact.onTimeBefore === 'number' ? impact.onTimeBefore : null,
      onTimeAfter: typeof impact.onTimeAfter === 'number' ? impact.onTimeAfter : null,
      onTimeDelta: typeof impact.onTimeDelta === 'number' ? impact.onTimeDelta : null,
      safeDateBefore: typeof impact.safeDateBefore === 'string' ? impact.safeDateBefore : null,
      safeDateAfter: typeof impact.safeDateAfter === 'string' ? impact.safeDateAfter : null,
      p85DaysDelta: typeof impact.p85DaysDelta === 'number' ? impact.p85DaysDelta : null,
      costDelta: typeof impact.costDelta === 'number' ? impact.costDelta : null,
      marginDelta: typeof impact.marginDelta === 'number' ? impact.marginDelta : null,
    },
    actionPayload,
    canUndo: Boolean(row.wasExecuted && outcome.undoSnapshot && !outcome.undoneAt),
  }
}

function mapOptionKindToDecisionType(kind: OptionKind): AgentDecisionType {
  switch (kind) {
    case 'REDUCE_SCOPE':
      return 'SPRINT_REPLANNING'
    case 'ADD_PEOPLE':
    case 'OVERTIME':
      return 'WORKLOAD_REBALANCE'
    case 'CHANGE_ORDER':
      return 'DEADLINE_EXTENSION'
    default:
      return 'SPRINT_REPLANNING'
  }
}

function computeResourceHints(
  openIssues: CandidateIssue[],
  allocations: Array<{
    userId: string
    hourlyRate: number
    allocatedHours: number
    totalCapacityHours: number
    availableHours: number
    velocityScore: number
    skillTags: string[]
    burnoutRiskScore: number
    consecutiveOvertimeWeeks: number
    averageWeeklyHours: number
    user: { name: string | null; email: string }
  }>,
  history: Awaited<ReturnType<typeof loadRecommendationHistory>>
) {
  if (allocations.length === 0 || openIssues.length === 0) return []
  try {
    const team: CapacityInfo[] = allocations.map((a) => ({
      userId: a.userId,
      userName: a.user.name ?? a.user.email,
      totalCapacity: a.totalCapacityHours || 40,
      allocatedHours: a.allocatedHours,
      availableHours: a.availableHours,
      utilizationPercent:
        a.totalCapacityHours > 0 ? Math.round((a.allocatedHours / a.totalCapacityHours) * 100) : 0,
      velocity: a.velocityScore || 1,
      skills: a.skillTags ?? [],
      burnoutRisk: a.burnoutRiskScore,
      overtimeWeeks: a.consecutiveOvertimeWeeks,
      avgWeeklyHours: a.averageWeeklyHours || 40,
      taskCount: openIssues.filter((i) => i.assigneeId === a.userId).length,
      costRate: a.hourlyRate,
    }))

    const tasks: TaskInfo[] = openIssues.slice(0, 60).map((i) => ({
      id: i.id,
      number: i.number,
      title: i.title,
      type: 'TASK',
      status: i.status,
      priority: i.priority,
      assigneeId: i.assigneeId,
      assigneeName: i.assigneeName,
      sprintId: i.sprintId,
      dueDate: null,
      startDate: null,
      estimatedHours: 8,
      dependencies: [],
      storyPoints: 2,
    }))

    const state: PlanningState = {
      tasks,
      team,
      risks: [],
      deliveryConfidence: 70,
      activeSprint: null,
    }

    return generateRecommendations(
      state,
      {
        deliverySlippageWeight: 0.4,
        costOverrunWeight: 0.2,
        overworkWeight: 0.25,
        onTimeBonusWeight: 0.15,
        maxChangesPerCycle: 5,
        burnoutThreshold: 70,
        overworkHoursWeekly: 50,
      },
      history
    )
  } catch {
    return []
  }
}


