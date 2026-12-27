'use client'

import { DevBoardPreview, TeamPreview, TicketsPreview } from './work-preview'
import type { TicketFilters } from '@/lib/tickets/filters'
import React, { useState } from 'react'
import { ProjectNav } from '@/app/(main)/(pages)/projects/[projectId]/_components/project-nav'
import {
  ManagerHomeClient,
  type ManagerHomeViewProps,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/_components/manager-home-client'
import { PlanClient } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/plan/_components/plan-client'
import { ExecutiveView } from '@/app/(main)/(pages)/projects/[projectId]/executives/_components/executive-view'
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
  type EvidenceContext,
} from '@/lib/evidence'
import {
  buildAttentionList,
  buildCheckedSummary,
  buildSinceLastCheck,
  evaluateForecastStaleness,
  evaluateJiraSyncStaleness,
} from '@/lib/attention'
import type { ForecastDTO } from '@/lib/forecast/service'
import type { StoredNetworkEvent } from '@/lib/network/events'
import type { NetworkDecisionSummary, NetworkSnapshot } from '@/lib/network/runner'
import type { ProjectEvidenceBundle } from '@/lib/project-views/load-project-view'

const NOW = new Date('2026-12-27T14:05:00.000Z')
const CHECKED_2H_AGO = '2026-12-27T12:05:00.000Z'
const CHECKED_YESTERDAY = '2026-12-26T12:05:00.000Z'
const PROJECT_ID = 'preview-kafka'

function makeForecast(
  overrides: Partial<StoredNetworkEvent<'FORECAST_UPDATED'>['payload']> = {},
  createdAt = CHECKED_2H_AGO,
  id = 'ev-f-latest',
): StoredNetworkEvent<'FORECAST_UPDATED'> {
  return {
    id,
    projectId: PROJECT_ID,
    chainId: 'b71762f9-preview',
    causedById: null,
    type: 'FORECAST_UPDATED',
    source: 'DELIVERY',
    audience: ['PROJECT_MANAGER', 'EXECUTIVE', 'FINANCE', 'SALES', 'DEVELOPER'],
    title: 'Forecast',
    payload: {
      scopeLabel: 'Whole project',
      remainingItems: 57,
      weeklyMean: 12.2,
      historyWeeks: 12,
      status: 'OK',
      targetDate: '2027-01-22T00:00:00.000Z',
      onTimeProbability: 0.42,
      p50Date: '2027-01-23T00:00:00.000Z',
      p85Date: '2027-01-31T00:00:00.000Z',
      p95Date: '2027-02-07T00:00:00.000Z',
      riskBand: 'at_risk',
      budget: 145000,
      overBudgetProbability: 0.09,
      totalCostP50: 124000,
      totalCostP85: 140000,
      weeklyRunRate: 14600,
      contractValue: null,
      marginP85: null,
      contractType: 'INTERNAL',
      calibrationObservations: 0,
      calibrationApplied: false,
      runs: 10000,
      backfilledShare: 0,
      warnings: [],
      economicsSources: {
        teamSize: 'resource-allocations',
        weeklyTeamCost: 'resource-allocations',
        costToDate: 'estimated: 6.5 weeks + approved expenses',
        budget: 'project',
        contractValue: 'none',
      },
      confidence: 'HIGH',
      scopeGrowthModelled: false,
      inputsSummary: {
        remainingItems: 57,
        weeklyThroughput: [14, 11, 16, 9, 12, 13, 10, 14, 12, 11, 15, 10],
        teamSize: 4,
        weeklyRunRate: 14600,
        budget: 145000,
        targetDate: '2027-01-22T00:00:00.000Z',
      },
      ...overrides,
    },
    inputsHash: 'hash-current',
    decisionId: null,
    actorId: null,
    createdAt,
  }
}

type Fixture = {
  id: string
  label: string
  bundle: ProjectEvidenceBundle
  decisions: NetworkDecisionSummary[]
  checkError: string | null
}

