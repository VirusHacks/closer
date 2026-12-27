/**
 * Agent negotiation: route, critique, counter-propose, arbitrate.
 *
 * Every function here is pure and deterministic for its inputs (the arbiter's
 * Thompson draw is seeded by the chain's inputs hash). No number is invented:
 * every figure an expert cites comes from the forecast engine's results for that
 * plan, or from the project's own tickets and team.
 *
 *   Router     reads the situation and decides which experts to consult, with weights.
 *   Experts    each judge every plan from one objective and support, stay neutral, or object.
 *   Counters   objections become new plans (scored by the engine on the same futures).
 *   Arbiter    weighs experts by how often the PM has agreed with them (Thompson sampling
 *              over a Beta posterior per expert) and picks one plan. The PM still decides.
 */

import { createRng, sampleBeta, seedFromString } from '@/lib/forecast/random'
import { formatDay, formatMoney, formatPercent } from '../constants'
import type { OptionKind } from '../events'
import type { CandidateIssue } from '../agents/types'
import type { Critique, ExpertRole, Stance } from './schemas'

const WEEK_MS = 7 * 24 * 3600 * 1000

export interface Plan {
  id: string
  name: string
  kind: OptionKind
  /** 'options' for the engine's own suggestions, else the expert that proposed it. */
  proposedBy: 'OPTIONS' | ExpertRole
  inResponseTo?: string
  onTimeAfter: number | null
  safeDateAfter: string
  costDelta: number
  overBudgetProbability: number | null
  cutIssues: Array<Pick<CandidateIssue, 'id' | 'number' | 'title' | 'priority' | 'status' | 'assigneeName'> & { type?: string }>
  addPeople?: number
  overtimeShare?: number
  overtimeWeeks?: number
}

export interface NegotiationContext {
  asOf: Date
  targetDate: string | null
  onTimeBefore: number | null
  safeDateBefore: string
  budget: number | null
  overBudgetBefore: number | null
  weeklyRunRate: number
  remainingItems: number
  teamSize: number
  openIssues: Array<CandidateIssue & { type?: string }>
  commitments: Array<{ targetTitle: string; committedTo: string; committedDate: string }>
  trigger: string
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export interface RoutingDecision {
  signals: Array<{ key: string; label: string; value: string }>
  experts: Array<{ role: ExpertRole; weight: number; reason: string }>
  skipped: Array<{ role: ExpertRole; reason: string }>
}

const isBugOrHigh = (i: { type?: string; priority: string }) => i.type === 'BUG' || i.priority === 'HIGH' || i.priority === 'CRITICAL'

export function routeExperts(ctx: NegotiationContext, plans: Plan[]): RoutingDecision {
  const signals: RoutingDecision['signals'] = []
  const experts: RoutingDecision['experts'] = []
  const skipped: RoutingDecision['skipped'] = []
  const kinds = new Set(plans.map((p) => p.kind))
  const protectedOpen = ctx.openIssues.filter(isBugOrHigh).length
  const inFlight = ctx.openIssues.filter((i) => i.status === 'IN_PROGRESS' || i.status === 'IN_REVIEW').length

  signals.push({ key: 'trigger', label: 'Triggered by', value: ctx.trigger.replace(/_/g, ' ') })
  if (ctx.onTimeBefore !== null && ctx.targetDate)
    signals.push({ key: 'odds', label: `Odds for ${formatDay(ctx.targetDate)}`, value: formatPercent(ctx.onTimeBefore) })
  if (ctx.overBudgetBefore !== null) signals.push({ key: 'budget', label: 'Chance of going over budget', value: formatPercent(ctx.overBudgetBefore) })
  signals.push({ key: 'protected', label: 'Open bugs or high-priority tickets', value: String(protectedOpen) })
  signals.push({ key: 'inflight', label: 'Tickets in progress', value: String(inFlight) })
  if (ctx.commitments.length) signals.push({ key: 'promises', label: 'Customer promises', value: String(ctx.commitments.length) })

  experts.push({ role: 'DELIVERY', weight: 1, reason: 'Every plan changes the date.' })

  if (ctx.budget !== null || plans.some((p) => p.costDelta !== 0)) {
    const pressure = ctx.overBudgetBefore ?? 0
    experts.push({
      role: 'COST',
      weight: Math.round((0.6 + 0.6 * pressure) * 100) / 100,
      reason: ctx.overBudgetBefore !== null ? `${formatPercent(pressure)} chance of going over budget.` : 'Plans change what the release costs.',
    })
  } else skipped.push({ role: 'COST', reason: 'No budget and no plan changes cost.' })

  if (kinds.has('ADD_PEOPLE') || kinds.has('OVERTIME') || (kinds.has('REDUCE_SCOPE') && inFlight > 0)) {
    experts.push({ role: 'CAPACITY', weight: 0.7, reason: 'Plans change who works how much.' })
  } else skipped.push({ role: 'CAPACITY', reason: 'No plan changes hours, people, or in-flight work.' })

  if ((kinds.has('REDUCE_SCOPE') && protectedOpen > 0) || kinds.has('OVERTIME')) {
    experts.push({
      role: 'QUALITY',
      weight: protectedOpen > 0 ? 0.8 : 0.5,
      reason: protectedOpen > 0 ? `${protectedOpen} open bugs or high-priority tickets could be cut.` : 'Overtime is on the table.',
    })
  } else skipped.push({ role: 'QUALITY', reason: 'No bugs or high-priority work at stake.' })

  if (ctx.targetDate || ctx.commitments.length) {
    experts.push({
      role: 'COMMITMENT',
      weight: ctx.commitments.length ? 0.9 : 0.7,
      reason: ctx.targetDate ? `${formatDay(ctx.targetDate)} was promised.` : 'Customer promises are recorded.',
    })
  } else skipped.push({ role: 'COMMITMENT', reason: 'Nothing has been promised.' })

  return { signals, experts, skipped }
}

export const OBJECTIVES: Record<ExpertRole, string> = {
  DELIVERY: 'Hit the promised date with high odds.',
  COST: 'Stay within budget and do not spend without need.',
  CAPACITY: 'Keep the team sustainable: no burnout, no wasted in-flight work.',
  QUALITY: 'Never ship by cutting bugs or high-priority work.',
  COMMITMENT: 'Keep every promise made to customers and leadership.',
}

// ---------------------------------------------------------------------------
// Experts
// ---------------------------------------------------------------------------

const clamp = (v: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v))
const r2 = (v: number) => Math.round(v * 100) / 100

