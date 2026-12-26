import 'server-only'
import type { DepartmentRole, NetworkRole } from '@prisma/client'
import { db } from '@/lib/db'
import { compareDeliveryOptions } from '@/lib/forecast/service'
import type { ScenarioDefinition } from '@/lib/forecast/scenarios'
import { formatMoney, formatPercent, roundMoney, roundProb } from '../constants'
import type { NetworkEventDraft, NetworkPayloadMap } from '../events'
import type { AgentRunContext, CandidateIssue } from '../agents/types'
import {
  arbitrate,
  critiquePlan,
  OBJECTIVES,
  proposeCounters,
  roleName,
  routeExperts,
  trustUpdates,
  type NegotiationContext,
  type Plan,
  type TrustEvidence,
} from './negotiate'
import type { Critique, ExpertRole, Stance } from './schemas'

export interface NegotiationOutput {
  routed: NetworkEventDraft<'ROUTED'>
  critiques: NetworkEventDraft<'CRITIQUE_POSTED'>[]
  counters: NetworkEventDraft<'COUNTER_PROPOSED'>[]
  arbitrated: NetworkEventDraft<'ARBITRATED'>
  winnerPlanId: string | null
  /** Stances and utility per plan, stored on each decision so PM choices can train the arbiter. */
  perPlan: Map<string, { stances: Partial<Record<ExpertRole, Stance>>; utility: number; proposedBy: string }>
}

const ROLE_SOURCE: Record<ExpertRole, NetworkRole> = {
  DELIVERY: 'DELIVERY',
  COST: 'COST',
  CAPACITY: 'CAPACITY',
  QUALITY: 'QUALITY',
  COMMITMENT: 'COMMITMENT',
}
const ROLE_AUDIENCE: Record<ExpertRole, DepartmentRole[]> = {
  DELIVERY: ['PROJECT_MANAGER'],
  COST: ['PROJECT_MANAGER', 'FINANCE'],
  CAPACITY: ['PROJECT_MANAGER', 'DEVELOPER'],
  QUALITY: ['PROJECT_MANAGER', 'QA_TESTER', 'DEVELOPER'],
  COMMITMENT: ['PROJECT_MANAGER', 'SALES', 'EXECUTIVE'],
}

/** Agreement counts per expert from the PM's past approvals and rejections in this project. */
export async function loadTrustEvidence(projectId: string): Promise<{ trust: Partial<Record<ExpertRole, TrustEvidence>>; decisions: number }> {
  const rows = await db.agentDecision.findMany({
    where: { projectId, relatedThreadId: { startsWith: 'network:' }, status: { in: ['APPROVED_BY_HUMAN', 'REJECTED_BY_HUMAN'] } },
    select: { status: true, actionPayload: true },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })
  const trust: Partial<Record<ExpertRole, TrustEvidence>> = {}
  let decisions = 0
  for (const row of rows) {
    const stances = (row.actionPayload as { negotiation?: { stances?: Partial<Record<ExpertRole, Stance>> } } | null)?.negotiation?.stances
    if (!stances) continue
    decisions++
    const upd = trustUpdates(stances, row.status === 'APPROVED_BY_HUMAN')
    for (const [role, ev] of Object.entries(upd) as Array<[ExpertRole, TrustEvidence]>) {
      const cur = trust[role] ?? { agreed: 0, overruled: 0 }
      trust[role] = { agreed: cur.agreed + ev.agreed, overruled: cur.overruled + ev.overruled }
    }
  }
  return { trust, decisions }
}

