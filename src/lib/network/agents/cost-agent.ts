import {
  formatMoney,
  formatPercent,
  OVER_BUDGET_ALERT_THRESHOLD,
  roundMoney,
  roundProb,
} from '../constants'
import type { NetworkEventDraft } from '../events'
import type { AgentRunContext } from './types'

export function runCostAgent(
  ctx: AgentRunContext,
  causedByKey: string,
  optionDrafts: NetworkEventDraft<'OPTION_PROPOSED'>[]
): NetworkEventDraft<'COST_ASSESSED'>[] {
  const { money } = ctx.forecast
  const overBudgetProbability =
    money.overBudgetProbability !== null ? roundProb(money.overBudgetProbability) : null
  const marginP85 = money.margin ? roundMoney(money.margin.p85) : null

  const options = optionDrafts.map((d) => ({
    optionId: d.payload.optionId,
    name: d.payload.name,
    isRiskCheck: d.payload.isRiskCheck,
    costDelta: d.payload.costDelta,
    marginDelta: d.payload.marginDelta,
    totalCostP85: d.payload.totalCostP85,
    overBudgetProbability: d.payload.overBudgetProbability,
  }))

  const alerts: string[] = []
  if (money.budget !== null && overBudgetProbability !== null && overBudgetProbability >= OVER_BUDGET_ALERT_THRESHOLD) {
    alerts.push(
      `${formatPercent(overBudgetProbability)} chance of exceeding the ${formatMoney(money.budget)} budget (P85 cost ${formatMoney(money.totalCost.p85, { compact: true })})`
    )
  }
  if (money.margin && money.margin.p85 < 0) {
    alerts.push(
      `Fixed-price margin is projected negative at P85 (${formatMoney(money.margin.p85, { compact: true })})`
    )
  }
  if (money.weeklyRunRate <= 0) {
    alerts.push('No hourly rates configured in Resource Planning; cost model is at $0/wk')
  }

  const bestSavings = options
    .filter((o) => !o.isRiskCheck && o.costDelta > 0)
    .sort((a, b) => b.costDelta - a.costDelta)[0]

  let title: string
  if (money.budget !== null && overBudgetProbability !== null) {
    const base = `Budget ${formatMoney(money.budget)}: ${formatPercent(overBudgetProbability)} chance of overrun`
    title = bestSavings
      ? `${base}; top option saves ${formatMoney(bestSavings.costDelta, { compact: true })}`
      : base
  } else if (money.margin) {
    title = `Projected P85 margin ${formatMoney(money.margin.p85, { compact: true })} (P85 cost ${formatMoney(money.totalCost.p85, { compact: true })})`
  } else {
    title = `Projected P85 cost ${formatMoney(money.totalCost.p85, { compact: true })} at ${formatMoney(money.weeklyRunRate)}/wk`
  }

  return [
    {
      key: 'cost:assessed',
      causedByKey,
      type: 'COST_ASSESSED',
      source: 'COST',
      audience: ['FINANCE', 'PROJECT_MANAGER', 'EXECUTIVE'],
      title,
      payload: {
        budget: money.budget ?? null,
        costToDate: roundMoney(money.costToDate),
        totalCostP50: roundMoney(money.totalCost.p50),
        totalCostP85: roundMoney(money.totalCost.p85),
        overBudgetProbability,
        weeklyRunRate: roundMoney(money.weeklyRunRate),
        contractValue: money.revenue ?? null,
        contractType: money.revenue ? 'FIXED_PRICE' : 'INTERNAL',
        marginP85,
        options,
        alerts,
      },
    },
  ]
}