/** Pending rows of one check: the recommended plan plus two alternatives to it. */
function makeDecisions(): NetworkDecisionSummary[] {
  const make = (
    id: string,
    title: string,
    kind: NetworkDecisionSummary['kind'],
    recommended: boolean,
    after: number,
    safeDateAfter: string,
    costDelta: number,
    parameters: Record<string, number>,
    objection: { role: string; reason: string } | null,
    assumption: string,
  ): NetworkDecisionSummary => ({
    id,
    optionId: id,
    chainId: 'b71762f9-preview',
    kind,
    status: 'PENDING_HUMAN',
    title,
    description: assumption,
    reasoning: assumption,
    recommended,
    wasExecuted: false,
    executedAt: null,
    reviewedAt: null,
    reviewNote: null,
    createdAt: CHECKED_2H_AGO,
    impactEstimate: {
      onTimeBefore: 0.42,
      onTimeAfter: after,
      onTimeDelta: after - 0.42,
      safeDateBefore: '2027-01-31T00:00:00.000Z',
      safeDateAfter,
      p85DaysDelta: 0,
      costDelta,
      marginDelta: null,
    },
    actionPayload: {
      parameters,
      targetIssuesPreview: Array.from({ length: parameters.cutItems ?? 0 }, (_, i) => ({
        id: `i${i}`,
        number: 412 + i,
        title: `Low-priority ticket ${i + 1}`,
        priority: 'LOW',
        assigneeName: i % 2 ? 'Asha' : null,
      })),
      negotiation: {
        stances: {
          QUALITY: { stance: 'support' },
          CAPACITY: { stance: 'support' },
          COST: {
            stance: objection?.role === 'COST' ? 'object' : 'support',
            reason: objection?.reason,
          },
          COMMITMENT: {
            stance: objection?.role === 'COMMITMENT' ? 'object' : 'neutral',
            reason: objection?.reason,
          },
        },
      },
    },
    canUndo: false,
  })
  return [
    make(
      'cut-18',
      'Move 18 low-priority tickets to the next release',
      'REDUCE_SCOPE',
      true,
      0.89,
      '2027-01-20T00:00:00.000Z',
      22000,
      { cutItems: 18 },
      { role: 'COMMITMENT', reason: '18 of 57 planned tickets slip.' },
      'Remaining scope reduced by 18 tickets',
    ),
    make(
      'cut-9',
      'Move 9 low-priority tickets to the next release',
      'REDUCE_SCOPE',
      false,
      0.68,
      '2027-01-26T00:00:00.000Z',
      11000,
      { cutItems: 9 },
      null,
      'Remaining scope reduced by 9 tickets',
    ),
    make(
      'add-1',
      'Add 1 developer',
      'ADD_PEOPLE',
      false,
      0.57,
      '2027-01-28T00:00:00.000Z',
      -13000,
      { addPeople: 1 },
      {
        role: 'COST',
        reason: 'Raises the cost we plan for to $153k, over the $145k budget.',
      },
      'Two weeks to get up to speed',
    ),
  ]
}

function makeSnapshot(bundle: ProjectEvidenceBundle, decisions: NetworkDecisionSummary[]): NetworkSnapshot {
  return {
    projectId: PROJECT_ID,
    projectName: bundle.project.name,
    autonomyLevel: 'SUGGEST' as NetworkSnapshot['autonomyLevel'],
    selectedChainId: null,
    chains: [],
    events: [],
    pendingDecisions: decisions,
    appliedDecisions: [],
    negotiationEvents: [],
    recentDecisions: [],
    latestStatus: null,
    latestForecast: bundle.events.latestForecast,
    lastRunAt: bundle.events.latestForecast?.createdAt ?? null,
  }
}

/** Only the fields the curve reads, matching the stored check's dates. */
function makeCurve(bundle: ProjectEvidenceBundle): ForecastDTO | null {
  const f = bundle.events.latestForecast?.payload
  if (!f || f.status !== 'OK' || f.remainingItems === 0) return null
  return {
    status: 'OK',
    remainingItems: f.remainingItems,
    dates: {
      p10: '2027-01-12T00:00:00.000Z',
      p50: f.p50Date,
      p70: '2027-01-27T00:00:00.000Z',
      p85: f.p85Date,
      p90: '2027-02-03T00:00:00.000Z',
      p95: f.p95Date,
    },
    target: f.targetDate ? { date: f.targetDate, onTimeProbability: f.onTimeProbability ?? 0 } : null,
    curve: [
      { date: '2027-01-08T00:00:00.000Z', probabilityDone: 0.02 },
      { date: '2027-01-15T00:00:00.000Z', probabilityDone: 0.18 },
      { date: '2027-02-14T00:00:00.000Z', probabilityDone: 0.99 },
    ],
  } as unknown as ForecastDTO
}

