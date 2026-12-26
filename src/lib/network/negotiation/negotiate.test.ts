import { describe, expect, it } from 'vitest'
import {
  arbitrate,
  critiquePlan,
  proposeCounters,
  qualityFriendlyOrder,
  routeExperts,
  trustUpdates,
  type NegotiationContext,
  type Plan,
} from './negotiate'
import type { Critique, ExpertRole } from './schemas'

const issue = (n: number, over: Partial<NegotiationContext['openIssues'][number]> = {}) => ({
  id: `i${n}`,
  number: n,
  title: `Ticket ${n}`,
  priority: 'MEDIUM' as const,
  status: 'TODO',
  createdAt: new Date(2026, 10, n).toISOString(),
  sprintId: null,
  sprintName: null,
  assigneeId: null,
  assigneeName: null,
  type: 'TASK',
  ...over,
})

const open = [
  issue(1, { type: 'BUG' }),
  issue(2, { priority: 'HIGH' }),
  issue(3, { priority: 'LOW' }),
  issue(4, { priority: 'LOW', status: 'IN_PROGRESS' }),
  ...Array.from({ length: 16 }, (_, k) => issue(10 + k)),
]

const ctx = (over: Partial<NegotiationContext> = {}): NegotiationContext => ({
  asOf: new Date('2026-12-24T00:00:00Z'),
  targetDate: '2027-02-09T00:00:00Z',
  onTimeBefore: 0.68,
  safeDateBefore: '2027-02-22T00:00:00Z',
  budget: 362_000,
  overBudgetBefore: 0.31,
  weeklyRunRate: 14_600,
  remainingItems: 20,
  teamSize: 5,
  openIssues: open,
  commitments: [],
  trigger: 'manual',
  ...over,
})

const plan = (over: Partial<Plan>): Plan => ({
  id: 'p',
  name: 'Plan',
  kind: 'REDUCE_SCOPE',
  proposedBy: 'OPTIONS',
  onTimeAfter: 0.84,
  safeDateAfter: '2027-02-10T00:00:00Z',
  costDelta: 25_700,
  overBudgetProbability: 0.16,
  cutIssues: [],
  ...over,
})

const cut = plan({ id: 'cut', name: 'Move 4', cutIssues: open.slice(0, 4) })
const addDev = plan({ id: 'add', name: 'Add one developer', kind: 'ADD_PEOPLE', onTimeAfter: 0.74, costDelta: -13_500, overBudgetProbability: 0.41, safeDateAfter: '2027-02-17T00:00:00Z' })
const push = plan({ id: 'ot', name: 'Short push', kind: 'OVERTIME', onTimeAfter: 0.72, costDelta: -2_037, overtimeShare: 0.2, overtimeWeeks: 3 })

describe('router', () => {
  it('consults only experts with something at stake, and says why the others were skipped', () => {
    const r = routeExperts(ctx({ budget: null, overBudgetBefore: null, openIssues: [issue(1)], targetDate: null }), [plan({ costDelta: 0, cutIssues: [issue(1)] })])
    expect(r.experts.map((e) => e.role)).toEqual(['DELIVERY'])
    expect(r.skipped.map((s) => s.role).sort()).toEqual(['CAPACITY', 'COMMITMENT', 'COST', 'QUALITY'])
    expect(r.skipped.every((s) => s.reason.length > 0)).toBe(true)
  })

  it('weights cost by budget pressure and wakes everyone in a full scenario', () => {
    const r = routeExperts(ctx(), [cut, addDev, push])
    expect(r.experts.map((e) => e.role)).toEqual(['DELIVERY', 'COST', 'CAPACITY', 'QUALITY', 'COMMITMENT'])
    expect(r.experts.find((e) => e.role === 'COST')!.weight).toBeCloseTo(0.79, 2)
  })
})

describe('experts', () => {
  it('Quality objects to cutting a bug or high-priority ticket and vetoes cutting critical work', () => {
    expect(critiquePlan('QUALITY', cut, ctx(), 1)).toMatchObject({ stance: 'object', reason: 'Cuts 1 bug and 1 high-priority ticket.' })
    const critical = plan({ cutIssues: [issue(9, { priority: 'CRITICAL' })] })
    expect(critiquePlan('QUALITY', critical, ctx(), 1)).toMatchObject({ stance: 'object', veto: true })
    expect(critiquePlan('QUALITY', plan({ cutIssues: [issue(3, { priority: 'LOW' })] }), ctx(), 1).stance).toBe('support')
  })

  it('Capacity objects to hiring late, and vetoes unsustainable overtime', () => {
    expect(critiquePlan('CAPACITY', addDev, ctx({ safeDateBefore: '2027-01-28T00:00:00Z' }), 1).stance).toBe('object')
    expect(critiquePlan('CAPACITY', addDev, ctx({ safeDateBefore: '2027-04-30T00:00:00Z' }), 1).stance).toBe('neutral')
    expect(critiquePlan('CAPACITY', push, ctx(), 1)).toMatchObject({ stance: 'neutral', reason: '48 h/week for 3 weeks per person: tight but sustainable.' })
    expect(critiquePlan('CAPACITY', plan({ kind: 'OVERTIME', overtimeShare: 0.5, overtimeWeeks: 3 }), ctx(), 1)).toMatchObject({ stance: 'object', veto: true })
  })

  it('Cost and Delivery cite only the engine’s numbers', () => {
    expect(critiquePlan('COST', addDev, ctx(), 1).reason).toBe('Costs $13.5k more; overrun chance 31% → 41%.')
    expect(critiquePlan('DELIVERY', cut, ctx(), 1)).toMatchObject({ stance: 'support', reason: '84% on time; safe date Feb 10.' })
  })

  it('Commitment treats scope as part of the promise and objects to cutting more than 30%', () => {
    const small = critiquePlan('COMMITMENT', plan({ onTimeAfter: 0.87, cutIssues: open.slice(0, 4) }), ctx(), 1)
    const big = critiquePlan('COMMITMENT', plan({ onTimeAfter: 0.95, cutIssues: open.slice(0, 8) }), ctx(), 1)
    expect(small.stance).toBe('support')
    expect(small.reason).toContain('4 of 20 planned tickets (20%) slip')
    expect(big.stance).toBe('object')
  })
})

