import { describe, expect, it } from 'vitest'
import {
  buildCostBudget,
  buildCostOverChance,
  buildCostP50,
  buildCostP85,
  buildCostToDate,
  buildCostWeekly,
  buildDateEven,
  buildDateSafe,
  buildPlanChanceAfter,
  buildPlanCostChange,
  buildPromiseChance,
  buildQualityOpenBugs,
  buildTargetChance,
  buildTeamFinished,
  buildTeamLoad,
  buildWorkLeft,
  buildWorkPace,
  formatPlanCostDelta,
  p85DateLabel,
  p85DateWording,
  PUBLIC_BACKTEST,
  tuningChipLabel,
  tuningLimitNote,
  type EvidenceContext,
} from './index'
import {
  classifyRiskBand,
  riskBandLabel,
  UNKNOWN_RISK_LABEL,
} from '@/lib/network/constants'
import { parseEventPayload, type StoredNetworkEvent } from '@/lib/network/events'
import { runCommitmentAgent, runDeliveryAgent, runStatusAgent } from '@/lib/network'
import type { ForecastDTO } from '@/lib/forecast/service'
import type { AgentRunContext } from '@/lib/network/agents/types'

function makeStoredForecast(
  payloadOverrides: Record<string, unknown> = {},
): StoredNetworkEvent<'FORECAST_UPDATED'> {
  const payload = parseEventPayload('FORECAST_UPDATED', {
    scopeLabel: 'Whole project',
    remainingItems: 57,
    weeklyMean: 12.4,
    historyWeeks: 12,
    status: 'OK',
    targetDate: '2027-01-22T00:00:00.000Z',
    onTimeProbability: 0.42,
    p50Date: '2027-01-23T00:00:00.000Z',
    p85Date: '2027-01-31T00:00:00.000Z',
    p95Date: '2027-02-07T00:00:00.000Z',
    riskBand: 'at_risk',
    budget: 145000,
    overBudgetProbability: 0.54,
    totalCostP50: 128000,
    totalCostP85: 152000,
    weeklyRunRate: 14600,
    contractValue: 200000,
    marginP85: 48000,
    contractType: 'FIXED_PRICE',
    calibrationObservations: 12,
    runs: 10000,
    calibrationApplied: true,
    typicalStretch: 1.15,
    backfilledShare: 0,
    warnings: [],
    economicsSources: {
      teamSize: 'resource-allocations',
      weeklyTeamCost: 'resource-allocations',
      costToDate: 'estimated: 6.5 weeks + expenses',
      budget: 'project',
      contractValue: 'project',
    },
    confidence: 'HIGH',
    scopeGrowthModelled: false,
    inputsSummary: {
      remainingItems: 57,
      weeklyThroughput: [14, 11, 16, 9, 12, 13, 10, 14, 12, 11, 15, 12],
      teamSize: 4,
      weeklyRunRate: 14600,
      budget: 145000,
      targetDate: '2027-01-22T00:00:00.000Z',
    },
    ...payloadOverrides,
  })
  return {
    id: 'ev-f1',
    projectId: 'proj-1',
    chainId: 'chain-12345678',
    causedById: null,
    type: 'FORECAST_UPDATED',
    source: 'DELIVERY',
    audience: ['PROJECT_MANAGER', 'EXECUTIVE', 'FINANCE', 'SALES', 'DEVELOPER'],
    title: 'Forecast updated',
    payload,
    inputsHash: 'hash-1',
    decisionId: null,
    actorId: null,
    createdAt: '2026-12-27T14:05:00.000Z',
  }
}

