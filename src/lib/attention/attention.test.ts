import { describe, expect, it } from 'vitest'
import {
  buildAttentionList,
  buildCheckedSummary,
  buildSinceLastCheck,
  evaluateForecastStaleness,
  evaluateJiraSyncStaleness,
  type AttentionInput,
} from './index'
import { buildCostOverChance, buildTargetChance } from '@/lib/evidence'
import { parseEventPayload, type StoredNetworkEvent } from '@/lib/network/events'

function makeForecastEvent(
  overrides: Record<string, unknown> = {},
  meta: Partial<StoredNetworkEvent<'FORECAST_UPDATED'>> = {},
): StoredNetworkEvent<'FORECAST_UPDATED'> {
  return {
    id: meta.id ?? 'ev-f1',
    projectId: 'proj-1',
    chainId: meta.chainId ?? 'chain-1',
    causedById: null,
    type: 'FORECAST_UPDATED',
    source: 'DELIVERY',
    audience: ['PROJECT_MANAGER', 'EXECUTIVE', 'FINANCE', 'SALES', 'DEVELOPER'],
    title: 'Forecast',
    payload: parseEventPayload('FORECAST_UPDATED', {
      scopeLabel: 'Whole project',
      remainingItems: 57,
      weeklyMean: 12,
      historyWeeks: 12,
      status: 'OK',
      targetDate: '2027-01-22T00:00:00.000Z',
      onTimeProbability: 0.42,
      p50Date: '2027-01-23T00:00:00.000Z',
      p85Date: '2027-01-31T00:00:00.000Z',
      p95Date: '2027-02-06T00:00:00.000Z',
      riskBand: 'at_risk',
      budget: 145000,
      overBudgetProbability: 0.54,
      totalCostP50: 130000,
      totalCostP85: 152000,
      weeklyRunRate: 14600,
      contractValue: null,
      marginP85: null,
      contractType: 'INTERNAL',
      calibrationObservations: 0,
      calibrationApplied: false,
      runs: 10000,
      inputsSummary: {
        remainingItems: 57,
        weeklyThroughput: [12, 11, 13, 12],
        teamSize: 4,
        weeklyRunRate: 14600,
        budget: 145000,
        targetDate: '2027-01-22T00:00:00.000Z',
      },
      ...overrides,
    }),
    inputsHash: meta.inputsHash ?? 'hash-a',
    decisionId: null,
    actorId: null,
    createdAt: meta.createdAt ?? '2026-12-27T12:00:00.000Z',
  }
}

function makeCommitmentEvent(
  commitments: Array<{
    id: string
    title: string
    committedTo: string
    committedDate: string
    onTimeProbability: number
  }>,
): StoredNetworkEvent<'COMMITMENT_ASSESSED'> {
  return {
    id: 'ev-comm',
    projectId: 'proj-1',
    chainId: 'chain-1',
    causedById: 'ev-f1',
    type: 'COMMITMENT_ASSESSED',
    source: 'COMMITMENT',
    audience: ['SALES', 'PROJECT_MANAGER', 'EXECUTIVE'],
    title: 'Commitments',
    payload: parseEventPayload('COMMITMENT_ASSESSED', {
      safeDate: '2027-01-31T00:00:00.000Z',
      likelyDate: '2027-01-23T00:00:00.000Z',
      targetDate: '2027-01-22T00:00:00.000Z',
      targetOnTimeProbability: 0.42,
      targetAtRisk: true,
      commitments: commitments.map((c) => ({
        ...c,
        riskLevel: 'HIGH',
        status: 'AT_RISK',
        atRisk: c.onTimeProbability < 0.7,
      })),
      atRiskCount: commitments.filter((c) => c.onTimeProbability < 0.7).length,
    }),
    inputsHash: 'hash-a',
    decisionId: null,
    actorId: null,
    createdAt: '2026-12-27T12:00:00.000Z',
  }
}