function critique(plan: Plan, round: 1 | 2, stance: Stance, score: number, reason: string, veto = false): Critique {
  return { planId: plan.id, planName: plan.name, round, stance, score: r2(clamp(score)), reason, veto }
}

export function critiquePlan(role: ExpertRole, plan: Plan, ctx: NegotiationContext, round: 1 | 2): Critique {
  const p = plan.onTimeAfter
  switch (role) {
    case 'DELIVERY': {
      if (p === null) {
        const sooner = (Date.parse(ctx.safeDateBefore) - Date.parse(plan.safeDateAfter)) / (24 * 3600 * 1000)
        return critique(plan, round, sooner > 0 ? 'support' : 'object', clamp(sooner / 14), `Safe date ${formatDay(plan.safeDateAfter)}.`)
      }
      const stance: Stance = p >= 0.8 ? 'support' : p < 0.7 ? 'object' : 'neutral'
      return critique(plan, round, stance, (p - 0.7) / 0.15, `${formatPercent(p)} on time; safe date ${formatDay(plan.safeDateAfter)}.`)
    }
    case 'COST': {
      const scale = ctx.budget ? 0.05 * ctx.budget : Math.max(1, 4 * ctx.weeklyRunRate)
      let score = plan.costDelta / scale
      const parts = [plan.costDelta >= 0 ? `Saves ${formatMoney(plan.costDelta, { compact: true })}` : `Costs ${formatMoney(-plan.costDelta, { compact: true })} more`]
      if (plan.overBudgetProbability !== null && ctx.overBudgetBefore !== null) {
        parts.push(`overrun chance ${formatPercent(ctx.overBudgetBefore)} → ${formatPercent(plan.overBudgetProbability)}`)
        if (plan.overBudgetProbability > ctx.overBudgetBefore + 0.05) score -= 0.3
      }
      const small = ctx.budget ? -plan.costDelta <= 0.02 * ctx.budget : -plan.costDelta <= ctx.weeklyRunRate
      const stance: Stance = plan.costDelta >= 0 ? 'support' : small ? 'neutral' : 'object'
      return critique(plan, round, stance, score, `${parts.join('; ')}.`)
    }
    case 'CAPACITY': {
      const weeksLeft = Math.max(0, (Date.parse(ctx.safeDateBefore) - ctx.asOf.getTime()) / WEEK_MS)
      if (plan.kind === 'ADD_PEOPLE') {
        if (weeksLeft < 8)
          return critique(plan, round, 'object', -0.6, `About ${Math.round(weeksLeft)} weeks left; a new person needs ~4 weeks to ramp up and slows the team while onboarding.`)
        return critique(plan, round, 'neutral', 0, `${Math.round(weeksLeft)} weeks left is enough time to ramp someone up.`)
      }
      if (plan.kind === 'OVERTIME') {
        const hours = Math.round(40 * (1 + (plan.overtimeShare ?? 0.2)))
        const weeks = plan.overtimeWeeks ?? 3
        const veto = hours > 55
        if (hours > 50 || weeks > 4) return critique(plan, round, 'object', -0.8, `${hours} h/week for ${weeks} weeks per person is not sustainable.`, veto)
        return critique(plan, round, 'neutral', -0.2, `${hours} h/week for ${weeks} weeks per person: tight but sustainable.`)
      }
      if (plan.kind === 'REDUCE_SCOPE') {
        const inFlight = plan.cutIssues.filter((i) => i.status === 'IN_PROGRESS' || i.status === 'IN_REVIEW').length
        if (inFlight > 0) return critique(plan, round, 'neutral', 0.1, `Lowers load, but ${inFlight} of these tickets are already in progress.`)
        return critique(plan, round, 'support', 0.6, 'Lowers load; nobody loses work already in progress.')
      }
      return critique(plan, round, 'neutral', 0, 'No change to hours or people.')
    }
    case 'QUALITY': {
      if (plan.kind === 'REDUCE_SCOPE') {
        const critical = plan.cutIssues.filter((i) => i.priority === 'CRITICAL').length
        const bugs = plan.cutIssues.filter((i) => i.type === 'BUG').length
        const high = plan.cutIssues.filter((i) => i.priority === 'HIGH').length
        if (critical > 0) return critique(plan, round, 'object', -1, `Cuts ${critical} critical ticket${critical === 1 ? '' : 's'}.`, true)
        if (bugs + high > 0) {
          const what = [bugs ? `${bugs} bug${bugs === 1 ? '' : 's'}` : null, high ? `${high} high-priority ticket${high === 1 ? '' : 's'}` : null].filter(Boolean).join(' and ')
          return critique(plan, round, 'object', -0.7, `Cuts ${what}.`)
        }
        return critique(plan, round, 'support', 0.5, `Only lower-priority, non-bug work moves (${plan.cutIssues.length} tickets).`)
      }
      if (plan.kind === 'OVERTIME') return critique(plan, round, 'neutral', -0.2, 'Long hours raise the risk of defects; plan extra review.')
      if (plan.kind === 'ADD_PEOPLE') return critique(plan, round, 'neutral', -0.1, 'A new person’s first changes need extra review.')
      return critique(plan, round, 'neutral', 0, 'No effect on quality.')
    }
    case 'COMMITMENT': {
      const missed = ctx.commitments.filter((c) => Date.parse(c.committedDate) < Date.parse(plan.safeDateAfter))
      if (missed.length > 0) {
        const c = missed[0]
        return critique(plan, round, 'object', -0.8, `Promise to ${c.committedTo} for ${formatDay(c.committedDate)} stays at risk (safe date ${formatDay(plan.safeDateAfter)}).`)
      }
      if (p === null || !ctx.targetDate) return critique(plan, round, 'neutral', 0, `Safe date ${formatDay(plan.safeDateAfter)}.`)
      // A promise is a date *and* a scope: moving planned work out also breaks part of it.
      const cut = plan.kind === 'REDUCE_SCOPE' ? plan.cutIssues.length : 0
      const planned = Math.max(1, ctx.remainingItems)
      const cutShare = cut / planned
      const dateScore = (p - 0.75) / 0.1
      const score = dateScore - 1.5 * cutShare
      const datePart =
        p >= 0.85
          ? `${formatDay(ctx.targetDate)} becomes safe to keep (${formatPercent(p)})`
          : `${formatDay(ctx.targetDate)} at ${formatPercent(p)}; safe to promise ${formatDay(plan.safeDateAfter)}`
      const scopePart = cut ? `, but ${cut} of ${planned} planned tickets (${Math.round(cutShare * 100)}%) slip to the next release` : ''
      const stance: Stance = cutShare > 0.3 ? 'object' : p >= 0.85 ? 'support' : p < 0.7 ? 'object' : 'neutral'
      return critique(plan, round, stance, score, `${datePart}${scopePart}.`)
    }
  }
}

