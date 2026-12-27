import {
  classifyRiskBand,
  formatDay,
  formatPercent,
  OVER_BUDGET_ALERT_THRESHOLD,
} from '@/lib/network/constants'
import {
  buildCostOverChance,
  buildPlanChanceAfter,
  buildPlanCostChange,
  buildPromiseChance,
  buildTargetChance,
  buildUrgentUnassigned,
  formatPlanCostDelta,
  projectHrefs,
  type Evidence,
  type EvidenceContext,
} from '@/lib/evidence'
import type { NetworkPayloadMap, StoredNetworkEvent } from '@/lib/network/events'
import type { ForecastStaleness, JiraSyncStaleness } from './staleness'

export type AttentionRule =
  | 'sync_failed'
  | 'plan_waiting'
  | 'date_at_risk'
  | 'promise_at_risk'
  | 'over_budget'
  | 'my_work_changed'
  | 'urgent_unassigned'
  | 'forecast_old'

export type ViewerRole =
  | 'PROJECT_MANAGER'
  | 'DEVELOPER'
  | 'QA'
  | 'FINANCE'
  | 'SALES'
  | 'EXECUTIVE'

export interface AttentionItem {
  id: string
  rule: AttentionRule
  title: string
  reason: string
  /** Every objection to a waiting plan, kept apart from `reason` so it is never buried in a sentence. */
  objections?: Array<{ role: string; reason: string }>
  /** Receipts for the numbers in this item. Empty when the item states no number. */
  evidence: Evidence[]
  /** `runsCheck`: the button runs a new check in place; `href` is the fallback when it can't. */
  action: { label: string; href: string; runsCheck?: boolean }
  canAct: boolean
  waitingFor?: string
  /** Optional sort tie-breaker ISO date (soonest first). */
  dueDate?: string | null
}

export interface PendingPlanInput {
  id: string
  title: string
  optionPayload?: NetworkPayloadMap['OPTION_PROPOSED'] | null
  supportingCount?: number
  objections?: Array<{ role: string; reason: string }>
  createdAt: string
}

export interface AttentionInput {
  projectId: string
  viewerRole: ViewerRole
  viewerUserId: string
  /** True when viewer is project owner, admin, or PROJECT_MANAGER (matches server check). */
  canManage: boolean
  /** True when viewer is at least a project member who can assign/update tickets. */
  canEditTickets?: boolean
  evidenceContext: EvidenceContext
  staleness: ForecastStaleness
  jiraSync: JiraSyncStaleness
  /** The plan the arbiter recommends, or null. Unrecommended alternatives never go here. */
  pendingPlan: PendingPlanInput | null
  pendingDecisionsCount: number
  unassignedCriticalCount: number
  unassignedCriticalSoonestDue?: string | null
  recentWorkChanged?: StoredNetworkEvent<'WORK_CHANGED'> | null
  hasHourlyRates: boolean
  now?: Date
}

export interface AttentionResult {
  visible: AttentionItem[]
  overflowCount: number
  allItems: AttentionItem[]
  executiveNotice: string | null
}

const RULE_PRIORITY: Record<AttentionRule, number> = {
  sync_failed: 1,
  plan_waiting: 2,
  date_at_risk: 3,
  promise_at_risk: 4,
  over_budget: 5,
  my_work_changed: 6,
  urgent_unassigned: 7,
  forecast_old: 8,
}