function makeStoredCost(
  payloadOverrides: Record<string, unknown> = {},
): StoredNetworkEvent<'COST_ASSESSED'> {
  const payload = parseEventPayload('COST_ASSESSED', {
    budget: 145000,
    costToDate: 96000,
    totalCostP50: 128000,
    totalCostP85: 152000,
    overBudgetProbability: 0.54,
    weeklyRunRate: 14600,
    contractValue: 200000,
    contractType: 'FIXED_PRICE',
    marginP85: 48000,
    options: [],
    alerts: [],
    ...payloadOverrides,
  })
  return {
    id: 'ev-c1',
    projectId: 'proj-1',
    chainId: 'chain-12345678',
    causedById: 'ev-f1',
    type: 'COST_ASSESSED',
    source: 'COST',
    audience: ['FINANCE', 'PROJECT_MANAGER', 'EXECUTIVE'],
    title: 'Cost assessed',
    payload,
    inputsHash: 'hash-1',
    decisionId: null,
    actorId: null,
    createdAt: '2026-12-27T14:05:00.000Z',
  }
}

function makeStoredCommitment(): StoredNetworkEvent<'COMMITMENT_ASSESSED'> {
  const payload = parseEventPayload('COMMITMENT_ASSESSED', {
    safeDate: '2027-01-31T00:00:00.000Z',
    likelyDate: '2027-01-23T00:00:00.000Z',
    targetDate: '2027-01-22T00:00:00.000Z',
    targetOnTimeProbability: 0.42,
    targetAtRisk: true,
    commitments: [
      {
        id: 'comm-1',
        title: 'Release 3.6',
        committedTo: 'Acme',
        committedDate: '2027-01-22T00:00:00.000Z',
        onTimeProbability: 0.42,
        riskLevel: 'HIGH',
        status: 'AT_RISK',
        atRisk: true,
      },
    ],
    atRiskCount: 1,
  })
  return {
    id: 'ev-m1',
    projectId: 'proj-1',
    chainId: 'chain-12345678',
    causedById: 'ev-f1',
    type: 'COMMITMENT_ASSESSED',
    source: 'COMMITMENT',
    audience: ['SALES', 'PROJECT_MANAGER', 'EXECUTIVE'],
    title: 'Commitment assessed',
    payload,
    inputsHash: 'hash-1',
    decisionId: null,
    actorId: null,
    createdAt: '2026-12-27T14:05:00.000Z',
  }
}

const sampleOption = parseEventPayload('OPTION_PROPOSED', {
  optionId: 'cut-18',
  name: 'Move 18 low-priority tickets to Next release',
  summary: 'Saves $22.2k',
  kind: 'REDUCE_SCOPE',
  recommended: true,
  isRiskCheck: false,
  onTimeBefore: 0.42,
  onTimeAfter: 0.89,
  onTimeDelta: 0.47,
  safeDateBefore: '2027-01-31T00:00:00.000Z',
  safeDateAfter: '2027-01-20T00:00:00.000Z',
  p85DaysDelta: -11,
  costDelta: 22200,
  marginDelta: 22200,
  totalCostP85: 129800,
  overBudgetProbability: 0.09,
  parameters: { cutItems: 18 },
  assumptions: ['Scope reduced by 18 tickets'],
})

describe('single status scale (5.1)', () => {
  it('classifies displayed whole percentages consistently and returns null for unknown', () => {
    expect(classifyRiskBand(0.844)).toBe('watch')
    expect(riskBandLabel(classifyRiskBand(0.844))).toBe('Watch')

    expect(classifyRiskBand(0.845)).toBe('safe')
    expect(riskBandLabel(classifyRiskBand(0.845))).toBe('On track')

    expect(classifyRiskBand(0.82)).toBe('watch')
    expect(classifyRiskBand(0.695)).toBe('watch')
    expect(classifyRiskBand(0.694)).toBe('at_risk')
    expect(riskBandLabel(classifyRiskBand(0.694))).toBe('At risk')

    expect(classifyRiskBand(null)).toBeNull()
    expect(riskBandLabel(null)).toBe(UNKNOWN_RISK_LABEL)
  })
})