// ---------------------------------------------------------------------------
// Counter-proposals
// ---------------------------------------------------------------------------

export interface CounterSpec {
  id: string
  name: string
  proposedBy: ExpertRole
  inResponseTo: string
  rationale: string
  /** Candidate cut sizes; the engine scores each and the first reaching `targetOnTime` (or the best) is kept. */
  cutSizes: number[]
  targetOnTime: number | null
  issueOrder: Array<CandidateIssue & { type?: string }>
}

const PRIORITY_RANK: Record<string, number> = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 }

/** Open tickets ordered for deferral: non-bugs before bugs, lower priority first, not-started before in-flight, newest first. */
export function qualityFriendlyOrder(issues: Array<CandidateIssue & { type?: string }>) {
  return [...issues].sort((a, b) => {
    const bug = Number(a.type === 'BUG') - Number(b.type === 'BUG')
    if (bug) return bug
    const pri = (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1)
    if (pri) return pri
    const flight = Number(a.status !== 'TODO') - Number(b.status !== 'TODO')
    if (flight) return flight
    return Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.number - a.number
  })
}

export function proposeCounters(plans: Plan[], critiques: Map<ExpertRole, Critique[]>, ctx: NegotiationContext): CounterSpec[] {
  const out: CounterSpec[] = []
  const safeOrder = qualityFriendlyOrder(ctx.openIssues).filter((i) => !isBugOrHigh(i))
  const quality = critiques.get('QUALITY') ?? []

  // Quality: "cut the same amount, but keep bugs and high-priority work".
  for (const plan of plans.filter((p) => p.kind === 'REDUCE_SCOPE')) {
    const c = quality.find((q) => q.planId === plan.id)
    if (!c || c.stance !== 'object' || safeOrder.length === 0) continue
    const n = Math.min(plan.cutIssues.length, safeOrder.length)
    out.push({
      id: `counter-quality-${n}`,
      name: `Move ${n} lower-priority items, keep bugs and high-priority work`,
      proposedBy: 'QUALITY',
      inResponseTo: plan.id,
      rationale: `Same idea as "${plan.name}", but swaps out the bugs and high-priority tickets.`,
      cutSizes: [n],
      targetOnTime: null,
      issueOrder: safeOrder,
    })
    break
  }

  // Delivery: if no plan makes the date safe, find the smallest cut that does.
  const best = Math.max(...plans.map((p) => p.onTimeAfter ?? 0))
  if (ctx.targetDate && best < 0.85 && ctx.remainingItems > 2) {
    const base = Math.max(1, ...plans.filter((p) => p.kind === 'REDUCE_SCOPE').map((p) => p.cutIssues.length))
    const cap = Math.max(1, Math.min(safeOrder.length || ctx.openIssues.length, ctx.remainingItems - 1))
    const sizes = Array.from(new Set([base + 3, base + 6, base + 10, Math.ceil(ctx.remainingItems * 0.35), Math.ceil(ctx.remainingItems * 0.5)]))
      .map((n) => Math.min(n, cap))
      .filter((n) => n > base)
      .sort((a, b) => a - b)
    if (sizes.length) {
      out.push({
        id: 'counter-delivery-safe',
        name: 'Move enough lower-priority items to make the date safe',
        proposedBy: 'DELIVERY',
        inResponseTo: plans.find((p) => p.onTimeAfter === best)?.id ?? plans[0]?.id ?? 'baseline',
        rationale: `The best plan reaches only ${formatPercent(best)}. Delivery asks for the smallest cut that reaches 85%, taking non-bug, lower-priority work first.`,
        cutSizes: Array.from(new Set(sizes)),
        targetOnTime: 0.85,
        issueOrder: safeOrder.length >= sizes[sizes.length - 1] ? safeOrder : qualityFriendlyOrder(ctx.openIssues),
      })
    }
  }
  return out.slice(0, 2)
}