function homeProps({ bundle: b, checkError }: Fixture): ManagerHomeViewProps {
  return {
    projectId: PROJECT_ID,
    headlineState: b.headlineState,
    targetDate: b.events.latestForecast?.payload.targetDate ?? null,
    targetChance: b.evidence.targetChance,
    dateSafe: b.evidence.dateSafe,
    dateEven: b.evidence.dateEven,
    workLeft: b.evidence.workLeft,
    finishedTickets: b.counts.finishedTickets,
    tuned: b.tuned,
    staleness: b.staleness,
    jiraSync: b.jiraSync,
    attention: b.attention,
    checkedSummary: b.checkedSummary,
    sinceLastCheck: b.sinceLastCheck,
    setupFlags: b.setupFlags,
    canManage: true,
    initialCheckError: checkError,
    previewMode: true,
  }
}

function makeFixtures(): Fixture[] {
  const fAtRisk = makeForecast()
  const fPrev = makeForecast(
    {
      onTimeProbability: 0.51,
      remainingItems: 51,
      p85Date: '2027-01-28T00:00:00.000Z',
    },
    CHECKED_YESTERDAY,
    'ev-f-prev',
  )
  const commAtRisk: StoredNetworkEvent<'COMMITMENT_ASSESSED'> = {
    id: 'ev-comm-1',
    projectId: PROJECT_ID,
    chainId: 'b71762f9-preview',
    causedById: fAtRisk.id,
    type: 'COMMITMENT_ASSESSED',
    source: 'COMMITMENT',
    audience: ['SALES', 'PROJECT_MANAGER', 'EXECUTIVE'],
    title: 'Commitments',
    payload: {
      safeDate: '2027-01-31T00:00:00.000Z',
      likelyDate: '2027-01-23T00:00:00.000Z',
      targetDate: '2027-01-22T00:00:00.000Z',
      targetOnTimeProbability: 0.42,
      targetAtRisk: true,
      commitments: [
        {
          id: 'c1',
          title: 'Enterprise rollout',
          committedTo: 'Acme Corp',
          committedDate: '2027-01-22T00:00:00.000Z',
          onTimeProbability: 0.42,
          riskLevel: 'HIGH',
          status: 'AT_RISK',
          atRisk: true,
        },
        {
          id: 'c2',
          title: 'Partner beta',
          committedTo: 'Northwind',
          committedDate: '2027-01-24T00:00:00.000Z',
          onTimeProbability: 0.52,
          riskLevel: 'HIGH',
          status: 'AT_RISK',
          atRisk: true,
        },
      ],
      atRiskCount: 2,
    },
    inputsHash: 'hash-current',
    decisionId: null,
    actorId: null,
    createdAt: CHECKED_2H_AGO,
  }
  const optPayload: StoredNetworkEvent<'OPTION_PROPOSED'>['payload'] = {
    optionId: 'cut-18',
    name: 'Move 18 low-priority tickets to the next release',
    summary: 'Saves $22k',
    kind: 'REDUCE_SCOPE',
    recommended: true,
    isRiskCheck: false,
    onTimeBefore: 0.42,
    onTimeAfter: 0.89,
    onTimeDelta: 0.47,
    safeDateBefore: '2027-01-31T00:00:00.000Z',
    safeDateAfter: '2027-01-20T00:00:00.000Z',
    p85DaysDelta: -11,
    costDelta: 22000,
    marginDelta: null,
    totalCostP85: 118000,
    overBudgetProbability: 0.04,
    parameters: { cutItems: 18 },
    assumptions: ['Remaining scope reduced by 18 tickets'],
  }

  const build = (opts: {
    headlineState: ManagerHomeViewProps['headlineState']
    forecast: StoredNetworkEvent<'FORECAST_UPDATED'> | null
    previous?: StoredNetworkEvent<'FORECAST_UPDATED'> | null
    commitment?: StoredNetworkEvent<'COMMITMENT_ASSESSED'> | null
    tuned?: boolean
    staleInputs?: boolean
    pendingPlan?: boolean
    hasTickets?: boolean
    hasTargetDate?: boolean
    hasBudget?: boolean
    hasRates?: boolean
    checkError?: string | null
    finishedTickets?: number
    replay?: boolean
    /** Recommended plan was rejected; only its alternatives are left. */
    rejected?: boolean
  }): Omit<Fixture, 'id' | 'label'> => {
    const ctx: EvidenceContext = {
      projectId: PROJECT_ID,
      forecastEvent: opts.forecast,
      commitmentEvent: opts.commitment ?? null,
    }
    const staleness = evaluateForecastStaleness({
      checkedAt: opts.forecast?.createdAt ?? null,
      storedInputsHash: opts.forecast?.inputsHash ?? null,
      currentInputsHash: opts.staleInputs ? 'hash-changed' : (opts.forecast?.inputsHash ?? null),
      now: NOW,
    })
    const jiraSync = evaluateJiraSyncStaleness({
      hasConnection: Boolean(opts.replay),
      isReplay: Boolean(opts.replay),
    })
    const targetChance = buildTargetChance(ctx)
    const costOverChance = buildCostOverChance(ctx)
    const hasTickets = opts.hasTickets ?? true
    const hasTargetDate = opts.hasTargetDate ?? true
    const hasBudget = opts.hasBudget ?? true
    const hasHourlyRates = opts.hasRates ?? true

    const attention = buildAttentionList({
      projectId: PROJECT_ID,
      viewerRole: 'PROJECT_MANAGER',
      viewerUserId: 'u-pm',
      canManage: true,
      evidenceContext: ctx,
      staleness,
      jiraSync,
      pendingPlan: opts.pendingPlan
        ? {
            id: 'dec-1',
            title: 'Move 18 low-priority tickets to the next release',
            optionPayload: optPayload,
            supportingCount: 3,
            objections: [{ role: 'Commitment', reason: '18 of 57 planned tickets slip.' }],
            createdAt: CHECKED_2H_AGO,
          }
        : null,
      pendingDecisionsCount: opts.pendingPlan ? 1 : 0,
      unassignedCriticalCount: 0,
      hasHourlyRates,
      now: NOW,
    })

    const checkedSummary = buildCheckedSummary({
      projectId: PROJECT_ID,
      targetChance,
      budgetOverChance: costOverChance,
      promises: opts.commitment?.payload.commitments ?? [],
      hasForecast: Boolean(opts.forecast && opts.forecast.payload.status === 'OK'),
      hasBudget,
      hasHourlyRates,
      hasTargetDate,
    })

    const workLeft = buildWorkLeft(ctx, {
      count: opts.forecast ? opts.forecast.payload.remainingItems : hasTickets ? 24 : 0,
      asOf: opts.forecast?.createdAt ?? NOW.toISOString(),
    })
    const all = makeDecisions()

    return {
      checkError: opts.checkError ?? null,
      decisions: opts.pendingPlan ? all : opts.rejected ? all.filter((d) => !d.recommended) : [],
      bundle: {
        project: {
          id: PROJECT_ID,
          name: 'Kafka 4.0',
          key: 'KAFKA',
          targetDate: hasTargetDate ? '2027-01-22T00:00:00.000Z' : null,
          totalBudget: hasBudget ? 145000 : null,
          contractValue: null,
          contractType: 'INTERNAL',
        },
        headlineState: opts.headlineState,
        tuned: opts.tuned ?? false,
        counts: {
          totalTickets: hasTickets ? 177 : 0,
          openTickets: opts.forecast?.payload.remainingItems ?? 0,
          finishedTickets: opts.finishedTickets ?? 120,
          openBugs: 4,
          unassignedCritical: 0,
        },
        events: {
          latestForecast: opts.forecast,
          previousForecast: opts.previous ?? null,
          latestCost: null,
          latestCommitment: opts.commitment ?? null,
          latestStatus: null,
          latestWorkChanged: null,
          forecastHistory: [opts.forecast, opts.previous ?? null].filter(
            (e): e is StoredNetworkEvent<'FORECAST_UPDATED'> => e !== null,
          ),
        },
        evidence: {
          targetChance,
          dateSafe: buildDateSafe(ctx),
          dateEven: buildDateEven(ctx),
          workLeft,
          workPace: buildWorkPace(ctx),
          costOverChance,
          costP85: buildCostP85(ctx),
          costP50: buildCostP50(ctx),
          costWeekly: buildCostWeekly(ctx),
          costToDate: buildCostToDate(ctx),
          costBudget: buildCostBudget(ctx),
          openBugs: buildQualityOpenBugs(PROJECT_ID, 4, NOW.toISOString()),
        },
        staleness,
        jiraSync,
        pendingPlan: null,
        pendingDecisionsCount: opts.pendingPlan ? 1 : 0,
        attention,
        checkedSummary,
        sinceLastCheck: buildSinceLastCheck(opts.forecast, opts.previous ?? null),
        setupFlags: {
          hasTickets,
          hasTargetDate,
          hasBudget,
          hasHourlyRates,
          hasCompletedCheck: Boolean(opts.forecast),
        },
      },
    }
  }

  const fOnTrack = makeForecast({
    onTimeProbability: 0.89,
    riskBand: 'safe',
    p85Date: '2027-01-19T00:00:00.000Z',
    calibrationApplied: true,
    calibrationObservations: 14,
  })
  const fNoTarget = makeForecast({
    targetDate: null,
    onTimeProbability: null,
    riskBand: null,
  })
  const fInsufficient = makeForecast({
    status: 'INSUFFICIENT_DATA',
    remainingItems: 18,
    weeklyMean: 0,
  })
  const fAllDone = makeForecast({ remainingItems: 0, onTimeProbability: 1, riskBand: 'safe' })

  return [
    {
      id: 'at-risk-pending-plan',
      label: 'At risk + pending plan (untuned, replay)',
      ...build({
        headlineState: 'ok',
        forecast: fAtRisk,
        previous: fPrev,
        commitment: commAtRisk,
        pendingPlan: true,
        tuned: false,
        replay: true,
      }),
    },
    {
      id: 'plan-out-of-date',
      label: 'Waiting plan out of date',
      ...build({
        headlineState: 'ok',
        forecast: fAtRisk,
        commitment: commAtRisk,
        pendingPlan: true,
        staleInputs: true,
      }),
    },
    {
      id: 'plan-rejected',
      label: 'Recommended plan rejected',
      ...build({
        headlineState: 'ok',
        forecast: fAtRisk,
        rejected: true,
        staleInputs: true,
      }),
    },
    {
      id: 'on-track-nothing-needs-you',
      label: 'On track + nothing needs you (tuned)',
      ...build({
        headlineState: 'ok',
        forecast: fOnTrack,
        tuned: true,
      }),
    },
    {
      id: 'no-tickets',
      label: 'No tickets',
      ...build({
        headlineState: 'no_tickets',
        forecast: null,
        hasTickets: false,
        hasTargetDate: false,
        hasBudget: false,
        hasRates: false,
        finishedTickets: 0,
      }),
    },
    {
      id: 'no-check',
      label: 'Tickets, no check yet',
      ...build({
        headlineState: 'no_check',
        forecast: null,
        hasTickets: true,
        hasTargetDate: true,
        hasBudget: false,
        hasRates: false,
        finishedTickets: 12,
      }),
    },
    {
      id: 'insufficient-history',
      label: 'Too little history',
      ...build({
        headlineState: 'insufficient_history',
        forecast: fInsufficient,
        finishedTickets: 3,
      }),
    },
    {
      id: 'all-done',
      label: 'All work finished',
      ...build({
        headlineState: 'all_done',
        forecast: fAllDone,
        finishedTickets: 180,
      }),
    },
    {
      id: 'no-target-date',
      label: 'No promised date',
      ...build({
        headlineState: 'no_target_date',
        forecast: fNoTarget,
        hasTargetDate: false,
      }),
    },
    {
      id: 'check-failed',
      label: 'Check failed (keeps old result)',
      ...build({
        headlineState: 'ok',
        forecast: fAtRisk,
        staleInputs: true,
        checkError: 'Forecast worker timed out.',
      }),
    },
  ]
}