describe('counter-proposals', () => {
  const critiquesFor = (plans: Plan[], c: NegotiationContext) => {
    const m = new Map<ExpertRole, Critique[]>()
    for (const role of ['DELIVERY', 'QUALITY'] as ExpertRole[]) m.set(role, plans.map((p) => critiquePlan(role, p, c, 1)))
    return m
  }

  it('Quality proposes the same-size cut without bugs or high-priority work', () => {
    const c = ctx()
    const specs = proposeCounters([cut], critiquesFor([cut], c), c)
    const q = specs.find((s) => s.proposedBy === 'QUALITY')!
    expect(q.cutSizes).toEqual([4])
    const chosen = q.issueOrder.slice(0, 4)
    expect(chosen.some((i) => i.type === 'BUG' || i.priority === 'HIGH')).toBe(false)
    // Not-started work goes before work in progress.
    expect(chosen.map((i) => i.id)[0]).toBe('i3')
  })

  it('Delivery asks for a bigger cut only when no plan reaches 85%', () => {
    const c = ctx()
    expect(proposeCounters([cut], critiquesFor([cut], c), c).some((s) => s.proposedBy === 'DELIVERY')).toBe(true)
    const safe = plan({ ...cut, onTimeAfter: 0.9 })
    expect(proposeCounters([safe], critiquesFor([safe], c), c).some((s) => s.proposedBy === 'DELIVERY')).toBe(false)
  })

  it('orders deferrals: non-bugs, lower priority, not started, newest', () => {
    expect(qualityFriendlyOrder([issue(1, { type: 'BUG', priority: 'LOW' }), issue(2), issue(3, { priority: 'LOW' })]).map((i) => i.id)).toEqual(['i3', 'i2', 'i1'])
  })
})

describe('arbiter', () => {
  const c = ctx()
  const plans = [cut, addDev, push]
  const routing = routeExperts(c, plans)
  const critiques = new Map<ExpertRole, Critique[]>(routing.experts.map((e) => [e.role, plans.map((p) => critiquePlan(e.role, p, c, 1))]))

  it('is reproducible for the same inputs and never picks a vetoed plan', () => {
    const a = arbitrate(plans, critiques, routing, {}, 'hash-1')
    const b = arbitrate(plans, critiques, routing, {}, 'hash-1')
    expect(a).toEqual(b)
    const vetoed = new Map(critiques)
    vetoed.set('QUALITY', critiques.get('QUALITY')!.map((x) => (x.planId === a.winnerPlanId ? { ...x, veto: true } : x)))
    const v = arbitrate(plans, vetoed, routing, {}, 'hash-1')
    expect(v.winnerPlanId).not.toBe(a.winnerPlanId)
    expect(v.rationale).toContain('Vetoed')
  })

  it('learns: an expert the PM keeps overruling gets less weight', () => {
    const trusted = arbitrate(plans, critiques, routing, { QUALITY: { agreed: 20, overruled: 0 } }, 'hash-2')
    const ignored = arbitrate(plans, critiques, routing, { QUALITY: { agreed: 0, overruled: 20 } }, 'hash-2')
    const w = (r: typeof trusted) => r.weights.find((x) => x.role === 'QUALITY')!
    expect(w(trusted).trustMean).toBeGreaterThan(0.8)
    expect(w(ignored).trustMean).toBeLessThan(0.2)
    expect(w(trusted).weight).toBeGreaterThan(w(ignored).weight)
  })

  it('turns a PM decision into agreement or overruling per expert', () => {
    expect(trustUpdates({ DELIVERY: 'support', QUALITY: 'object', COST: 'neutral' }, true)).toEqual({
      DELIVERY: { agreed: 1, overruled: 0 },
      QUALITY: { agreed: 0, overruled: 1 },
    })
    expect(trustUpdates({ DELIVERY: 'support', QUALITY: 'object' }, false)).toEqual({
      DELIVERY: { agreed: 0, overruled: 1 },
      QUALITY: { agreed: 1, overruled: 0 },
    })
  })
})