// ---------------------------------------------------------------------------
// Arbiter
// ---------------------------------------------------------------------------

export interface TrustEvidence {
  /** Times the PM's decision matched this expert's stance. */
  agreed: number
  /** Times the PM decided against this expert's stance. */
  overruled: number
}

const TRUST_PRIOR = { alpha: 4, beta: 2 }

export interface ArbitrationResult {
  winnerPlanId: string | null
  rationale: string
  ranking: Array<{ planId: string; planName: string; utility: number; supports: ExpertRole[]; objections: ExpertRole[]; vetoedBy: ExpertRole | null; proposedBy: string }>
  weights: Array<{ role: ExpertRole; weight: number; routerWeight: number; sampledTrust: number; trustMean: number; agreed: number; overruled: number }>
}

export function arbitrate(
  plans: Plan[],
  critiques: Map<ExpertRole, Critique[]>,
  routing: RoutingDecision,
  trust: Partial<Record<ExpertRole, TrustEvidence>>,
  seed: string,
): ArbitrationResult {
  const rng = createRng(seedFromString(`arbiter:${seed}`))
  const weights = routing.experts.map((e) => {
    const ev = trust[e.role] ?? { agreed: 0, overruled: 0 }
    const alpha = TRUST_PRIOR.alpha + ev.agreed
    const beta = TRUST_PRIOR.beta + ev.overruled
    const sampledTrust = sampleBeta(alpha, beta, rng)
    return {
      role: e.role,
      routerWeight: e.weight,
      sampledTrust: r2(sampledTrust),
      trustMean: r2(alpha / (alpha + beta)),
      weight: r2(e.weight * sampledTrust),
      agreed: ev.agreed,
      overruled: ev.overruled,
    }
  })

  const ranking = plans.map((plan) => {
    let num = 0
    let den = 0
    const supports: ExpertRole[] = []
    const objections: ExpertRole[] = []
    let vetoedBy: ExpertRole | null = null
    for (const w of weights) {
      const c = (critiques.get(w.role) ?? []).find((x) => x.planId === plan.id)
      if (!c) continue
      num += w.weight * c.score
      den += w.weight
      if (c.stance === 'support') supports.push(w.role)
      if (c.stance === 'object') objections.push(w.role)
      if (c.veto && !vetoedBy) vetoedBy = w.role
    }
    return { planId: plan.id, planName: plan.name, utility: r2(den ? num / den : 0), supports, objections, vetoedBy, proposedBy: plan.proposedBy }
  })
  ranking.sort((a, b) => Number(Boolean(a.vetoedBy)) - Number(Boolean(b.vetoedBy)) || b.utility - a.utility)

  const winner = ranking.find((r) => !r.vetoedBy) ?? null
  let rationale = 'No plan to choose from.'
  if (winner) {
    const runnerUp = ranking.find((r) => r.planId !== winner.planId)
    const sup = winner.supports.length ? `${winner.supports.map(roleName).join(', ')} support it` : 'no expert supports it strongly'
    const obj = winner.objections.length ? `; ${winner.objections.map(roleName).join(', ')} object` : '; no objections'
    const by = winner.proposedBy !== 'OPTIONS' ? ` (a counter-plan from ${roleName(winner.proposedBy as ExpertRole)})` : ''
    const vs = runnerUp ? ` Score ${winner.utility.toFixed(2)} vs ${runnerUp.utility.toFixed(2)} for "${runnerUp.planName}".` : ''
    rationale = `"${winner.planName}"${by}: ${sup}${obj}.${vs}`
    const vetoed = ranking.filter((r) => r.vetoedBy)
    if (vetoed.length) rationale += ` Vetoed: ${vetoed.map((v) => `"${v.planName}" by ${roleName(v.vetoedBy!)}`).join(', ')}.`
  }
  return { winnerPlanId: winner?.planId ?? null, rationale, ranking, weights }
}

export function roleName(role: ExpertRole): string {
  return { DELIVERY: 'Delivery', COST: 'Cost', CAPACITY: 'Capacity', QUALITY: 'Quality', COMMITMENT: 'Commitment' }[role]
}

/**
 * How the PM's decision on a plan updates each expert's trust: approving a plan agrees
 * with its supporters and overrules its objectors; rejecting does the opposite.
 */
export function trustUpdates(stances: Partial<Record<ExpertRole, Stance>>, approved: boolean): Partial<Record<ExpertRole, TrustEvidence>> {
  const out: Partial<Record<ExpertRole, TrustEvidence>> = {}
  for (const [role, stance] of Object.entries(stances) as Array<[ExpertRole, Stance]>) {
    if (stance === 'neutral') continue
    const agreed = (stance === 'support') === approved
    out[role] = { agreed: agreed ? 1 : 0, overruled: agreed ? 0 : 1 }
  }
  return out
}