const PAGES = [
  { id: 'home', label: 'Manager Home' },
  { id: 'plan', label: 'Manager Plan' },
  { id: 'executive', label: 'Executive' },
  { id: 'tickets', label: 'Work: List' },
  { id: 'team', label: 'Team' },
  { id: 'dev-board', label: 'Developer board' },
] as const
type PageId = (typeof PAGES)[number]['id']

const buttonClass = (active: boolean) =>
  active
    ? 'rounded-md bg-white px-2.5 py-1 text-xs font-medium text-black'
    : 'rounded-md border border-white/15 px-2.5 py-1 text-xs text-neutral-300 hover:bg-white/10'

export function ProjectPagesPreviewClient({
  initialState,
  initialPage,
  ticketFilters = {},
}: {
  initialState?: string
  initialPage?: string
  ticketFilters?: TicketFilters
}) {
  const [fixtures] = useState(makeFixtures)
  const [selectedId, setSelectedId] = useState(initialState ?? fixtures[0].id)
  const [page, setPage] = useState<PageId>(PAGES.find((p) => p.id === initialPage)?.id ?? 'home')
  const active = fixtures.find((f) => f.id === selectedId) ?? fixtures[0]
  const { bundle } = active

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white">
      <div className="space-y-2 border-b border-white/15 bg-[#111111] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Preview page">
          <span className="mr-1 text-xs text-neutral-400">Page</span>
          {PAGES.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === page}
              onClick={() => setPage(p.id)}
              className={buttonClass(p.id === page)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Preview state">
          <span className="mr-1 text-xs text-neutral-400">State</span>
          {fixtures.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === active.id}
              onClick={() => setSelectedId(f.id)}
              className={buttonClass(f.id === active.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <ProjectNav
        projectId={PROJECT_ID}
        name={bundle.project.name}
        projectKey={bundle.project.key}
        myRoute="project-manager"
        pendingDecisionsCount={bundle.pendingDecisionsCount}
        isReplay={bundle.jiraSync.isReplay}
      />

      <div key={`${page}:${active.id}`}>
        {page === 'home' && <ManagerHomeClient {...homeProps(active)} />}
        {page === 'plan' && <PlanPreview bundle={bundle} decisions={active.decisions} />}
        {page === 'tickets' && (
          <TicketsPreview projectId={PROJECT_ID} projectKey={bundle.project.key} filters={ticketFilters} />
        )}
        {page === 'team' && <TeamPreview projectId={PROJECT_ID} />}
        {page === 'dev-board' && <DevBoardPreview projectId={PROJECT_ID} projectKey={bundle.project.key} />}
        {page === 'executive' && <ExecutiveView projectId={PROJECT_ID} bundle={bundle} lastDecision={null} />}
      </div>
    </div>
  )
}

function PlanPreview({ bundle, decisions }: Pick<Fixture, 'bundle' | 'decisions'>) {
  const [snapshot] = useState(() => makeSnapshot(bundle, decisions))
  return (
    <PlanClient
      projectId={PROJECT_ID}
      projectKey={bundle.project.key}
      bundle={bundle}
      snapshot={snapshot}
      curveForecast={makeCurve(bundle)}
      trackRecord={{
        enoughData: false,
        completedSprints: 0,
        scoredCheckpoints: 0,
        p85Hits: 0,
        p85HitRate: null,
        tunedCheckpoints: 0,
        summarySentence: 'Not enough finished sprints to score our forecasts for this team yet.',
        overlapNote: 'Needs at least 3 completed sprints and 10 scored checkpoints.',
      }}
      jiraWriteBackEnabled={false}
      jiraDeferVersionName="Next release"
      sprints={[]}
      userNames={{}}
      canManage
      initialChainRequested={false}
    />
  )
}