function baseInput(overrides: Partial<AttentionInput> = {}): AttentionInput {
  const fEv = makeForecastEvent()
  return {
    projectId: 'proj-1',
    viewerRole: 'PROJECT_MANAGER',
    viewerUserId: 'u-pm',
    canManage: true,
    canEditTickets: true,
    evidenceContext: { projectId: 'proj-1', forecastEvent: fEv },
    staleness: evaluateForecastStaleness({
      checkedAt: '2026-12-27T12:00:00.000Z',
      storedInputsHash: 'hash-a',
      currentInputsHash: 'hash-a',
      now: new Date('2026-12-27T14:00:00.000Z'),
    }),
    jiraSync: evaluateJiraSyncStaleness({
      hasConnection: false,
      isReplay: false,
    }),
    pendingPlan: null,
    pendingDecisionsCount: 0,
    unassignedCriticalCount: 0,
    hasHourlyRates: true,
    now: new Date('2026-12-27T14:00:00.000Z'),
    ...overrides,
  }
}

describe('attention rules (5.2)', () => {
  it('orders rules deterministically, caps visible items at 3, and reports overflowCount', () => {
    const fEv = makeForecastEvent()
    const cEv = makeCommitmentEvent([
      { id: 'c2', title: 'Beta', committedTo: 'BetaCo', committedDate: '2027-01-25T00:00:00.000Z', onTimeProbability: 0.5 },
      { id: 'c1', title: 'Alpha', committedTo: 'AlphaCo', committedDate: '2027-01-20T00:00:00.000Z', onTimeProbability: 0.4 },
    ])

    const res = buildAttentionList(
      baseInput({
        evidenceContext: { projectId: 'proj-1', forecastEvent: fEv, commitmentEvent: cEv },
        jiraSync: evaluateJiraSyncStaleness({
          hasConnection: true,
          isReplay: false,
          lastSyncStatus: 'FAILED',
          lastSyncError: '401 Unauthorized',
        }),
        pendingPlan: {
          id: 'dec-1',
          title: 'Move 18 low-priority tickets',
          createdAt: '2026-12-27T12:00:00.000Z',
        },
        pendingDecisionsCount: 1,
        unassignedCriticalCount: 2,
        staleness: evaluateForecastStaleness({
          checkedAt: '2026-12-25T10:00:00.000Z',
          storedInputsHash: 'hash-a',
          currentInputsHash: 'hash-b',
          now: new Date('2026-12-27T14:00:00.000Z'),
        }),
      }),
    )

    // date_at_risk is suppressed because a plan is waiting. The project changed after that plan was
    // made, so "check again" takes the plan's place near the top instead of a review it would refuse.
    expect(res.allItems.map((i) => i.rule)).toEqual([
      'sync_failed',
      'forecast_old',
      'promise_at_risk',
      'over_budget',
      'urgent_unassigned',
    ])
    expect(res.visible).toHaveLength(3)
    expect(res.overflowCount).toBe(2)
    const stale = res.allItems.find((i) => i.rule === 'forecast_old')!
    expect(stale.reason).toContain('Move 18 low-priority tickets')
    expect(stale.action).toMatchObject({ label: 'Check again', runsCheck: true })
    const urgent = res.allItems.find((i) => i.rule === 'urgent_unassigned')!
    expect(urgent.action.label).toBe('Assign them')
    expect(urgent.evidence[0]).toMatchObject({ id: 'work.urgentUnassigned', value: 2 })
    // Consolidates multiple at-risk promises into one item citing the soonest date
    const promiseItem = res.allItems.find((i) => i.rule === 'promise_at_risk')!
    expect(promiseItem.title).toBe('2 promises are at risk')
    expect(promiseItem.reason).toContain('AlphaCo')
  })

  it('keeps objections separate from the reason so they cannot be missed', () => {
    const res = buildAttentionList(
      baseInput({
        pendingPlan: {
          id: 'd1',
          title: 'Move tickets',
          createdAt: '2026-12-27T12:00:00.000Z',
          supportingCount: 3,
          objections: [{ role: 'Commitment', reason: '18 of 57 planned tickets slip.' }],
        },
      }),
    )
    const item = res.visible[0]
    expect(item.rule).toBe('plan_waiting')
    expect(item.objections).toEqual([{ role: 'Commitment', reason: '18 of 57 planned tickets slip.' }])
    expect(item.reason).not.toContain('objects')
  })

  it('says the date is at risk when no plan is recommended', () => {
    const res = buildAttentionList(baseInput({ pendingPlan: null }))
    expect(res.allItems.map((i) => i.rule)).toContain('date_at_risk')
    expect(res.allItems.map((i) => i.rule)).not.toContain('plan_waiting')
  })

  it('filters rules by viewerRole and sets canAct=false with waitingFor for non-managers', () => {
    const fEv = makeForecastEvent()
    const cEv = makeCommitmentEvent([
      { id: 'c1', title: 'Alpha', committedTo: 'AlphaCo', committedDate: '2027-01-20T00:00:00.000Z', onTimeProbability: 0.4 },
    ])

    const salesRes = buildAttentionList(
      baseInput({
        viewerRole: 'SALES',
        canManage: false,
        evidenceContext: { projectId: 'proj-1', forecastEvent: fEv, commitmentEvent: cEv },
        pendingPlan: { id: 'd1', title: 'Move tickets', createdAt: '2026-12-27T12:00:00.000Z' },
      }),
    )
    expect(salesRes.allItems.map((i) => i.rule)).toEqual(['promise_at_risk'])

    const viewerPmRes = buildAttentionList(
      baseInput({
        viewerRole: 'PROJECT_MANAGER',
        canManage: false,
        pendingPlan: { id: 'd1', title: 'Move tickets', createdAt: '2026-12-27T12:00:00.000Z' },
      }),
    )
    const planItem = viewerPmRes.allItems.find((i) => i.rule === 'plan_waiting')!
    expect(planItem.canAct).toBe(false)
    expect(planItem.waitingFor).toBe('Waiting for the project manager')

    const execRes = buildAttentionList(
      baseInput({
        viewerRole: 'EXECUTIVE',
        pendingDecisionsCount: 1,
      }),
    )
    expect(execRes.visible).toEqual([])
    expect(execRes.executiveNotice).toBe('1 decision is waiting for the project manager.')
  })

  it('shows my_work_changed only to developers whose tickets moved in the last 7 days', () => {
    const workChanged: StoredNetworkEvent<'WORK_CHANGED'> = {
      id: 'ev-w1',
      projectId: 'proj-1',
      chainId: 'c2',
      causedById: null,
      type: 'WORK_CHANGED',
      source: 'DEVELOPER',
      audience: ['DEVELOPER'],
      title: 'Work changed',
      payload: parseEventPayload('WORK_CHANGED', {
        decisionId: 'd1',
        action: 'MOVED_TO_NEXT_RELEASE',
        targetSprintName: 'Next release',
        summary: 'Moved 2 tickets to Next release',
        totalAffectedIssues: 2,
        byDeveloper: [
          {
            userId: 'dev-1',
            userName: 'Asha',
            issues: [
              { id: 'i1', number: 1, title: 'Fix', priority: 'LOW', previousSprintName: 'S1', newSprintName: 'Next release' },
            ],
          },
        ],
      }),
      inputsHash: 'h',
      decisionId: 'd1',
      actorId: 'u-pm',
      createdAt: '2026-12-25T12:00:00.000Z',
    }

    const forDev1 = buildAttentionList(
      baseInput({ viewerRole: 'DEVELOPER', viewerUserId: 'dev-1', recentWorkChanged: workChanged }),
    )
    expect(forDev1.allItems.map((i) => i.rule)).toEqual(['my_work_changed'])

    const forDev2 = buildAttentionList(
      baseInput({ viewerRole: 'DEVELOPER', viewerUserId: 'dev-2', recentWorkChanged: workChanged }),
    )
    expect(forDev2.allItems).toEqual([])
  })
})