describe('backward compatibility for older events (4.4)', () => {
  it('parses FORECAST_UPDATED without optional 4.4 fields and treats it as not tuned', () => {
    const legacy = parseEventPayload('FORECAST_UPDATED', {
      scopeLabel: 'Whole project',
      remainingItems: 30,
      weeklyMean: 8,
      historyWeeks: 12,
      status: 'OK',
      targetDate: '2027-02-01T00:00:00.000Z',
      onTimeProbability: 0.72,
      p50Date: '2027-01-28T00:00:00.000Z',
      p85Date: '2027-02-10T00:00:00.000Z',
      p95Date: '2027-02-18T00:00:00.000Z',
      riskBand: 'watch',
      budget: null,
      overBudgetProbability: null,
      totalCostP50: 0,
      totalCostP85: 0,
      weeklyRunRate: 0,
      contractValue: null,
      marginP85: null,
      contractType: 'INTERNAL',
      calibrationObservations: null,
      inputsSummary: {
        remainingItems: 30,
        weeklyThroughput: [8, 8, 8],
        teamSize: 3,
        weeklyRunRate: 0,
        budget: null,
        targetDate: '2027-02-01T00:00:00.000Z',
      },
    })
    const ev: StoredNetworkEvent<'FORECAST_UPDATED'> = {
      id: 'legacy-1',
      projectId: 'p1',
      chainId: 'c1',
      causedById: null,
      type: 'FORECAST_UPDATED',
      source: 'DELIVERY',
      audience: ['PROJECT_MANAGER'],
      title: 'Legacy',
      payload: legacy,
      inputsHash: 'h1',
      decisionId: null,
      actorId: null,
      createdAt: '2026-12-01T00:00:00.000Z',
    }
    const safeDate = buildDateSafe({ projectId: 'p1', forecastEvent: ev })
    expect(safeDate.known).toBe(true)
    expect(safeDate.label).toBe('85% date')
    if (safeDate.known) {
      expect(safeDate.limits.some((l) => /before we recorded/i.test(l))).toBe(true)
    }
  })
})

describe('untuned wording rules (4.5)', () => {
  it('never uses "safe date" or "85% likely" when untuned and reads backtest stats from json', () => {
    expect(p85DateLabel(false)).toBe('85% date')
    expect(p85DateLabel(true)).toBe('Safe date')
    expect(tuningChipLabel(false)).toBe('Not tuned to this team yet')
    expect(tuningChipLabel(true)).toBe('Tuned to this team')

    const untunedWording = p85DateWording('2027-01-31T00:00:00.000Z', false)
    expect(untunedWording).toBe('85% of simulations finish by Jan 31')
    expect(untunedWording.toLowerCase()).not.toContain('safe date')
    expect(untunedWording.toLowerCase()).not.toContain('85% likely')

    const limit = tuningLimitNote(false)
    expect(limit).toContain(`${PUBLIC_BACKTEST.untunedP85HitPct}%`)
    expect(limit).toContain(String(PUBLIC_BACKTEST.checkpoints))

    const untunedForecast: ForecastDTO = {
      projectId: 'p1',
      projectName: 'Demo',
      scope: { type: 'PROJECT', label: 'Whole project' },
      generatedAt: '2026-12-27T00:00:00.000Z',
      status: 'OK',
      confidence: 'MEDIUM',
      remainingItems: 20,
      dates: {
        p10: '2027-01-10T00:00:00.000Z',
        p50: '2027-01-20T00:00:00.000Z',
        p70: '2027-01-25T00:00:00.000Z',
        p85: '2027-01-31T00:00:00.000Z',
        p90: '2027-02-02T00:00:00.000Z',
        p95: '2027-02-06T00:00:00.000Z',
      },
      weeks: { p10: 2, p50: 3.4, p70: 4.1, p85: 5, p90: 5.3, p95: 5.9 },
      recommendedCommitDate: '2027-01-31T00:00:00.000Z',
      curve: [],
      target: { date: '2027-01-22T00:00:00.000Z', onTimeProbability: 0.55, itemsLikelyDoneByTarget: 14 },
      money: {
        costToDate: 0,
        weeklyRunRate: 0,
        totalCost: { p50: 0, p85: 0, p95: 0 },
        budget: null,
        overBudgetProbability: null,
        budgetVariance: null,
        weeksOfBudgetLeft: null,
        revenue: null,
        margin: null,
      },
      history: { weeks: 4, weeklyThroughput: [4, 5, 3, 4], meanPerWeek: 4, variability: 0.2, backfilledShare: 0 },
      warnings: [],
      sources: { teamSize: 'default', weeklyTeamCost: 'none', costToDate: 'none', budget: 'none', contractValue: 'none' },
      assumptions: { runs: 10000, method: 'bootstrap-weekly-throughput', remainingItems: 20, horizonWeeks: 52, scopeGrowthModelled: false, seed: 1 },
      calibration: null,
      steadyPaceDates: { p50: '2027-01-20T00:00:00.000Z', p85: '2027-01-31T00:00:00.000Z', p95: '2027-02-06T00:00:00.000Z' },
    }
    const ctx: AgentRunContext = {
      projectId: 'p1',
      projectName: 'Demo',
      forecast: untunedForecast,
      comparison: null,
      previousForecast: null,
      openIssues: [],
      commitments: [],
      resourceRecommendations: [],
      weeklyCostPerPerson: 0,
      teamSize: 3,
      pendingDecisionsCount: 0,
    }
    const delivery = runDeliveryAgent(ctx)[0]
    const commitment = runCommitmentAgent(ctx, 'delivery:forecast')[0]
    const status = runStatusAgent(ctx, 'delivery:forecast', [], null, commitment)

    for (const text of [delivery.title, commitment.title, status.payload.headline, ...status.payload.facts]) {
      expect(text.toLowerCase()).not.toContain('safe date')
      expect(text.toLowerCase()).not.toContain('safe to promise')
      expect(text.toLowerCase()).not.toContain('85% likely')
    }
  })
})

