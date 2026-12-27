import {
  formatDay,
  formatMoney,
  formatPercent,
  OVER_BUDGET_ALERT_THRESHOLD,
} from '@/lib/network/constants'
import type {
  NetworkPayloadMap,
  StoredNetworkEvent,
} from '@/lib/network/events'
import {
  isForecastTuned,
  p85DateLabel,
  tuningLimitNote,
  tuningNextStep,
} from './tuning'
import type { Evidence, EvidenceInput, KnownEvidence, MetricId, UnknownEvidence } from './types'

export interface ProjectHrefSet {
  tickets: string
  finishedWork: string
  settings: string
  budgetSettings: string
  team: string
  plan: string
  qa: string
  finance: string
}

export function projectHrefs(projectId: string): ProjectHrefSet {
  const base = `/projects/${projectId}`
  return {
    tickets: `${base}/project-manager/issues`,
    finishedWork: `${base}/project-manager/issues?status=DONE`,
    settings: `${base}/project-manager/settings/contract`,
    budgetSettings: `${base}/project-manager/settings/contract`,
    team: `${base}/project-manager/team`,
    plan: `${base}/project-manager/plan`,
    qa: `${base}/qa-tester`,
    finance: `${base}/finance`,
  }
}

export interface EvidenceContext {
  projectId: string
  forecastEvent?: StoredNetworkEvent<'FORECAST_UPDATED'> | null
  costEvent?: StoredNetworkEvent<'COST_ASSESSED'> | null
  commitmentEvent?: StoredNetworkEvent<'COMMITMENT_ASSESSED'> | null
}

function hasRates(
  forecast?: NetworkPayloadMap['FORECAST_UPDATED'] | null,
  cost?: NetworkPayloadMap['COST_ASSESSED'] | null,
): boolean {
  if (forecast?.economicsSources?.weeklyTeamCost === 'none') return false
  const weekly = cost?.weeklyRunRate ?? forecast?.weeklyRunRate ?? 0
  return weekly > 0
}

function baseForecastLimits(payload: NetworkPayloadMap['FORECAST_UPDATED']): string[] {
  const limits: string[] = []
  const tuned = isForecastTuned(payload.calibrationApplied)

  if (payload.calibrationApplied === undefined) {
    limits.push('This check was made before we recorded tuning details, so it is treated as not tuned yet.')
  }
  limits.push(tuningLimitNote(tuned, payload.calibrationObservations))
  const nextStep = tuningNextStep(tuned)
  if (nextStep) limits.push(nextStep)

  if (payload.scopeGrowthModelled === true) {
    limits.push('Assumes the team stays the same size and recent ticket arrival rate continues.')
  } else {
    limits.push('Assumes the team stays the same size and no new work is added.')
  }

  if (typeof payload.backfilledShare === 'number' && payload.backfilledShare > 0.25) {
    limits.push(
      `${Math.round(payload.backfilledShare * 100)}% of finished-ticket dates were approximated because full status history was missing.`,
    )
  }

  if (payload.warnings && payload.warnings.length > 0) {
    for (const w of payload.warnings) {
      if (!limits.includes(w)) limits.push(w)
    }
  }

  return limits
}

function runsPhrase(runs?: number): string {
  return runs ? `${runs.toLocaleString('en-US')} simulations` : 'simulations'
}

function eventSource(ev: StoredNetworkEvent<any>) {
  return {
    eventId: ev.id,
    chainId: ev.chainId,
    inputsHash: ev.inputsHash,
  }
}

function makeUnknown(
  id: MetricId,
  label: string,
  meaning: string,
  reason: string,
  fix?: { label: string; href: string },
): UnknownEvidence {
  return { id, label, meaning, known: false, reason, fix }
}