describe('staleness rules (5.3)', () => {
  it('marks forecast stale when older than 24h or when inputsHash differs, and skips Jira warnings for replay', () => {
    const fresh = evaluateForecastStaleness({
      checkedAt: '2026-12-27T12:00:00.000Z',
      storedInputsHash: 'abc',
      currentInputsHash: 'abc',
      now: new Date('2026-12-27T14:00:00.000Z'),
    })
    expect(fresh.isStale).toBe(false)
    expect(fresh.ageLabel).toBe('Checked 2 hours ago')

    const changed = evaluateForecastStaleness({
      checkedAt: '2026-12-27T13:50:00.000Z',
      storedInputsHash: 'abc',
      currentInputsHash: 'xyz',
      now: new Date('2026-12-27T14:00:00.000Z'),
    })
    expect(changed.isStale).toBe(true)
    expect(changed.inputsChanged).toBe(true)
    expect(changed.reason).toBe('The project changed since this check.')

    const replaySync = evaluateJiraSyncStaleness({
      hasConnection: true,
      isReplay: true,
      lastSyncStatus: 'FAILED',
      lastSyncedAt: '2020-01-01T00:00:00.000Z',
    })
    expect(replaySync.status).toBe('replay')
    expect(replaySync.label).toBe('Replay of a past release')
  })
})

