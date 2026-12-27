import { describe, expect, it } from 'vitest'
import type { ForecastDTO, OptionsComparisonDTO } from '@/lib/forecast/service'
import {
  classifyRiskBand,
  parseEventPayload,
  runCommitmentAgent,
  runCostAgent,
  runDeliveryAgent,
  runDeveloperStep,
  runOptionsAgent,
  runStatusAgent,
  selectLowestPriorityIssues,
  verifyNoInventedNumbers,
  verifyNoOverclaiming,
  type AgentRunContext,
  type CandidateIssue,
} from './index'

function makeForecast(overrides: Partial<ForecastDTO> = {}): ForecastDTO {
  return {
    projectId: 'proj-1',
    projectName: 'Web app relaunch',
    scope: { type: 'PROJECT', label: 'Whole project' },
    generatedAt: '2026-12-24T12:00:00.000Z',
    status: 'OK',
    confidence: 'HIGH',
    remainingItems: 61,
    dates: {
      p10: '2027-01-18T00:00:00.000Z',
      p50: '2027-01-31T00:00:00.000Z',
      p70: '2027-02-11T00:00:00.000Z',
      p85: '2027-02-22T00:00:00.000Z',
      p90: '2027-02-28T00:00:00.000Z',
      p95: '2027-03-08T00:00:00.000Z',
    },
    weeks: { p10: 3.6, p50: 5.4, p70: 7.0, p85: 8.6, p90: 9.4, p95: 10.6 },
    recommendedCommitDate: '2027-02-22T00:00:00.000Z',
    curve: [],
    target: {
      date: '2027-02-09T00:00:00.000Z',
      onTimeProbability: 0.68,
      itemsLikelyDoneByTarget: 48,
    },
    money: {
      costToDate: 220000,
      weeklyRunRate: 19500,
      totalCost: { p50: 325000, p85: 388000, p95: 425000 },
      budget: 362000,
      overBudgetProbability: 0.31,
      budgetVariance: { p50: 37000, p85: -26000 },
      weeksOfBudgetLeft: 7.3,
      revenue: null,
      margin: null,
    },
    history: {
      weeks: 12,
      weeklyThroughput: [8, 10, 11, 9, 10, 10, 9, 11, 10, 10, 11, 10],
      meanPerWeek: 9.9,
      variability: 0.12,
      backfilledShare: 0,
    },
    warnings: [],
    sources: {
      teamSize: 'resource-allocations',
      weeklyTeamCost: 'resource-allocations',
      costToDate: 'estimated',
      budget: 'project',
      contractValue: 'none',
    },
    assumptions: {
      runs: 10000,
      method: 'bootstrap-weekly-throughput',
      remainingItems: 61,
      horizonWeeks: 52,
      scopeGrowthModelled: false,
      seed: 123,
    },
    calibration: { applied: true, observations: 19, typicalStretch: 1.12, source: 'completed-sprints' },
    steadyPaceDates: {
      p50: '2027-01-28T00:00:00.000Z',
      p85: '2027-02-14T00:00:00.000Z',
      p95: '2027-02-24T00:00:00.000Z',
    },
    ...overrides,
  }
}