export async function runNegotiation(args: {
  projectId: string
  ctx: AgentRunContext
  optionDrafts: NetworkEventDraft<'OPTION_PROPOSED'>[]
  trigger: string
  inputsHash: string
  causedByKey: string
  asOf?: Date
}): Promise<NegotiationOutput | null> {
  const { ctx, projectId } = args
  const comparison = ctx.comparison
  if (!comparison) return null
  const actionable = args.optionDrafts.filter((d) => !d.payload.isRiskCheck)
  if (actionable.length === 0) return null

  const issueById = new Map(ctx.openIssues.map((i) => [i.id, i]))
  const toCut = (ids: string[] | undefined) =>
    (ids ?? []).map((id) => issueById.get(id)).filter((i): i is CandidateIssue => Boolean(i))

  const plans: Plan[] = actionable.map((d) => ({
    id: d.payload.optionId,
    name: d.payload.name,
    kind: d.payload.kind,
    proposedBy: 'OPTIONS',
    onTimeAfter: d.payload.onTimeAfter,
    safeDateAfter: d.payload.safeDateAfter,
    costDelta: d.payload.costDelta,
    overBudgetProbability: d.payload.overBudgetProbability,
    cutIssues: toCut(d.payload.targetIssueIds),
    addPeople: d.payload.parameters.addPeople,
    overtimeShare: d.payload.parameters.overtimeShare,
    overtimeWeeks: d.payload.parameters.overtimeWeeks,
  }))

  const nctx: NegotiationContext = {
    asOf: args.asOf ?? new Date(),
    targetDate: ctx.forecast.target?.date ?? null,
    onTimeBefore: comparison.baseline.onTimeProbability ?? ctx.forecast.target?.onTimeProbability ?? null,
    safeDateBefore: comparison.baseline.dates.p85,
    budget: ctx.forecast.money.budget,
    overBudgetBefore: comparison.baseline.money.overBudgetProbability,
    weeklyRunRate: ctx.forecast.money.weeklyRunRate,
    remainingItems: ctx.forecast.remainingItems,
    teamSize: ctx.teamSize,
    openIssues: ctx.openIssues,
    commitments: ctx.commitments.map((c) => ({ targetTitle: c.targetTitle, committedTo: c.committedTo, committedDate: c.committedDate })),
    trigger: args.trigger,
  }

  // Round 1: route, then every consulted expert judges every plan.
  const routing = routeExperts(nctx, plans)
  const critiques = new Map<ExpertRole, Critique[]>()
  for (const e of routing.experts) critiques.set(e.role, plans.map((p) => critiquePlan(e.role, p, nctx, 1)))

  // Counter-proposals, scored by the engine on the same seeded futures.
  const specs = proposeCounters(plans, critiques, nctx)
  const counterDrafts: NetworkEventDraft<'COUNTER_PROPOSED'>[] = []
  const counterPlans: Plan[] = []
  if (specs.length) {
    const scenarios: ScenarioDefinition[] = specs.flatMap((s) =>
      s.cutSizes.map((n) => ({ id: `${s.id}:${n}`, name: s.name, interventions: [{ type: 'REDUCE_SCOPE' as const, items: n }] })),
    )
    const scored = await compareDeliveryOptions(projectId, { type: 'PROJECT' }, scenarios, { asOf: args.asOf })
    const byId = new Map(scored.options.map((o) => [o.id, o]))
    for (const spec of specs) {
      const tried = spec.cutSizes.map((n) => ({ n, opt: byId.get(`${spec.id}:${n}`) })).filter((t) => t.opt)
      if (tried.length === 0) continue
      const pick =
        (spec.targetOnTime !== null ? tried.find((t) => (t.opt!.onTimeProbability ?? 0) >= spec.targetOnTime!) : null) ??
        tried.reduce((a, b) => ((b.opt!.onTimeProbability ?? 0) > (a.opt!.onTimeProbability ?? 0) ? b : a))
      const opt = pick.opt!
      const chosen = spec.issueOrder.slice(0, pick.n)
      const ids = chosen.map((i) => i.id)
      // Skip a counter that is the same cut as a plan already on the table.
      if (plans.some((p) => p.kind === 'REDUCE_SCOPE' && p.cutIssues.length === ids.length && p.cutIssues.every((c, idx) => c.id === ids[idx]))) continue
      const onTimeAfter = opt.onTimeProbability !== null ? roundProb(opt.onTimeProbability) : null
      const name =
        spec.proposedBy === 'DELIVERY'
          ? `Move ${pick.n} lower-priority items${onTimeAfter !== null ? ` (reaches ${formatPercent(onTimeAfter)})` : ''}`
          : spec.name.replace(/^Move \d+/, `Move ${pick.n}`)
      const optionId = `${spec.id}-${pick.n}`
      const costDelta = roundMoney(opt.vsBaseline?.p85CostDelta ?? 0)
      const plan: Plan = {
        id: optionId,
        name,
        kind: 'REDUCE_SCOPE',
        proposedBy: spec.proposedBy,
        inResponseTo: spec.inResponseTo,
        onTimeAfter,
        safeDateAfter: opt.dates.p85,
        costDelta,
        overBudgetProbability: opt.money.overBudgetProbability !== null ? roundProb(opt.money.overBudgetProbability) : null,
        cutIssues: chosen,
      }
      counterPlans.push(plan)
      const moneyPart = costDelta > 0 ? `saves ${formatMoney(costDelta, { compact: true })}` : costDelta < 0 ? `costs ${formatMoney(-costDelta, { compact: true })} more` : null
      const detail = [onTimeAfter !== null ? `${formatPercent(onTimeAfter)} on time` : null, moneyPart].filter(Boolean).join(', ')
      counterDrafts.push({
        key: `counter:${optionId}`,
        causedByKey: `critique:${spec.proposedBy}`,
        type: 'COUNTER_PROPOSED',
        source: ROLE_SOURCE[spec.proposedBy],
        audience: ['PROJECT_MANAGER', 'FINANCE', 'EXECUTIVE'],
        title: `${roleName(spec.proposedBy)} proposes: ${name}${detail ? ` (${detail})` : ''}`,
        payload: {
          optionId,
          name,
          summary: spec.rationale,
          kind: 'REDUCE_SCOPE',
          recommended: false,
          isRiskCheck: false,
          onTimeBefore: nctx.onTimeBefore !== null ? roundProb(nctx.onTimeBefore) : null,
          onTimeAfter,
          onTimeDelta:
            opt.vsBaseline?.onTimeProbabilityDelta != null
              ? roundProb(opt.vsBaseline.onTimeProbabilityDelta)
              : onTimeAfter !== null && nctx.onTimeBefore !== null
                ? roundProb(onTimeAfter - nctx.onTimeBefore)
                : null,
          safeDateBefore: comparison.baseline.dates.p85,
          safeDateAfter: opt.dates.p85,
          p85DaysDelta: Math.round(opt.vsBaseline?.p85DaysLater ?? 0),
          costDelta,
          marginDelta: opt.vsBaseline?.p85MarginDelta != null ? roundMoney(opt.vsBaseline.p85MarginDelta) : null,
          totalCostP85: roundMoney(opt.money.totalCost.p85),
          overBudgetProbability: plan.overBudgetProbability,
          parameters: { cutItems: pick.n },
          targetIssueIds: ids,
          targetIssuesPreview: chosen.map((i) => ({ id: i.id, number: i.number, title: i.title, priority: i.priority, assigneeName: i.assigneeName })),
          assumptions: opt.assumptions,
          proposedBy: spec.proposedBy,
          inResponseTo: spec.inResponseTo,
          rationale: spec.rationale,
          candidatesTried: tried.map((t) => ({ cutItems: t.n, onTimeAfter: t.opt!.onTimeProbability !== null ? roundProb(t.opt!.onTimeProbability) : null })),
        },
      })
    }
  }

  // Round 2: every consulted expert judges the counter-plans too.
  for (const e of routing.experts) {
    critiques.set(e.role, [...(critiques.get(e.role) ?? []), ...counterPlans.map((p) => critiquePlan(e.role, p, nctx, 2))])
  }

  const allPlans = [...plans, ...counterPlans]
  const { trust, decisions } = await loadTrustEvidence(projectId).catch(() => ({ trust: {}, decisions: 0 }))
  const result = arbitrate(allPlans, critiques, routing, trust, args.inputsHash)

  const perPlan = new Map<string, { stances: Partial<Record<ExpertRole, Stance>>; utility: number; proposedBy: string }>()
  for (const plan of allPlans) {
    const stances: Partial<Record<ExpertRole, Stance>> = {}
    critiques.forEach((list, role) => {
      const c = list.find((x) => x.planId === plan.id)
      if (c) stances[role] = c.stance
    })
    perPlan.set(plan.id, { stances, utility: result.ranking.find((r) => r.planId === plan.id)?.utility ?? 0, proposedBy: plan.proposedBy })
  }

  const consulted = routing.experts.map((e) => roleName(e.role))
  const routed: NetworkEventDraft<'ROUTED'> = {
    key: 'router:routed',
    causedByKey: args.causedByKey,
    type: 'ROUTED',
    source: 'ROUTER',
    audience: ['PROJECT_MANAGER'],
    title: `Consulted ${consulted.join(', ')}${routing.skipped.length ? `; skipped ${routing.skipped.map((s) => roleName(s.role)).join(', ')}` : ''}`,
    payload: { trigger: args.trigger, ...routing },
  }

  const critiqueDrafts: NetworkEventDraft<'CRITIQUE_POSTED'>[] = routing.experts.map((e) => {
    const list = critiques.get(e.role) ?? []
    const sup = list.filter((c) => c.stance === 'support').length
    const obj = list.filter((c) => c.stance === 'object')
    const objText = obj.length ? `objects to ${obj.length}${obj[0] ? ` (${obj[0].reason.replace(/\.$/, '')})` : ''}` : 'no objections'
    return {
      key: `critique:${e.role}`,
      causedByKey: 'router:routed',
      type: 'CRITIQUE_POSTED',
      source: ROLE_SOURCE[e.role],
      audience: ROLE_AUDIENCE[e.role],
      title: `${roleName(e.role)}: supports ${sup} of ${list.length}, ${objText}`,
      payload: { role: e.role, objective: OBJECTIVES[e.role], critiques: list },
    }
  })

  const winner = result.ranking.find((r) => r.planId === result.winnerPlanId)
  const arbitrated: NetworkEventDraft<'ARBITRATED'> = {
    key: 'arbiter:decision',
    causedByKey: counterDrafts.length ? counterDrafts[counterDrafts.length - 1].key : critiqueDrafts[critiqueDrafts.length - 1]?.key ?? 'router:routed',
    type: 'ARBITRATED',
    source: 'ARBITER',
    audience: ['PROJECT_MANAGER', 'EXECUTIVE'],
    title: winner ? `Arbiter recommends "${winner.planName}"` : 'Arbiter found no acceptable plan',
    payload: {
      winnerPlanId: result.winnerPlanId,
      winnerName: winner?.planName ?? null,
      rationale: result.rationale,
      ranking: result.ranking,
      weights: result.weights,
      decisionsLearnedFrom: decisions,
      seed: args.inputsHash,
    } satisfies NetworkPayloadMap['ARBITRATED'],
  }

  return { routed, critiques: critiqueDrafts, counters: counterDrafts, arbitrated, winnerPlanId: result.winnerPlanId, perPlan }
}