// ---------------------------------------------------------------------------
// 1. target.chance
// ---------------------------------------------------------------------------
export function buildTargetChance(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const label = p?.targetDate ? `Chance of making ${formatDay(p.targetDate)}` : 'Chance of making promised date'
  const meaning = 'Share of simulated futures that finish all remaining work by the promised date.'

  if (!ev || !p) {
    return makeUnknown('target.chance', label, meaning, 'No check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }
  if (p.status === 'INSUFFICIENT_DATA') {
    return makeUnknown(
      'target.chance',
      label,
      meaning,
      'Not enough finished tickets over 2 or more weeks to forecast yet.',
    )
  }
  if (!p.targetDate || p.onTimeProbability === null) {
    return makeUnknown('target.chance', label, meaning, 'No promised date is set for this project.', {
      label: 'Add a promised date',
      href: hrefs.settings,
    })
  }

  const display = formatPercent(p.onTimeProbability)
  const inputs: EvidenceInput[] = [
    { label: 'Tickets left', display: String(p.remainingItems), href: hrefs.tickets },
    {
      label: `Finished per week, last ${p.historyWeeks} weeks`,
      display: p.inputsSummary.weeklyThroughput.join(', '),
      href: hrefs.finishedWork,
    },
    {
      label: 'Promised date',
      display: `${formatDay(p.targetDate, { year: true })}, entered by your team`,
      href: hrefs.settings,
    },
  ]

  return {
    id: 'target.chance',
    label,
    meaning: `In ${runsPhrase(p.runs)} of the work left, ${display} finished by ${formatDay(p.targetDate)}.`,
    known: true,
    kind: 'forecast',
    value: p.onTimeProbability,
    display,
    inputs,
    method: `Simulated remaining work by drawing real weeks from this team\u2019s past ${p.historyWeeks}-week completion history.`,
    asOf: ev.createdAt,
    limits: baseForecastLimits(p),
    source: eventSource(ev),
  }
}

// ---------------------------------------------------------------------------
// 2. date.safe
// ---------------------------------------------------------------------------
export function buildDateSafe(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const tuned = isForecastTuned(p?.calibrationApplied)
  const label = p85DateLabel(tuned)
  const meaning = tuned
    ? 'Date by which 85% of calibrated simulated futures finish the remaining work.'
    : 'Date by which 85% of untuned simulated futures finish the remaining work.'

  if (!ev || !p) {
    return makeUnknown('date.safe', label, meaning, 'No check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }
  if (p.status === 'INSUFFICIENT_DATA') {
    return makeUnknown(
      'date.safe',
      label,
      meaning,
      'Not enough finished tickets over 2 or more weeks to forecast yet.',
    )
  }

  return {
    id: 'date.safe',
    label,
    meaning,
    known: true,
    kind: 'forecast',
    value: p.p85Date,
    display: formatDay(p.p85Date),
    inputs: [
      { label: 'Tickets left', display: String(p.remainingItems), href: hrefs.tickets },
      {
        label: `Finished per week, last ${p.historyWeeks} weeks`,
        display: p.inputsSummary.weeklyThroughput.join(', '),
        href: hrefs.finishedWork,
      },
    ],
    method: `85th percentile completion date across ${runsPhrase(p.runs)} drawn from real weekly pace.`,
    asOf: ev.createdAt,
    limits: baseForecastLimits(p),
    source: eventSource(ev),
  }
}

// ---------------------------------------------------------------------------
// 3. date.even
// ---------------------------------------------------------------------------
export function buildDateEven(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const label = '50/50 date'
  const meaning = 'Half of simulated futures finish by this date, and half finish later.'

  if (!ev || !p) {
    return makeUnknown('date.even', label, meaning, 'No check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }
  if (p.status === 'INSUFFICIENT_DATA') {
    return makeUnknown(
      'date.even',
      label,
      meaning,
      'Not enough finished tickets over 2 or more weeks to forecast yet.',
    )
  }

  return {
    id: 'date.even',
    label,
    meaning,
    known: true,
    kind: 'forecast',
    value: p.p50Date,
    display: formatDay(p.p50Date),
    inputs: [
      { label: 'Tickets left', display: String(p.remainingItems), href: hrefs.tickets },
      {
        label: `Finished per week, last ${p.historyWeeks} weeks`,
        display: p.inputsSummary.weeklyThroughput.join(', '),
        href: hrefs.finishedWork,
      },
    ],
    method: `Median (50th percentile) completion date across ${runsPhrase(p.runs)}.`,
    asOf: ev.createdAt,
    limits: baseForecastLimits(p),
    source: eventSource(ev),
  }
}

// ---------------------------------------------------------------------------
// 4. work.left
// ---------------------------------------------------------------------------
export function buildWorkLeft(
  ctx: EvidenceContext,
  override?: { count: number; asOf: string },
): KnownEvidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const count = override?.count ?? ev?.payload.remainingItems ?? 0
  const asOf = override?.asOf ?? ev?.createdAt ?? new Date().toISOString()

  return {
    id: 'work.left',
    label: 'Tickets left',
    meaning: 'Open non-archived tickets in the current release (excluding tickets deferred to Next release).',
    known: true,
    kind: 'measured',
    value: count,
    display: String(count),
    inputs: [
      {
        label: 'Current tickets',
        display: `${count} open`,
        href: hrefs.tickets,
      },
    ],
    method: 'Counted directly from non-archived project tickets whose status is not Done.',
    asOf,
    limits: ['Tickets added or moved in Jira only appear after the next sync.'],
    source: ev ? eventSource(ev) : { table: 'Issue' },
  }
}

// ---------------------------------------------------------------------------
// 5. work.pace
// ---------------------------------------------------------------------------
export function buildWorkPace(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const label = 'Finished per week'
  const meaning = 'Average tickets moved to Done each week over the recent history window.'

  if (!ev || !p) {
    return makeUnknown('work.pace', label, meaning, 'No check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }
  const totalFinished = p.inputsSummary.weeklyThroughput.reduce((a, b) => a + b, 0)
  if (p.weeklyMean <= 0 || totalFinished <= 0) {
    return makeUnknown(
      'work.pace',
      label,
      meaning,
      `No tickets were moved to Done in the last ${p.historyWeeks} weeks.`,
      { label: 'See tickets', href: hrefs.tickets },
    )
  }

  return {
    id: 'work.pace',
    label,
    meaning,
    known: true,
    kind: 'measured',
    value: p.weeklyMean,
    display: `${p.weeklyMean.toFixed(1)}/wk`,
    inputs: [
      {
        label: `Weekly counts (${p.historyWeeks} weeks)`,
        display: p.inputsSummary.weeklyThroughput.join(', '),
        href: hrefs.finishedWork,
      },
    ],
    method: `Total tickets moved to Done in the last ${p.historyWeeks} weeks divided by ${p.historyWeeks}.`,
    asOf: ev.createdAt,
    limits:
      typeof p.backfilledShare === 'number' && p.backfilledShare > 0
        ? [
            `${Math.round(p.backfilledShare * 100)}% of completion timestamps were approximated from backfilled history.`,
          ]
        : ['Counts tickets equally regardless of ticket size.'],
    source: eventSource(ev),
  }
}

// ---------------------------------------------------------------------------
// 6. cost.overChance
// ---------------------------------------------------------------------------
export function buildCostOverChance(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const costEv = ctx.costEvent
  const c = costEv?.payload
  const label = 'Chance of going over budget'
  const meaning = `Share of simulated futures whose total cost exceeds the project budget. Under ${Math.round(OVER_BUDGET_ALERT_THRESHOLD * 100)}% is On track.`

  if (!ev && !costEv) {
    return makeUnknown('cost.overChance', label, meaning, 'No check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }

  const budget = c?.budget ?? p?.budget ?? null
  if (budget === null || budget <= 0) {
    return makeUnknown('cost.overChance', label, meaning, 'No budget is set for this project.', {
      label: 'Set a budget',
      href: hrefs.budgetSettings,
    })
  }
  if (!hasRates(p, c)) {
    return makeUnknown(
      'cost.overChance',
      label,
      meaning,
      'No hourly rates are entered for team members.',
      { label: 'Add hourly rates', href: hrefs.team },
    )
  }

  const prob = c?.overBudgetProbability ?? p?.overBudgetProbability ?? null
  if (prob === null || p?.status === 'INSUFFICIENT_DATA') {
    return makeUnknown(
      'cost.overChance',
      label,
      meaning,
      'Not enough finished work history to simulate total cost yet.',
    )
  }

  const weeklyRate = c?.weeklyRunRate ?? p?.weeklyRunRate ?? 0
  const sourceEv = costEv ?? ev!

  return {
    id: 'cost.overChance',
    label,
    meaning,
    known: true,
    kind: 'forecast',
    value: prob,
    display: formatPercent(prob),
    inputs: [
      { label: 'Budget', display: formatMoney(budget), href: hrefs.budgetSettings },
      { label: 'Weekly team cost', display: `${formatMoney(weeklyRate)}/wk`, href: hrefs.team },
      ...(c
        ? [{ label: 'Cost so far (estimated)', display: formatMoney(c.costToDate), href: hrefs.finance }]
        : []),
    ],
    method: `Compares each simulated total cost (cost so far plus remaining weeks × weekly team cost) against the ${formatMoney(budget)} budget.`,
    asOf: sourceEv.createdAt,
    limits: [
      'Costs come from entered hourly rates and approved expenses, not payroll or invoices.',
      ...(p ? baseForecastLimits(p) : []),
    ],
    source: eventSource(sourceEv),
  }
}

// ---------------------------------------------------------------------------
// 7. cost.p85
// ---------------------------------------------------------------------------
export function buildCostP85(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const costEv = ctx.costEvent
  const c = costEv?.payload
  const label = 'Cost we\u2019d plan for'
  const meaning = '85% of simulated outcomes finish at or below this total cost. About 15% of outcomes cost more.'

  if (!ev && !costEv) {
    return makeUnknown('cost.p85', label, meaning, 'No check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }
  if (!hasRates(p, c)) {
    return makeUnknown('cost.p85', label, meaning, 'No hourly rates are entered for team members.', {
      label: 'Add hourly rates',
      href: hrefs.team,
    })
  }
  if (p?.status === 'INSUFFICIENT_DATA') {
    return makeUnknown('cost.p85', label, meaning, 'Not enough finished work history to simulate cost yet.')
  }

  const totalP85 = c?.totalCostP85 ?? p?.totalCostP85 ?? 0
  const weeklyRate = c?.weeklyRunRate ?? p?.weeklyRunRate ?? 0
  const sourceEv = costEv ?? ev!

  return {
    id: 'cost.p85',
    label,
    meaning,
    known: true,
    kind: 'forecast',
    value: totalP85,
    display: formatMoney(totalP85, { compact: true }),
    inputs: [
      { label: 'Weekly team cost', display: `${formatMoney(weeklyRate)}/wk`, href: hrefs.team },
      ...(c ? [{ label: 'Cost so far (estimated)', display: formatMoney(c.costToDate), href: hrefs.finance }] : []),
    ],
    method: '85th percentile total cost across the simulated completion weeks. This is not a hard maximum.',
    asOf: sourceEv.createdAt,
    limits: [
      'About 15% of simulated outcomes cost more than this figure.',
      'Uses entered hourly rates rather than payroll or invoices.',
    ],
    source: eventSource(sourceEv),
  }
}

// ---------------------------------------------------------------------------
// 8. cost.p50
// ---------------------------------------------------------------------------
export function buildCostP50(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const costEv = ctx.costEvent
  const c = costEv?.payload
  const label = '50/50 cost'
  const meaning = 'Half of simulated outcomes cost less than this, and half cost more.'

  if (!ev && !costEv) {
    return makeUnknown('cost.p50', label, meaning, 'No check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }
  if (!hasRates(p, c)) {
    return makeUnknown('cost.p50', label, meaning, 'No hourly rates are entered for team members.', {
      label: 'Add hourly rates',
      href: hrefs.team,
    })
  }
  if (p?.status === 'INSUFFICIENT_DATA') {
    return makeUnknown('cost.p50', label, meaning, 'Not enough finished work history to simulate cost yet.')
  }

  const totalP50 = c?.totalCostP50 ?? p?.totalCostP50 ?? 0
  const weeklyRate = c?.weeklyRunRate ?? p?.weeklyRunRate ?? 0
  const sourceEv = costEv ?? ev!

  return {
    id: 'cost.p50',
    label,
    meaning,
    known: true,
    kind: 'forecast',
    value: totalP50,
    display: formatMoney(totalP50, { compact: true }),
    inputs: [
      { label: 'Weekly team cost', display: `${formatMoney(weeklyRate)}/wk`, href: hrefs.team },
    ],
    method: 'Median (50th percentile) total cost across simulated futures.',
    asOf: sourceEv.createdAt,
    limits: ['Uses entered hourly rates and approved expenses, not payroll.'],
    source: eventSource(sourceEv),
  }
}

// ---------------------------------------------------------------------------
// 9. cost.weekly
// ---------------------------------------------------------------------------
export function buildCostWeekly(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const costEv = ctx.costEvent
  const c = costEv?.payload
  const label = 'Weekly team cost'
  const meaning = 'Sum of each team member\u2019s entered hourly rate times their weekly hours.'

  if (!ev && !costEv) {
    return makeUnknown('cost.weekly', label, meaning, 'No check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }
  if (!hasRates(p, c)) {
    return makeUnknown('cost.weekly', label, meaning, 'No hourly rates are entered for team members.', {
      label: 'Add hourly rates',
      href: hrefs.team,
    })
  }

  const weekly = c?.weeklyRunRate ?? p?.weeklyRunRate ?? 0
  const sourceEv = costEv ?? ev!

  return {
    id: 'cost.weekly',
    label,
    meaning,
    known: true,
    kind: 'entered',
    value: weekly,
    display: formatMoney(weekly),
    inputs: [
      {
        label: 'Team hourly rates and hours',
        display: `${formatMoney(weekly)} per week`,
        href: hrefs.team,
      },
    ],
    method: 'Sum of hourly rate × weekly hours from ResourceAllocation entries.',
    asOf: sourceEv.createdAt,
    limits: ['Only reflects team members who have an hourly rate entered.'],
    source: eventSource(sourceEv),
  }
}

// ---------------------------------------------------------------------------
// 10. cost.toDate
// ---------------------------------------------------------------------------
export function buildCostToDate(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const p = ev?.payload
  const costEv = ctx.costEvent
  const c = costEv?.payload
  const label = 'Cost so far (estimated)'
  const meaning = 'Estimated spend to date: weekly team cost times elapsed weeks since budget start (or project start), plus approved expenses.'

  if (!costEv || !c) {
    return makeUnknown('cost.toDate', label, meaning, 'No cost check has been run yet.', {
      label: 'Run a check',
      href: hrefs.plan,
    })
  }
  if (!hasRates(p, c)) {
    return makeUnknown('cost.toDate', label, meaning, 'No hourly rates are entered for team members.', {
      label: 'Add hourly rates',
      href: hrefs.team,
    })
  }

  return {
    id: 'cost.toDate',
    label,
    meaning,
    known: true,
    kind: 'estimate',
    value: c.costToDate,
    display: formatMoney(c.costToDate, { compact: true }),
    inputs: [
      { label: 'Weekly team cost', display: `${formatMoney(c.weeklyRunRate)}/wk`, href: hrefs.team },
      ...(p?.economicsSources?.costToDate
        ? [{ label: 'Calculation basis', display: p.economicsSources.costToDate }]
        : []),
    ],
    method: 'Assumes the current weekly team cost applied steadily from the budget start date (or project creation) plus approved expenses.',
    asOf: costEv.createdAt,
    limits: [
      'Estimated from weekly team cost and elapsed time, not actual timesheets or payroll.',
      'Changes in team size earlier in the project are not tracked historically.',
    ],
    source: eventSource(costEv),
  }
}

// ---------------------------------------------------------------------------
// 11. cost.budget
// ---------------------------------------------------------------------------
export function buildCostBudget(ctx: EvidenceContext): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.forecastEvent
  const costEv = ctx.costEvent
  const budget = costEv?.payload.budget ?? ev?.payload.budget ?? null
  const label = 'Budget'
  const meaning = 'Total budget entered for this project.'

  if (budget === null || budget <= 0) {
    return makeUnknown('cost.budget', label, meaning, 'No budget is set for this project.', {
      label: 'Set a budget',
      href: hrefs.budgetSettings,
    })
  }

  const sourceEv = costEv ?? ev
  return {
    id: 'cost.budget',
    label,
    meaning,
    known: true,
    kind: 'entered',
    value: budget,
    display: formatMoney(budget),
    inputs: [
      { label: 'Project budget setting', display: formatMoney(budget), href: hrefs.budgetSettings },
    ],
    method: 'Read directly from the project\u2019s entered total budget.',
    asOf: sourceEv?.createdAt ?? new Date().toISOString(),
    limits: ['Manually entered; update in Contract and budget settings when scope or budget changes.'],
    source: sourceEv ? eventSource(sourceEv) : { table: 'Project' },
  }
}

// ---------------------------------------------------------------------------
// 12. promise.chance
// ---------------------------------------------------------------------------
export function buildPromiseChance(
  ctx: EvidenceContext,
  commitment: NetworkPayloadMap['COMMITMENT_ASSESSED']['commitments'][number],
): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const ev = ctx.commitmentEvent
  const fEv = ctx.forecastEvent
  const label = 'Chance of keeping this promise'
  const meaning = `Share of simulated futures finishing by ${formatDay(commitment.committedDate)} for ${commitment.committedTo}.`

  if (!ev || fEv?.payload.status === 'INSUFFICIENT_DATA') {
    return makeUnknown(
      'promise.chance',
      label,
      meaning,
      'Not enough finished work history to score this promise yet.',
    )
  }

  return {
    id: 'promise.chance',
    label,
    meaning,
    known: true,
    kind: 'forecast',
    value: commitment.onTimeProbability,
    display: formatPercent(commitment.onTimeProbability),
    inputs: [
      { label: 'Promise', display: `${commitment.title} (${commitment.committedTo})` },
      { label: 'Promised date', display: formatDay(commitment.committedDate, { year: true }) },
      ...(fEv
        ? [{ label: 'Tickets left', display: String(fEv.payload.remainingItems), href: hrefs.tickets }]
        : []),
    ],
    method: 'Read off the project\u2019s simulated completion probability curve at the promised date.',
    asOf: ev.createdAt,
    limits: fEv ? baseForecastLimits(fEv.payload) : ['Based on the latest stored commitment check.'],
    source: eventSource(ev),
  }
}

// ---------------------------------------------------------------------------
// 13. plan.chanceAfter
// ---------------------------------------------------------------------------
export function buildPlanChanceAfter(
  ctx: EvidenceContext,
  option: NetworkPayloadMap['OPTION_PROPOSED'],
  asOf: string,
  sourceEvent?: { id: string; chainId: string; inputsHash: string },
): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const label = 'Chance with this plan'
  const meaning = 'Simulated chance of making the promised date if this plan is applied.'

  if (option.onTimeAfter === null) {
    return makeUnknown('plan.chanceAfter', label, meaning, 'No promised date is set for this project.', {
      label: 'Add a promised date',
      href: hrefs.settings,
    })
  }

  return {
    id: 'plan.chanceAfter',
    label,
    meaning,
    known: true,
    kind: 'forecast',
    value: option.onTimeAfter,
    display: formatPercent(option.onTimeAfter),
    inputs: [
      { label: 'Plan', display: option.name },
      ...(option.onTimeBefore !== null
        ? [{ label: 'Current chance', display: formatPercent(option.onTimeBefore) }]
        : []),
      ...option.assumptions.map((a, i) => ({ label: `Assumption ${i + 1}`, display: a })),
    ],
    method: 'Re-ran the same seeded simulated futures with this plan\u2019s change applied.',
    asOf,
    limits: [
      ...option.assumptions,
      ...(ctx.forecastEvent ? baseForecastLimits(ctx.forecastEvent.payload) : []),
    ],
    source: sourceEvent
      ? { eventId: sourceEvent.id, chainId: sourceEvent.chainId, inputsHash: sourceEvent.inputsHash }
      : {},
  }
}

// ---------------------------------------------------------------------------
// 14. plan.costChange
// Positive costDelta means money SAVED; negative means COSTS MORE.
// ---------------------------------------------------------------------------
export function formatPlanCostDelta(costDelta: number): string {
  const rounded = Math.round(costDelta)
  if (rounded === 0) return 'No cost change'
  if (rounded > 0) return `Saves ${formatMoney(rounded, { compact: true })}`
  return `Costs ${formatMoney(-rounded, { compact: true })} more`
}

export function buildPlanCostChange(
  ctx: EvidenceContext,
  option: NetworkPayloadMap['OPTION_PROPOSED'],
  asOf: string,
  sourceEvent?: { id: string; chainId: string; inputsHash: string },
): Evidence {
  const hrefs = projectHrefs(ctx.projectId)
  const label = 'Cost change'
  const meaning = 'Difference in cost we\u2019d plan for (85th percentile) compared with keeping the current plan.'

  if (!hasRates(ctx.forecastEvent?.payload, ctx.costEvent?.payload)) {
    return makeUnknown(
      'plan.costChange',
      label,
      meaning,
      'No hourly rates are entered for team members.',
      { label: 'Add hourly rates', href: hrefs.team },
    )
  }

  return {
    id: 'plan.costChange',
    label,
    meaning,
    known: true,
    kind: 'forecast',
    value: option.costDelta,
    display: formatPlanCostDelta(option.costDelta),
    inputs: [
      { label: 'Plan', display: option.name },
      { label: 'Cost we\u2019d plan for after', display: formatMoney(option.totalCostP85, { compact: true }) },
    ],
    method: 'Baseline 85th-percentile cost minus this plan\u2019s 85th-percentile cost on the same seeded futures.',
    asOf,
    limits: ['Uses entered hourly rates, not payroll or invoices.', ...option.assumptions],
    source: sourceEvent
      ? { eventId: sourceEvent.id, chainId: sourceEvent.chainId, inputsHash: sourceEvent.inputsHash }
      : {},
  }
}

// ---------------------------------------------------------------------------
// 15. quality.openBugs
// ---------------------------------------------------------------------------
export function buildQualityOpenBugs(
  projectId: string,
  count: number,
  asOf: string,
): KnownEvidence {
  const hrefs = projectHrefs(projectId)
  return {
    id: 'quality.openBugs',
    label: 'Open bugs',
    meaning: 'Open non-archived bug tickets in the current release.',
    known: true,
    kind: 'measured',
    value: count,
    display: String(count),
    inputs: [{ label: 'Open bugs', display: `${count} bugs`, href: hrefs.qa }],
    method: 'Counted from non-archived tickets of type Bug whose status is not Done (excluding Next release).',
    asOf,
    limits: ['Only includes tickets typed as Bug.'],
    source: { table: 'Issue' },
  }
}

export function buildUrgentUnassigned(projectId: string, count: number, asOf: string): KnownEvidence {
  const hrefs = projectHrefs(projectId)
  return {
    id: 'work.urgentUnassigned',
    label: 'Critical tickets with no owner',
    meaning: 'Open tickets marked Critical in the current release that nobody is assigned to.',
    known: true,
    kind: 'measured',
    value: count,
    display: String(count),
    inputs: [
      {
        label: 'Critical, no owner',
        display: `${count} ticket${count === 1 ? '' : 's'}`,
        href: `${hrefs.tickets}?priority=CRITICAL&assignee=unassigned&status=OPEN`,
      },
    ],
    method: 'Counted from non-archived Critical tickets that are not Done and have no assignee (excluding Next release).',
    asOf,
    limits: ['Relies on tickets being given the right priority.'],
    source: { table: 'Issue' },
  }
}

// ---------------------------------------------------------------------------
// 16. team.finished
// ---------------------------------------------------------------------------
export function buildTeamFinished(
  projectId: string,
  finishedLast4Weeks: number | null,
  asOf: string,
): Evidence {
  const hrefs = projectHrefs(projectId)
  const label = 'Finished, last 4 weeks'
  const meaning = 'Tickets moved to Done in the last 28 days, counted from status-change records.'

  if (finishedLast4Weeks === null) {
    return makeUnknown(
      'team.finished',
      label,
      meaning,
      'No ticket status history has been recorded yet.',
      { label: 'See tickets', href: hrefs.tickets },
    )
  }

  return {
    id: 'team.finished',
    label,
    meaning,
    known: true,
    kind: 'measured',
    value: finishedLast4Weeks,
    display: String(finishedLast4Weeks),
    inputs: [{ label: 'Status changes to Done (28 days)', display: `${finishedLast4Weeks} tickets`, href: hrefs.finishedWork }],
    method: 'Counted from IssueStatusChange records transitioning to Done in the last 28 days.',
    asOf,
    limits: ['Context only — ticket counts vary widely by size and complexity.'],
    source: { table: 'IssueStatusChange' },
  }
}

// ---------------------------------------------------------------------------
// 17. team.load
// ---------------------------------------------------------------------------
export function buildTeamLoad(
  projectId: string,
  plannedHours: number | null,
  capacityHours: number | null,
  asOf: string,
): Evidence {
  const hrefs = projectHrefs(projectId)
  const label = 'Planned hours against capacity'
  const meaning = 'Entered planned weekly hours compared with entered weekly capacity.'

  if (plannedHours === null || capacityHours === null || capacityHours <= 0) {
    return makeUnknown(
      'team.load',
      label,
      meaning,
      'No planned hours or weekly capacity have been entered yet.',
      { label: 'Add hours', href: hrefs.team },
    )
  }

  const overBy = plannedHours - capacityHours
  return {
    id: 'team.load',
    label,
    meaning,
    known: true,
    kind: 'entered',
    value: `${plannedHours}/${capacityHours}`,
    display: `${Math.round(plannedHours)}h / ${Math.round(capacityHours)}h`,
    inputs: [
      { label: 'Planned hours', display: `${Math.round(plannedHours)}h`, href: hrefs.team },
      { label: 'Weekly capacity', display: `${Math.round(capacityHours)}h`, href: hrefs.team },
    ],
    method: 'Read directly from entered ResourceAllocation hours and capacity.',
    asOf,
    limits: [
      overBy > 0
        ? `Planned hours exceed entered capacity by ${Math.round(overBy)}h.`
        : 'Based on manually entered hours, not time tracking.',
    ],
    source: { table: 'ResourceAllocation' },
  }
}