const RULE_ROLES: Record<AttentionRule, ViewerRole[]> = {
  sync_failed: ['PROJECT_MANAGER'],
  plan_waiting: ['PROJECT_MANAGER'],
  date_at_risk: ['PROJECT_MANAGER'],
  promise_at_risk: ['PROJECT_MANAGER', 'SALES'],
  over_budget: ['PROJECT_MANAGER', 'FINANCE'],
  my_work_changed: ['DEVELOPER'],
  urgent_unassigned: ['PROJECT_MANAGER', 'QA'],
  forecast_old: ['PROJECT_MANAGER'],
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Pure deterministic attention rules (section 5.2).
 * Returns at most 3 visible items plus overflowCount and allItems so nothing is dropped silently.
 */
export function buildAttentionList(input: AttentionInput): AttentionResult {
  const now = input.now ?? new Date()
  const hrefs = projectHrefs(input.projectId)

  // Executives see no to-do list; they see a single waiting-decision notice instead.
  if (input.viewerRole === 'EXECUTIVE') {
    const n = input.pendingDecisionsCount
    const executiveNotice =
      n === 1
        ? '1 decision is waiting for the project manager.'
        : n > 1
          ? `${n} decisions are waiting for the project manager.`
          : null
    return { visible: [], overflowCount: 0, allItems: [], executiveNotice }
  }

  const items: AttentionItem[] = []
  const fEv = input.evidenceContext.forecastEvent ?? null
  const cEv = input.evidenceContext.commitmentEvent ?? null
  const targetChanceEv = buildTargetChance(input.evidenceContext)
  const budgetOverEv = buildCostOverChance(input.evidenceContext)

  const addIfAllowed = (item: AttentionItem) => {
    if (!RULE_ROLES[item.rule].includes(input.viewerRole)) return
    items.push(item)
  }

  // 1. sync_failed
  if (input.jiraSync.status === 'failed' && !input.jiraSync.isReplay) {
    addIfAllowed({
      id: 'sync_failed',
      rule: 'sync_failed',
      title: 'Jira sync failed',
      reason: input.jiraSync.label ?? 'The last Jira sync did not finish.',
      evidence: [],
      action: { label: 'Fix the connection', href: `/projects/${input.projectId}/project-manager/settings/jira` },
      canAct: input.canManage,
      waitingFor: input.canManage ? undefined : 'Waiting for the project manager',
    })
  }

  // A plan made before the project changed can't be approved, so the next step is a new check, not a review.
  const planIsStale = Boolean(input.pendingPlan) && input.staleness.inputsChanged

  // 2. plan_waiting
  if (input.pendingPlan && !planIsStale) {
    const opt = input.pendingPlan.optionPayload
    const parts: string[] = []
    if (opt && opt.onTimeBefore !== null && opt.onTimeAfter !== null) {
      const targetStr = fEv?.payload.targetDate ? ` for ${formatDay(fEv.payload.targetDate)}` : ''
      parts.push(`${formatPercent(opt.onTimeBefore)} \u2192 ${formatPercent(opt.onTimeAfter)}${targetStr}.`)
    }
    if (opt && input.hasHourlyRates) {
      parts.push(`${formatPlanCostDelta(opt.costDelta)}.`)
    } else if (opt && !input.hasHourlyRates) {
      parts.push('Cost not known: no hourly rates set.')
    }
    if (typeof input.pendingPlan.supportingCount === 'number' && input.pendingPlan.supportingCount > 0) {
      parts.push(
        `${input.pendingPlan.supportingCount} check${input.pendingPlan.supportingCount === 1 ? '' : 's'} support it.`,
      )
    }

    const planEvidence: Evidence[] = []
    if (opt) {
      planEvidence.push(buildPlanChanceAfter(input.evidenceContext, opt, input.pendingPlan.createdAt))
      planEvidence.push(buildPlanCostChange(input.evidenceContext, opt, input.pendingPlan.createdAt))
    } else {
      planEvidence.push(targetChanceEv)
    }

    addIfAllowed({
      id: `plan_waiting:${input.pendingPlan.id}`,
      rule: 'plan_waiting',
      title: input.pendingPlan.title,
      reason: parts.join(' ') || 'A recommended plan is waiting for review.',
      objections: input.pendingPlan.objections ?? [],
      evidence: planEvidence,
      action: { label: 'Review plan', href: hrefs.plan },
      canAct: input.canManage,
      waitingFor: input.canManage ? undefined : 'Waiting for the project manager',
      dueDate: fEv?.payload.targetDate ?? null,
    })
  }

  // 3. date_at_risk (only when no plan is waiting)
  const targetBand =
    targetChanceEv.known && typeof targetChanceEv.value === 'number'
      ? classifyRiskBand(targetChanceEv.value)
      : null
  if (targetBand === 'at_risk' && !input.pendingPlan) {
    const targetDay = fEv?.payload.targetDate ? formatDay(fEv.payload.targetDate) : 'The promised date'
    addIfAllowed({
      id: 'date_at_risk',
      rule: 'date_at_risk',
      title: `${targetDay} is at risk`,
      reason: targetChanceEv.known
        ? `${targetChanceEv.display} chance of finishing on time (below 70%).`
        : 'Delivery date is in the at-risk band.',
      evidence: [targetChanceEv],
      action: { label: 'See options', href: hrefs.plan },
      canAct: input.canManage,
      waitingFor: input.canManage ? undefined : 'Waiting for the project manager',
      dueDate: fEv?.payload.targetDate ?? null,
    })
  }

  // 4. promise_at_risk
  const atRiskPromises = (cEv?.payload.commitments ?? [])
    .filter((c) => classifyRiskBand(c.onTimeProbability) === 'at_risk')
    .sort((a, b) => a.committedDate.localeCompare(b.committedDate) || a.id.localeCompare(b.id))
  if (atRiskPromises.length > 0) {
    const soonest = atRiskPromises[0]
    addIfAllowed({
      id: 'promise_at_risk',
      rule: 'promise_at_risk',
      title:
        atRiskPromises.length === 1
          ? `1 promise is at risk (${soonest.committedTo})`
          : `${atRiskPromises.length} promises are at risk`,
      reason:
        atRiskPromises.length === 1
          ? `${soonest.title} due ${formatDay(soonest.committedDate)} has a ${formatPercent(soonest.onTimeProbability)} chance.`
          : `Soonest: ${soonest.title} for ${soonest.committedTo} on ${formatDay(soonest.committedDate)} (${formatPercent(soonest.onTimeProbability)}).`,
      evidence: atRiskPromises.map((c) => buildPromiseChance(input.evidenceContext, c)),
      action: {
        label: atRiskPromises.length === 1 ? 'See the promise' : 'See the promises',
        href: `/projects/${input.projectId}/sales`,
      },
      canAct: true,
      dueDate: soonest.committedDate,
    })
  }

  // 5. over_budget
  if (
    budgetOverEv.known &&
    typeof budgetOverEv.value === 'number' &&
    budgetOverEv.value >= OVER_BUDGET_ALERT_THRESHOLD
  ) {
    addIfAllowed({
      id: 'over_budget',
      rule: 'over_budget',
      title: `Budget overrun risk (${budgetOverEv.display})`,
      reason: `${budgetOverEv.display} chance of going over budget (alert starts at ${Math.round(OVER_BUDGET_ALERT_THRESHOLD * 100)}%).`,
      evidence: [budgetOverEv],
      action: { label: 'See the cost', href: hrefs.finance },
      canAct: true,
    })
  }

  // 6. my_work_changed (developer tickets moved in last 7 days)
  if (input.recentWorkChanged) {
    const ageMs = now.getTime() - new Date(input.recentWorkChanged.createdAt).getTime()
    if (ageMs <= SEVEN_DAYS_MS) {
      const mine = input.recentWorkChanged.payload.byDeveloper.find(
        (d) => d.userId === input.viewerUserId && d.issues.length > 0,
      )
      if (mine) {
        addIfAllowed({
          id: `my_work_changed:${input.recentWorkChanged.id}`,
          rule: 'my_work_changed',
          title: `${mine.issues.length} of your ticket${mine.issues.length === 1 ? '' : 's'} moved`,
          reason: input.recentWorkChanged.payload.summary,
          evidence: [],
          action: { label: 'See what moved', href: `/projects/${input.projectId}/developer#changed-for-you` },
          canAct: true,
        })
      }
    }
  }

  // 7. urgent_unassigned
  if (input.unassignedCriticalCount > 0) {
    const n = input.unassignedCriticalCount
    addIfAllowed({
      id: 'urgent_unassigned',
      rule: 'urgent_unassigned',
      title:
        n === 1 ? '1 critical ticket has no owner' : `${n} critical tickets have no owner`,
      reason: 'Open critical tickets without an assignee can stall delivery.',
      evidence: [buildUrgentUnassigned(input.projectId, n, now.toISOString())],
      action: { label: n === 1 ? 'Assign it' : 'Assign them', href: `${hrefs.tickets}?priority=CRITICAL&assignee=unassigned&status=OPEN` },
      canAct: input.canEditTickets ?? input.canManage,
      waitingFor: (input.canEditTickets ?? input.canManage) ? undefined : 'Waiting for the project manager',
      dueDate: input.unassignedCriticalSoonestDue ?? null,
    })
  }

  // 8. forecast_old
  if (input.staleness.isStale && fEv) {
    addIfAllowed({
      id: 'forecast_old',
      rule: 'forecast_old',
      title: planIsStale ? 'The waiting plan is out of date' : 'The check is out of date',
      reason:
        planIsStale && input.pendingPlan
          ? `The project changed after \u201c${input.pendingPlan.title}\u201d was suggested. Check again to get an up-to-date plan.`
          : (input.staleness.reason ?? 'Run a new check to refresh the forecast.'),
      evidence: [],
      action: { label: 'Check again', href: hrefs.plan, runsCheck: true },
      canAct: input.canManage,
      waitingFor: input.canManage ? undefined : 'Waiting for the project manager',
    })
  }

  // An out-of-date plan takes the waiting plan's place in the order, so it is never hidden behind "more".
  const rank = (item: AttentionItem) =>
    item.rule === 'forecast_old' && planIsStale ? RULE_PRIORITY.plan_waiting : RULE_PRIORITY[item.rule]

  // Deterministic ordering: rule priority -> soonest dueDate -> id
  items.sort((a, b) => {
    const p = rank(a) - rank(b)
    if (p !== 0) return p
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate)
    }
    if (a.dueDate && !b.dueDate) return -1
    if (!a.dueDate && b.dueDate) return 1
    return a.id.localeCompare(b.id)
  })

  return {
    visible: items.slice(0, 3),
    overflowCount: Math.max(0, items.length - 3),
    allItems: items,
    executiveNotice: null,
  }
}
