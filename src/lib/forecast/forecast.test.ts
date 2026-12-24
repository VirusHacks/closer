import { describe, expect, it } from 'vitest'
import {
  applyInterventions,
  backtestMilestone,
  compareScenarios,
  createRng,
  forecastCompletion,
  forecastItemsByDate,
  forecastMoney,
  pick,
  probabilityDoneBy,
  rankWithThompsonSampling,
  sampleBeta,
  startOfIsoWeek,
  summarizeCalibration,
  weeklyThroughput,
  trimLeadingZeros,
  DAY_MS,
  WEEK_MS,
} from './index'

const START = new Date('2026-03-02T00:00:00Z') // a Monday
const HISTORY = [14, 22, 18, 25, 16, 21, 19, 23, 17, 24, 20, 21]

describe('random', () => {
  it('is reproducible for a given seed', () => {
    const a = createRng(123)
    const b = createRng(123)
    for (let i = 0; i < 100; i++) expect(a()).toBe(b())
  })

  it('samples Beta with the right mean', () => {
    const rng = createRng(1)
    let sum = 0
    const n = 20000
    for (let i = 0; i < n; i++) sum += sampleBeta(3, 7, rng)
    expect(sum / n).toBeCloseTo(0.3, 2)
  })
})

describe('weekly throughput', () => {
  it('buckets completions into full ISO weeks and ignores the partial current week', () => {
    const asOf = new Date('2026-03-18T12:00:00Z') // Wednesday
    const completions = [
      new Date('2026-03-02T10:00:00Z'), // week of Mar 2
      new Date('2026-03-04T10:00:00Z'), // week of Mar 2
      new Date('2026-03-10T10:00:00Z'), // week of Mar 9
      new Date('2026-03-17T10:00:00Z'), // current partial week: excluded
    ]
    const buckets = weeklyThroughput(completions, { asOf, weeks: 3 })
    expect(buckets.map((b) => b.completed)).toEqual([0, 2, 1])
    expect(buckets[2].weekStart.toISOString()).toBe('2026-03-09T00:00:00.000Z')
  })

  it('finds the Monday of a week', () => {
    expect(startOfIsoWeek(new Date('2026-03-08T23:00:00Z')).toISOString()).toBe('2026-03-02T00:00:00.000Z')
  })

  it('trims weeks before the team started', () => {
    expect(trimLeadingZeros([0, 0, 3, 0, 2])).toEqual([3, 0, 2])
    expect(trimLeadingZeros([0, 0])).toEqual([])
  })
})