describe('costDelta sign convention (4.3)', () => {
  it('formats positive costDelta as savings and negative as extra cost', () => {
    expect(formatPlanCostDelta(22200)).toBe('Saves $22.2k')
    expect(formatPlanCostDelta(-13500)).toBe('Costs $13.5k more')
    expect(formatPlanCostDelta(0)).toBe('No cost change')
  })
})

describe('all 17 registry metrics: known and unknown cases (4.3)', () => {
  const fullCtx: EvidenceContext = {
    projectId: 'proj-1',
    forecastEvent: makeStoredForecast(),
    costEvent: makeStoredCost(),
    commitmentEvent: makeStoredCommitment(),
  }
  const emptyCtx: EvidenceContext = { projectId: 'proj-1' }
  const noRatesCtx: EvidenceContext = {
    projectId: 'proj-1',
    forecastEvent: makeStoredForecast({
      weeklyRunRate: 0,
      totalCostP50: 0,
      totalCostP85: 0,
      overBudgetProbability: 0,
      economicsSources: {
        teamSize: 'default',
        weeklyTeamCost: 'none',
        costToDate: 'none',
        budget: 'project',
        contractValue: 'none',
      },
    }),
    costEvent: makeStoredCost({
      weeklyRunRate: 0,
      costToDate: 0,
      totalCostP50: 0,
      totalCostP85: 0,
      overBudgetProbability: 0,
    }),
  }

  it('builds known and unknown evidence for every schedule and work metric', () => {
    expect(buildTargetChance(fullCtx).known).toBe(true)
    expect(buildTargetChance(emptyCtx).known).toBe(false)
    expect(buildTargetChance({ projectId: 'p1', forecastEvent: makeStoredForecast({ targetDate: null, onTimeProbability: null }) }).known).toBe(false)

    expect(buildDateSafe(fullCtx).known).toBe(true)
    expect(buildDateSafe({ projectId: 'p1', forecastEvent: makeStoredForecast({ status: 'INSUFFICIENT_DATA' }) }).known).toBe(false)

    expect(buildDateEven(fullCtx).known).toBe(true)
    expect(buildDateEven(emptyCtx).known).toBe(false)

    const leftZero = buildWorkLeft(emptyCtx, { count: 0, asOf: '2026-12-27T00:00:00.000Z' })
    expect(leftZero.known).toBe(true)
    expect(leftZero.value).toBe(0)

    expect(buildWorkPace(fullCtx).known).toBe(true)
    expect(buildWorkPace({ projectId: 'p1', forecastEvent: makeStoredForecast({ weeklyMean: 0, inputsSummary: { remainingItems: 10, weeklyThroughput: [0, 0], teamSize: 2, weeklyRunRate: 0, budget: null, targetDate: null } }) }).known).toBe(false)
  })

  it('treats missing hourly rates or budget as unknown, never as $0 or 0%', () => {
    expect(buildCostOverChance(fullCtx).known).toBe(true)
    expect(buildCostOverChance(noRatesCtx).known).toBe(false)
    expect(buildCostOverChance({ projectId: 'p1', forecastEvent: makeStoredForecast({ budget: null }) }).known).toBe(false)

    const p85 = buildCostP85(fullCtx)
    expect(p85.known).toBe(true)
    expect(p85.label).toBe('Cost we\u2019d plan for')
    expect(p85.meaning).toContain('15%')
    expect(buildCostP85(noRatesCtx).known).toBe(false)

    expect(buildCostP50(fullCtx).known).toBe(true)
    expect(buildCostP50(noRatesCtx).known).toBe(false)

    expect(buildCostWeekly(fullCtx).known).toBe(true)
    expect(buildCostWeekly(noRatesCtx).known).toBe(false)

    const toDate = buildCostToDate(fullCtx)
    expect(toDate.known).toBe(true)
    if (toDate.known) expect(toDate.kind).toBe('estimate')
    expect(buildCostToDate(noRatesCtx).known).toBe(false)

    expect(buildCostBudget(fullCtx).known).toBe(true)
    expect(buildCostBudget({ projectId: 'p1', forecastEvent: makeStoredForecast({ budget: null }) }).known).toBe(false)
  })

  it('builds known and unknown evidence for promise, plan, quality, and team metrics', () => {
    const comm = fullCtx.commitmentEvent!.payload.commitments[0]
    expect(buildPromiseChance(fullCtx, comm).known).toBe(true)
    expect(buildPromiseChance(emptyCtx, comm).known).toBe(false)

    expect(buildPlanChanceAfter(fullCtx, sampleOption, '2026-12-27T00:00:00.000Z').known).toBe(true)
    expect(buildPlanChanceAfter(fullCtx, { ...sampleOption, onTimeAfter: null }, '2026-12-27T00:00:00.000Z').known).toBe(false)

    const costChange = buildPlanCostChange(fullCtx, sampleOption, '2026-12-27T00:00:00.000Z')
    expect(costChange.known).toBe(true)
    if (costChange.known) expect(costChange.display).toBe('Saves $22.2k')
    expect(buildPlanCostChange(noRatesCtx, sampleOption, '2026-12-27T00:00:00.000Z').known).toBe(false)

    const bugs = buildQualityOpenBugs('proj-1', 0, '2026-12-27T00:00:00.000Z')
    expect(bugs.known).toBe(true)
    expect(bugs.value).toBe(0)

    expect(buildTeamFinished('proj-1', 9, '2026-12-27T00:00:00.000Z').known).toBe(true)
    expect(buildTeamFinished('proj-1', null, '2026-12-27T00:00:00.000Z').known).toBe(false)

    expect(buildTeamLoad('proj-1', 44, 40, '2026-12-27T00:00:00.000Z').known).toBe(true)
    expect(buildTeamLoad('proj-1', null, null, '2026-12-27T00:00:00.000Z').known).toBe(false)
  })
})