describe('also checked summary (5.4)', () => {
  it('never lists unknown items as checked and explains why they were not checked', () => {
    const fEv = makeForecastEvent({
      onTimeProbability: 0.9,
      budget: 145000,
      weeklyRunRate: 0,
      overBudgetProbability: 0,
      economicsSources: {
        teamSize: 'default',
        weeklyTeamCost: 'none',
        costToDate: 'none',
        budget: 'project',
        contractValue: 'none',
      },
    })
    const ctx = { projectId: 'proj-1', forecastEvent: fEv }
    const summary = buildCheckedSummary({
      projectId: 'proj-1',
      targetChance: buildTargetChance(ctx),
      budgetOverChance: buildCostOverChance(ctx),
      promises: [{ onTimeProbability: 0.9 }, { onTimeProbability: 0.88 }],
      hasForecast: true,
      hasBudget: true,
      hasHourlyRates: false,
      hasTargetDate: true,
    })

    expect(summary.checkedSafe).toContain('promised date')
    expect(summary.checkedSafe).toContain('2 promises')
    expect(summary.checkedSafe).not.toContain('budget')
    expect(summary.notChecked).toHaveLength(1)
    expect(summary.notChecked[0].label).toBe('budget')
    expect(summary.notChecked[0].reason).toContain('no hourly rates')
  })
})

describe('since last check (7.1)', () => {
  it('states factual changes without causal words and returns null for a single check', () => {
    const prev = makeForecastEvent(
      { onTimeProbability: 0.51, remainingItems: 51, p85Date: '2027-01-28T00:00:00.000Z' },
      { id: 'ev-1', createdAt: '2026-12-26T12:00:00.000Z' },
    )
    const latest = makeForecastEvent(
      { onTimeProbability: 0.42, remainingItems: 57, p85Date: '2027-01-31T00:00:00.000Z' },
      { id: 'ev-2', createdAt: '2026-12-27T12:00:00.000Z' },
    )

    expect(buildSinceLastCheck(latest, null)).toBeNull()

    const diff = buildSinceLastCheck(latest, prev)!
    const joined = diff.sentences.join(' ')
    expect(joined).toContain('Chance fell from 51% to 42%.')
    expect(joined).toContain('6 more tickets left.')
    expect(joined).toContain('85% date moved from Jan 28 to Jan 31.')
    expect(joined.toLowerCase()).not.toMatch(/\b(because|due to|caused by|as a result)\b/)
  })
})