describe('forecastCompletion', () => {
  it('is exact for a perfectly steady team', () => {
    const f = forecastCompletion({ weeklyThroughput: [5, 5, 5, 5, 5, 5, 5, 5], remainingItems: 50, startDate: START })
    expect(f.weeks.p10).toBeCloseTo(10)
    expect(f.weeks.p95).toBeCloseTo(10)
    expect(f.dates.p85.getTime()).toBe(START.getTime() + 70 * DAY_MS)
    expect(f.status).toBe('OK')
  })

  it('gives the same answer for the same seed and ordered percentiles', () => {
    const a = forecastCompletion({ weeklyThroughput: HISTORY, remainingItems: 200, startDate: START, seed: 9 })
    const b = forecastCompletion({ weeklyThroughput: HISTORY, remainingItems: 200, startDate: START, seed: 9 })
    expect(a.weeks).toEqual(b.weeks)
    const w = a.weeks
    expect(w.p10).toBeLessThanOrEqual(w.p50)
    expect(w.p50).toBeLessThanOrEqual(w.p85)
    expect(w.p85).toBeLessThanOrEqual(w.p95)
  })

  it('centres on remaining / mean throughput (no hidden pessimism)', () => {
    const f = forecastCompletion({ weeklyThroughput: HISTORY, remainingItems: 200, startDate: START })
    // mean = 20/week -> ~10 weeks. The old engine said ~14.
    expect(f.weeks.p50).toBeGreaterThan(9.5)
    expect(f.weeks.p50).toBeLessThan(10.5)
  })

  it('is calibrated when the true weekly distribution is known', () => {
    const rng = createRng(2024)
    let coveredP85 = 0
    let coveredP50 = 0
    const trials = 400
    for (let t = 0; t < trials; t++) {
      const remaining = 20 + Math.floor(rng() * 150)
      const f = forecastCompletion({
        weeklyThroughput: HISTORY,
        remainingItems: remaining,
        startDate: START,
        runs: 3000,
        seed: t,
        parameterUncertainty: false, // history IS the true distribution here
      })
      // Ground truth: one real future drawn from the same process.
      let left = remaining
      let week = 0
      for (;;) {
        const done = pick(HISTORY, rng)
        if (done >= left) {
          week += left / done
          break
        }
        left -= done
        week++
      }
      if (week <= f.weeks.p85) coveredP85++
      if (week <= f.weeks.p50) coveredP50++
    }
    expect(coveredP85 / trials).toBeGreaterThan(0.8)
    expect(coveredP85 / trials).toBeLessThan(0.9)
    expect(coveredP50 / trials).toBeGreaterThan(0.43)
    expect(coveredP50 / trials).toBeLessThan(0.57)
  })

  it('stays close to calibrated when the pace must be estimated from 12 weeks', () => {
    // Regression guard: without parameter uncertainty P85 coverage fell to ~78%.
    const rng = createRng(11)
    const trials = 600
    let c50 = 0
    let c85 = 0
    for (let t = 0; t < trials; t++) {
      const observed = Array.from({ length: 12 }, () => pick(HISTORY, rng))
      const remaining = 40 + Math.floor(rng() * 200)
      const f = forecastCompletion({ weeklyThroughput: observed, remainingItems: remaining, startDate: START, runs: 2000, seed: t })
      let left = remaining
      let week = 0
      for (;;) {
        const done = pick(HISTORY, rng)
        if (done >= left) {
          week += left / done
          break
        }
        left -= done
        week++
      }
      if (week <= f.weeks.p50) c50++
      if (week <= f.weeks.p85) c85++
    }
    expect(c50 / trials).toBeGreaterThan(0.44)
    expect(c50 / trials).toBeLessThan(0.56)
    expect(c85 / trials).toBeGreaterThan(0.78)
    expect(c85 / trials).toBeLessThan(0.92)
  })

  it('reports missing data honestly instead of inventing a velocity', () => {
    const f = forecastCompletion({ weeklyThroughput: [0, 0, 0], remainingItems: 10, startDate: START })
    expect(f.status).toBe('INSUFFICIENT_DATA')
    expect(f.warnings.length).toBeGreaterThan(0)
  })

  it('flags short histories', () => {
    const f = forecastCompletion({ weeklyThroughput: [4, 6], remainingItems: 10, startDate: START })
    expect(f.status).toBe('LOW_DATA')
    expect(f.confidence).toBe('LOW')
  })

  it('is done immediately when nothing remains', () => {
    const f = forecastCompletion({ weeklyThroughput: HISTORY, remainingItems: 0, startDate: START })
    expect(f.weeks.p95).toBe(0)
  })

  it('halves the time when capacity doubles', () => {
    const f = forecastCompletion({ weeklyThroughput: [5, 5, 5, 5], remainingItems: 50, startDate: START, multiplier: () => 2 })
    expect(f.weeks.p50).toBeCloseTo(5)
  })

  it('warns when scope grows as fast as work gets done', () => {
    const f = forecastCompletion({
      weeklyThroughput: [5, 5, 5, 5],
      weeklyArrivals: [5, 5, 5, 5],
      remainingItems: 10,
      startDate: START,
      horizonWeeks: 52,
      runs: 500,
    })
    expect(f.beyondHorizonShare).toBe(1)
    expect(f.warnings.join(' ')).toMatch(/never finish/)
  })

  it('answers "will we make the deadline?"', () => {
    const f = forecastCompletion({ weeklyThroughput: [5, 5, 5, 5], remainingItems: 50, startDate: START })
    expect(probabilityDoneBy(f, START, new Date(START.getTime() + 9 * WEEK_MS))).toBe(0)
    expect(probabilityDoneBy(f, START, new Date(START.getTime() + 11 * WEEK_MS))).toBe(1)
  })

  it('builds a monotonic S-curve', () => {
    const f = forecastCompletion({ weeklyThroughput: HISTORY, remainingItems: 120, startDate: START })
    for (let i = 1; i < f.curve.length; i++) {
      expect(f.curve[i].probabilityDone).toBeGreaterThanOrEqual(f.curve[i - 1].probabilityDone)
    }
    expect(f.curve[f.curve.length - 1].probabilityDone).toBeGreaterThan(0.95)
  })
})