function makeComparison(forecast: ForecastDTO): OptionsComparisonDTO {
  return {
    baseline: {
      id: 'baseline',
      name: 'Current plan',
      summary: 'Current plan',
      dates: { p50: forecast.dates.p50, p85: forecast.dates.p85 },
      onTimeProbability: 0.68,
      money: forecast.money,
      vsBaseline: null,
      assumptions: [],
    },
    options: [
      {
        id: 'cut-to-target',
        name: 'Move 13 lowest-priority items to a later phase',
        summary: '12 days earlier · saves 25,700 · +16 pts on-time chance',
        dates: { p50: '2027-01-23T00:00:00.000Z', p85: '2027-02-10T00:00:00.000Z' },
        onTimeProbability: 0.84,
        money: { ...forecast.money, totalCost: { ...forecast.money.totalCost, p85: 362300 }, overBudgetProbability: 0.16 },
        vsBaseline: { p50DaysLater: -8, p85DaysLater: -12, p85CostDelta: 25700, p85MarginDelta: null, onTimeProbabilityDelta: 0.16 },
        assumptions: ['Remaining scope reduced by 13 items'],
      },
      {
        id: 'add-person',
        name: 'Add one developer',
        summary: '5 days earlier · costs 13,500 more · +6 pts on-time chance',
        dates: { p50: '2027-01-27T00:00:00.000Z', p85: '2027-02-17T00:00:00.000Z' },
        onTimeProbability: 0.74,
        money: { ...forecast.money, totalCost: { ...forecast.money.totalCost, p85: 401500 }, overBudgetProbability: 0.42 },
        vsBaseline: { p50DaysLater: -4, p85DaysLater: -5, p85CostDelta: -13500, p85MarginDelta: null, onTimeProbabilityDelta: 0.06 },
        assumptions: ['Includes 2-week ramp-up and coordination overhead'],
      },
      {
        id: 'overtime',
        name: 'Short push: +20% hours for 3 weeks',
        summary: '3 days earlier · costs 2,037 more · +4 pts on-time chance',
        dates: { p50: '2027-01-29T00:00:00.000Z', p85: '2027-02-19T00:00:00.000Z' },
        onTimeProbability: 0.72,
        money: { ...forecast.money, totalCost: { ...forecast.money.totalCost, p85: 390037 }, overBudgetProbability: 0.34 },
        vsBaseline: { p50DaysLater: -2, p85DaysLater: -3, p85CostDelta: -2037, p85MarginDelta: null, onTimeProbabilityDelta: 0.04 },
        assumptions: ['Diminishing returns after week 2'],
      },
      {
        id: 'risk-key-person-out',
        name: 'Risk check: one person out for 2 weeks',
        summary: '4 days later · +0 cost · -6 pts on-time chance',
        dates: { p50: '2027-02-03T00:00:00.000Z', p85: '2027-02-26T00:00:00.000Z' },
        onTimeProbability: 0.62,
        money: forecast.money,
        vsBaseline: { p50DaysLater: 3, p85DaysLater: 4, p85CostDelta: 0, p85MarginDelta: null, onTimeProbabilityDelta: -0.06 },
        assumptions: ['Team capacity reduced by 1 person for 2 weeks'],
      },
    ],
    ranking: ['cut-to-target', 'add-person', 'overtime', 'risk-key-person-out'],
    bestOptionId: 'cut-to-target',
  }
}

function makeIssues(count: number): CandidateIssue[] {
  const priorities: CandidateIssue['priority'][] = ['HIGH', 'MEDIUM', 'LOW', 'CRITICAL']
  return Array.from({ length: count }, (_, idx) => ({
    id: `iss-${idx + 1}`,
    number: idx + 1,
    title: `Task #${idx + 1}`,
    priority: priorities[idx % priorities.length],
    status: 'TODO',
    createdAt: new Date(Date.UTC(2026, 10, 1 + (idx % 28))).toISOString(),
    sprintId: 'sprint-active',
    sprintName: 'v7.7.0',
    assigneeId: `dev-${(idx % 3) + 1}`,
    assigneeName: `Dev ${(idx % 3) + 1}`,
  }))
}

