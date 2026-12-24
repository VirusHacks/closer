import type { OptionDTO } from '@/lib/forecast/service'
import { formatMoney, formatPercent, roundMoney, roundProb } from '../constants'
import type { NetworkEventDraft, OptionKind } from '../events'
import type { AgentRunContext, CandidateIssue } from './types'

const LOWEST_PRIORITY_ORDER: Record<CandidateIssue['priority'], number> = {
  LOW: 0,
  MEDIUM: 1,
  HIGH: 2,
  CRITICAL: 3,
}

/**
 * Deterministic selection of the N lowest-priority open issues:
 * priority LOW -> MEDIUM -> HIGH -> CRITICAL, then newest createdAt first, then highest number first.
 */
export function selectLowestPriorityIssues(
  openIssues: CandidateIssue[],
  count: number
): CandidateIssue[] {
  if (count <= 0) return []
  const sorted = [...openIssues].sort((a, b) => {
    const priDiff =
      (LOWEST_PRIORITY_ORDER[a.priority] ?? 1) - (LOWEST_PRIORITY_ORDER[b.priority] ?? 1)
    if (priDiff !== 0) return priDiff
    const timeDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    if (timeDiff !== 0) return timeDiff
    return b.number - a.number
  })
  return sorted.slice(0, count)
}

function classifyOption(
  option: OptionDTO,
  ctx: AgentRunContext
): {
  kind: OptionKind
  isRiskCheck: boolean
  parameters: {
    cutItems?: number
    addPeople?: number
    weeklyCostPerPerson?: number
    overtimeShare?: number
    overtimeWeeks?: number
    changeOrderRevenue?: number
  }
} {
  if (option.id.startsWith('risk-')) {
    return { kind: 'RISK_CHECK', isRiskCheck: true, parameters: {} }
  }
  if (option.id === 'cut-to-target') {
    const match = option.name.match(/Move (\d+)/i)
    const fallback = ctx.forecast.target
      ? Math.max(0, ctx.forecast.remainingItems - ctx.forecast.target.itemsLikelyDoneByTarget)
      : 0
    const cutItems = match ? Number(match[1]) : fallback
    return { kind: 'REDUCE_SCOPE', isRiskCheck: false, parameters: { cutItems } }
  }
  if (option.id === 'add-person') {
    return {
      kind: 'ADD_PEOPLE',
      isRiskCheck: false,
      parameters: {
        addPeople: 1,
        weeklyCostPerPerson: roundMoney(ctx.weeklyCostPerPerson),
      },
    }
  }
  if (option.id === 'overtime') {
    return {
      kind: 'OVERTIME',
      isRiskCheck: false,
      parameters: { overtimeShare: 0.2, overtimeWeeks: 3 },
    }
  }
  if (option.id === 'change-order') {
    const match = option.name.match(/\$([\d,]+)/)
    const rev = match ? Number(match[1].replace(/,/g, '')) : 0
    return {
      kind: 'CHANGE_ORDER',
      isRiskCheck: false,
      parameters: { changeOrderRevenue: rev },
    }
  }
  return { kind: 'REDUCE_SCOPE', isRiskCheck: false, parameters: {} }
}

export function runOptionsAgent(
  ctx: AgentRunContext,
  causedByKey: string
): NetworkEventDraft<'OPTION_PROPOSED'>[] {
  const { comparison, forecast } = ctx
  if (!comparison || comparison.options.length === 0) return []

  const actionable = comparison.options.filter((o) => !o.id.startsWith('risk-')).slice(0, 3)
  const riskChecks = comparison.options.filter((o) => o.id.startsWith('risk-')).slice(0, 1)
  const selected = [...actionable, ...riskChecks]

  const resourceHints = ctx.resourceRecommendations.slice(0, 3).map((rec) => ({
    title: rec.title,
    type: rec.type,
    confidence: Math.round(Math.min(1, Math.max(0, rec.impact.overallScore / 100)) * 100) / 100,
  }))

  const baselineOnTime =
    comparison.baseline.onTimeProbability !== null
      ? roundProb(comparison.baseline.onTimeProbability)
      : forecast.target
        ? roundProb(forecast.target.onTimeProbability)
        : null

  return selected.map((opt) => {
    const { kind, isRiskCheck, parameters } = classifyOption(opt, ctx)
    const onTimeAfter =
      opt.onTimeProbability !== null ? roundProb(opt.onTimeProbability) : null
    const onTimeDelta =
      opt.vsBaseline?.onTimeProbabilityDelta != null
        ? roundProb(opt.vsBaseline.onTimeProbabilityDelta)
        : onTimeAfter !== null && baselineOnTime !== null
          ? roundProb(onTimeAfter - baselineOnTime)
          : null

    const costDelta = roundMoney(opt.vsBaseline?.p85CostDelta ?? 0)
    const marginDelta =
      opt.vsBaseline?.p85MarginDelta != null ? roundMoney(opt.vsBaseline.p85MarginDelta) : null
    const p85DaysDelta = Math.round(opt.vsBaseline?.p85DaysLater ?? 0)
    const overBudgetProb =
      opt.money.overBudgetProbability !== null
        ? roundProb(opt.money.overBudgetProbability)
        : null

    const chosenIssues =
      kind === 'REDUCE_SCOPE' && parameters.cutItems
        ? selectLowestPriorityIssues(ctx.openIssues, parameters.cutItems)
        : []

    const oddsPart = onTimeAfter !== null ? `${formatPercent(onTimeAfter)} on time` : null
    const moneyPart =
      marginDelta !== null
        ? `${marginDelta >= 0 ? '+' : ''}${formatMoney(marginDelta, { compact: true })} margin`
        : costDelta > 0
          ? `saves ${formatMoney(costDelta, { compact: true })}`
          : costDelta < 0
            ? `costs ${formatMoney(-costDelta, { compact: true })} more`
            : null

    const titleDetails = [oddsPart, moneyPart].filter(Boolean).join(', ')
    const title = titleDetails ? `${opt.name} (${titleDetails})` : opt.name

    return {
      key: `options:${opt.id}`,
      causedByKey,
      type: 'OPTION_PROPOSED',
      source: 'OPTIONS',
      audience: ['PROJECT_MANAGER', 'FINANCE', 'EXECUTIVE'],
      title,
      payload: {
        optionId: opt.id,
        name: opt.name,
        summary: opt.summary,
        kind,
        recommended: !isRiskCheck && opt.id === comparison.bestOptionId,
        isRiskCheck,
        onTimeBefore: baselineOnTime,
        onTimeAfter,
        onTimeDelta,
        safeDateBefore: comparison.baseline.dates.p85,
        safeDateAfter: opt.dates.p85,
        p85DaysDelta,
        costDelta,
        marginDelta,
        totalCostP85: roundMoney(opt.money.totalCost.p85),
        overBudgetProbability: overBudgetProb,
        parameters,
        targetIssueIds: chosenIssues.length > 0 ? chosenIssues.map((i) => i.id) : undefined,
        targetIssuesPreview:
          chosenIssues.length > 0
            ? chosenIssues.map((i) => ({
                id: i.id,
                number: i.number,
                title: i.title,
                priority: i.priority,
                assigneeName: i.assigneeName,
              }))
            : undefined,
        assumptions: opt.assumptions,
        resourceHints: !isRiskCheck && resourceHints.length > 0 ? resourceHints : undefined,
      },
    }
  })
}