describe('forecastItemsByDate', () => {
  it('is exact for a steady team and conservative at higher confidence', () => {
    expect(forecastItemsByDate({ weeklyThroughput: [5, 5, 5], weeksAvailable: 4 })).toEqual({ p50: 20, p70: 20, p85: 20, p95: 20 })
    const r = forecastItemsByDate({ weeklyThroughput: HISTORY, weeksAvailable: 6 })
    expect(r.p95).toBeLessThanOrEqual(r.p85)
    expect(r.p85).toBeLessThanOrEqual(r.p50)
  })
})

describe('interventions and money', () => {
  const economics = { teamSize: 4, weeklyTeamCost: 8000, costToDate: 40000, budget: 120000, contractValue: 150000 }

  it('maps time to cost exactly for a steady team', () => {
    const f = forecastCompletion({ weeklyThroughput: [5, 5, 5, 5], remainingItems: 50, startDate: START })
    const m = forecastMoney(f.samples, economics)
    expect(m.totalCost.p85).toBeCloseTo(40000 + 10 * 8000)
    expect(m.overBudgetProbability).toBe(0)
    expect(m.margin!.p85).toBeCloseTo(150000 - 120000)
    expect(m.weeksOfBudgetLeft).toBeCloseTo(10)
  })

  it('adding people is slow at first then faster, and costs money', () => {
    const applied = applyInterventions(100, economics, [{ type: 'ADD_PEOPLE', count: 2, weeklyCostPerPerson: 2000, rampUpWeeks: 4 }])
    expect(applied.multiplier(0)).toBeLessThan(1.2)
    expect(applied.multiplier(10)).toBeCloseTo(1 + (2 * 0.9) / 4)
    expect(applied.extraCost(10)).toBe(40000)
  })

  it('a change order adds work and revenue', () => {
    const applied = applyInterventions(100, economics, [{ type: 'CHANGE_ORDER', addedItems: 10, addedRevenue: 30000 }])
    expect(applied.remainingItems).toBe(110)
    expect(applied.revenueDelta).toBe(30000)
  })

  it('reducing scope never goes below zero', () => {
    expect(applyInterventions(5, economics, [{ type: 'REDUCE_SCOPE', items: 10 }]).remainingItems).toBe(0)
  })
})