describe('deterministic agent network (unit)', () => {
  it('Delivery agent emits FORECAST_UPDATED and RISK_RAISED when below 70% threshold', () => {
    const forecast = makeForecast()
    const ctx: AgentRunContext = {
      projectId: 'proj-1',
      projectName: 'Web app relaunch',
      forecast,
      comparison: makeComparison(forecast),
      previousForecast: null,
      openIssues: makeIssues(20),
      commitments: [],
      resourceRecommendations: [],
      weeklyCostPerPerson: 3900,
      teamSize: 5,
      pendingDecisionsCount: 0,
    }

    const drafts = runDeliveryAgent(ctx)
    expect(drafts.map((d) => d.type)).toEqual(['FORECAST_UPDATED', 'RISK_RAISED'])
    expect(drafts[0].title).toContain('Feb 9 is 68% likely')
    expect(drafts[0].title).toContain('Feb 22')

    const parsedForecast = parseEventPayload('FORECAST_UPDATED', drafts[0].payload)
    expect(parsedForecast.onTimeProbability).toBe(0.68)
    expect(parsedForecast.riskBand).toBe('at_risk')
  })

  it('Delivery agent raises RISK_RAISED when odds drop >= 5 pts even inside watch band', () => {
    const forecast = makeForecast({
      target: { date: '2027-02-09T00:00:00.000Z', onTimeProbability: 0.74, itemsLikelyDoneByTarget: 52 },
    })
    const ctx: AgentRunContext = {
      projectId: 'proj-1',
      projectName: 'Web app relaunch',
      forecast,
      comparison: null,
      previousForecast: {
        onTimeProbability: 0.81,
        riskBand: 'watch',
        inputsHash: 'old',
        createdAt: '2026-12-23T00:00:00.000Z',
      },
      openIssues: [],
      commitments: [],
      resourceRecommendations: [],
      weeklyCostPerPerson: 3900,
      teamSize: 5,
      pendingDecisionsCount: 0,
    }

    const drafts = runDeliveryAgent(ctx)
    expect(drafts.map((d) => d.type)).toEqual(['FORECAST_UPDATED', 'RISK_RAISED'])
    expect(classifyRiskBand(0.86)).toBe('safe')
    expect(classifyRiskBand(0.74)).toBe('watch')
    expect(classifyRiskBand(0.68)).toBe('at_risk')
  })

  it('Options, Cost, Commitment, and Status agents produce traceable, schema-valid events', () => {
    const forecast = makeForecast()
    const issues = makeIssues(25)
    const ctx: AgentRunContext = {
      projectId: 'proj-1',
      projectName: 'Web app relaunch',
      forecast,
      comparison: makeComparison(forecast),
      previousForecast: null,
      openIssues: issues,
      commitments: [
        {
          id: 'comm-1',
          targetTitle: 'Beta launch',
          committedTo: 'Acme Corp',
          committedDate: '2027-02-09T00:00:00.000Z',
          onTimeProbability: 0.68,
          riskLevel: 'MEDIUM',
          status: 'AT_RISK',
        },
      ],
      resourceRecommendations: [],
      weeklyCostPerPerson: 3900,
      teamSize: 5,
      pendingDecisionsCount: 0,
    }

    const optionDrafts = runOptionsAgent(ctx, 'delivery:risk')
    expect(optionDrafts).toHaveLength(4)
    expect(optionDrafts[0].payload.recommended).toBe(true)
    expect(optionDrafts[0].payload.kind).toBe('REDUCE_SCOPE')
    expect(optionDrafts[0].payload.targetIssueIds).toHaveLength(13)
    expect(optionDrafts[3].payload.isRiskCheck).toBe(true)

    const costDrafts = runCostAgent(ctx, 'options:cut-to-target', optionDrafts)
    expect(costDrafts).toHaveLength(1)
    expect(costDrafts[0].payload.overBudgetProbability).toBe(0.31)
    expect(costDrafts[0].payload.options).toHaveLength(4)
    expect(costDrafts[0].payload.alerts.length).toBeGreaterThan(0)

    const commitmentDrafts = runCommitmentAgent(ctx, 'delivery:forecast')
    expect(commitmentDrafts).toHaveLength(1)
    expect(commitmentDrafts[0].payload.targetAtRisk).toBe(true)
    expect(commitmentDrafts[0].payload.atRiskCount).toBe(1)
    expect(commitmentDrafts[0].title).toContain('Feb 22')

    const statusDraft = runStatusAgent(
      ctx,
      'cost:assessed',
      optionDrafts,
      costDrafts[0],
      commitmentDrafts[0]
    )
    const parsedStatus = parseEventPayload('STATUS_PUBLISHED', statusDraft.payload)
    expect(parsedStatus.headline).toContain('68%')
    expect(parsedStatus.headline).toContain('Feb 22')
    expect(parsedStatus.facts).toHaveLength(3)
    expect(parsedStatus.phrasedByLlm).toBe(false)
  })

  it('selectLowestPriorityIssues orders by LOW -> MEDIUM -> HIGH -> CRITICAL, then newest first', () => {
    const issues: CandidateIssue[] = [
      { id: 'h1', number: 1, title: 'High', priority: 'HIGH', status: 'TODO', createdAt: '2026-12-20T00:00:00Z', sprintId: null, sprintName: null, assigneeId: null, assigneeName: null },
      { id: 'l-old', number: 2, title: 'Low old', priority: 'LOW', status: 'TODO', createdAt: '2026-12-01T00:00:00Z', sprintId: null, sprintName: null, assigneeId: null, assigneeName: null },
      { id: 'l-new', number: 3, title: 'Low new', priority: 'LOW', status: 'TODO', createdAt: '2026-12-22T00:00:00Z', sprintId: null, sprintName: null, assigneeId: null, assigneeName: null },
      { id: 'm1', number: 4, title: 'Med', priority: 'MEDIUM', status: 'TODO', createdAt: '2026-12-23T00:00:00Z', sprintId: null, sprintName: null, assigneeId: null, assigneeName: null },
    ]
    const picked = selectLowestPriorityIssues(issues, 3)
    expect(picked.map((i) => i.id)).toEqual(['l-new', 'l-old', 'm1'])
  })

  it('Developer step groups affected issues per developer', () => {
    const draft = runDeveloperStep({
      decisionId: 'dec-1',
      action: 'MOVED_TO_NEXT_RELEASE',
      targetSprintName: 'Next release',
      summary: 'Moved 3 items to Next release',
      affectedIssues: [
        { id: '1', number: 101, title: 'A', priority: 'LOW', assigneeId: 'u1', assigneeName: 'Asha', previousSprintName: 'v7.7.0', newSprintName: 'Next release' },
        { id: '2', number: 102, title: 'B', priority: 'LOW', assigneeId: 'u2', assigneeName: 'Marco', previousSprintName: 'v7.7.0', newSprintName: 'Next release' },
        { id: '3', number: 103, title: 'C', priority: 'MEDIUM', assigneeId: 'u1', assigneeName: 'Asha', previousSprintName: 'v7.7.0', newSprintName: 'Next release' },
      ],
    })
    const parsed = parseEventPayload('WORK_CHANGED', draft.payload)
    expect(parsed.totalAffectedIssues).toBe(3)
    expect(parsed.byDeveloper[0].userName).toBe('Asha')
    expect(parsed.byDeveloper[0].issues).toHaveLength(2)
    expect(parsed.byDeveloper[1].userName).toBe('Marco')
  })

  it('number-preservation guardrail rejects invented numbers and accepts exact rephrasings', () => {
    const sources = [
      'Web app relaunch: Feb 9 is 68% likely (safe date Feb 22) — 3 options ready.',
      '61 open items at 9.9/wk — likely Jan 31, safe Feb 22.',
      'Budget $362,000: 31% chance of going over.',
    ]

    expect(
      verifyNoInventedNumbers(
        'Feb 9 launch sits at 68% odds (safe date Feb 22) with 31% budget overrun risk across 61 open items.',
        sources
      )
    ).toEqual({ ok: true, inventedTokens: [] })

    const hallucinated = verifyNoInventedNumbers(
      'Feb 9 launch is at 72% odds with 15 items at risk.',
      sources
    )
    expect(hallucinated.ok).toBe(false)
    expect(hallucinated.inventedTokens).toEqual(['72%', '15'])
  })

  it('overclaim guardrail rejects certainty words like "ensures" or "guarantees" below 99%', () => {
    expect(
      verifyNoOverclaiming('Moving 13 low-priority items ensures an 84% on-time relaunch.', 0.84)
    ).toEqual({ ok: false, matched: 'ensures' })
    expect(
      verifyNoOverclaiming('This guarantees Feb 9 delivery at 84%.', 0.84)
    ).toEqual({ ok: false, matched: 'guarantees' })
    expect(
      verifyNoOverclaiming('Web app relaunch: Feb 9 is 84% likely (safe date Feb 10) — on track with 48 items left.', 0.84)
    ).toEqual({ ok: true, matched: null })
  })

  it('Commitment agent reports on track at 85%, watch at 84% and 74%, and at risk at 68%', () => {
    const baseCtx = (prob: number): AgentRunContext => ({
      projectId: 'proj-1',
      projectName: 'Web app relaunch',
      forecast: makeForecast({
        remainingItems: prob >= 0.85 ? 48 : 61,
        recommendedCommitDate: prob >= 0.85 ? '2027-02-10T00:00:00.000Z' : '2027-02-22T00:00:00.000Z',
        target: { date: '2027-02-09T00:00:00.000Z', onTimeProbability: prob, itemsLikelyDoneByTarget: 48 },
      }),
      comparison: null,
      previousForecast: null,
      openIssues: [],
      commitments: [],
      resourceRecommendations: [],
      weeklyCostPerPerson: 3900,
      teamSize: 5,
      pendingDecisionsCount: 0,
    })

    const at85 = runCommitmentAgent(baseCtx(0.85), 'delivery:forecast')[0]
    expect(at85.payload.targetAtRisk).toBe(false)
    expect(at85.title).toBe('Safe date Feb 10; the Feb 9 promise is on track (85%)')

    const at84 = runCommitmentAgent(baseCtx(0.84), 'delivery:forecast')[0]
    expect(at84.payload.targetAtRisk).toBe(false)
    expect(at84.title).toContain('is on watch (84%)')

    const at74 = runCommitmentAgent(baseCtx(0.74), 'delivery:forecast')[0]
    expect(at74.payload.targetAtRisk).toBe(false)
    expect(at74.title).toContain('is on watch (74%)')

    const at68 = runCommitmentAgent(baseCtx(0.68), 'delivery:forecast')[0]
    expect(at68.payload.targetAtRisk).toBe(true)
    expect(at68.title).toContain('is at risk (68%)')
  })
})