describe('compareScenarios', () => {
  it('compares options on date and money with a shared seed', () => {
    const result = compareScenarios({
      base: { weeklyThroughput: HISTORY, remainingItems: 240, startDate: START, seed: 5 },
      economics: { teamSize: 4, weeklyTeamCost: 10000, costToDate: 50000, budget: 150000, contractValue: 180000 },
      targetDate: new Date(START.getTime() + 10 * WEEK_MS),
      scenarios: [
        { id: 'cut', name: 'Cut 40 items', interventions: [{ type: 'REDUCE_SCOPE', items: 40 }] },
        { id: 'hire', name: 'Add 2 developers', interventions: [{ type: 'ADD_PEOPLE', count: 2, weeklyCostPerPerson: 2500 }] },
        {
          id: 'co',
          name: 'Change order for the extra 40 items',
          interventions: [{ type: 'CHANGE_ORDER', addedItems: 0, addedRevenue: 40000 }],
        },
      ],
    })
    const cut = result.scenarios.find((s) => s.id === 'cut')!
    expect(cut.vsBaseline!.p85DaysLater).toBeLessThan(0)
    expect(cut.vsBaseline!.p85CostDelta).toBeGreaterThan(0)
    expect(cut.onTimeProbability!).toBeGreaterThan(result.baseline.onTimeProbability!)
    const hire = result.scenarios.find((s) => s.id === 'hire')!
    expect(hire.vsBaseline!.p85DaysLater).toBeLessThan(0)
    expect(result.ranking[0]).toBe('co')
  })
})

describe('backtesting', () => {
  it('reports a stationary synthetic team as calibrated', () => {
    const rng = createRng(77)
    const points = []
    for (let m = 0; m < 12; m++) {
      // Team history: 30 weeks of completions drawn from HISTORY.
      const origin = new Date(Date.UTC(2025, 0, 6 + m * 7)) // Mondays
      const teamCompletions: Date[] = []
      for (let w = 0; w < 30; w++) {
        const n = pick(HISTORY, rng)
        for (let k = 0; k < n; k++) teamCompletions.push(new Date(origin.getTime() + w * WEEK_MS + rng() * WEEK_MS))
      }
      // Milestone: items finished by the same team after week 14.
      const checkpoint = new Date(origin.getTime() + 14 * WEEK_MS)
      const after = teamCompletions.filter((d) => d > checkpoint).sort((a, b) => a.getTime() - b.getTime())
      const size = 40 + Math.floor(rng() * 80)
      const milestoneItems = after.slice(0, size).map((completedAt) => ({ createdAt: origin, completedAt }))
      points.push(
        ...backtestMilestone({
          label: `synthetic-${m}`,
          milestoneItems,
          teamCompletions,
          checkpoints: [checkpoint],
          runs: 2000,
        }),
      )
    }
    const summary = summarizeCalibration(points)
    expect(summary.points).toBe(12)
    expect(summary.coverage.p95).toBeGreaterThanOrEqual(0.75)
    expect(summary.medianAbsoluteP50Error).toBeLessThan(0.25)
  })

  it('refuses to judge with too little evidence', () => {
    expect(summarizeCalibration([]).verdict).toBe('NOT_ENOUGH_DATA')
  })
})

describe('Thompson Sampling', () => {
  it('learns to demote recommendation types that keep getting rejected', () => {
    const recs = [
      { id: 'a', type: 'REASSIGN', expectedImpact: 10 },
      { id: 'b', type: 'DEFER', expectedImpact: 10 },
    ]
    const evidence = { REASSIGN: { accepted: 1, rejected: 30 }, DEFER: { accepted: 25, rejected: 2, helped: 10 } }
    const rng = createRng(3)
    let deferFirst = 0
    for (let i = 0; i < 500; i++) if (rankWithThompsonSampling(recs, evidence, { rng })[0].type === 'DEFER') deferFirst++
    expect(deferFirst / 500).toBeGreaterThan(0.95)
  })

  it('still explores types with no evidence', () => {
    const recs = [
      { id: 'a', type: 'NEW', expectedImpact: 10 },
      { id: 'b', type: 'OK', expectedImpact: 10 },
    ]
    const evidence = { OK: { accepted: 6, rejected: 4 } }
    const rng = createRng(4)
    let newFirst = 0
    for (let i = 0; i < 1000; i++) if (rankWithThompsonSampling(recs, evidence, { rng })[0].type === 'NEW') newFirst++
    expect(newFirst).toBeGreaterThan(200)
    expect(newFirst).toBeLessThan(800)
  })
})
