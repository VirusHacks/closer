import {
  classifyRiskBand,
  formatDay,
  formatPercent,
  RISK_DROP_THRESHOLD,
  riskBandSeverity,
  roundMoney,
  roundProb,
} from '../constants'
import { isForecastTuned, p85DateLabel } from '@/lib/evidence/tuning'
import type { NetworkEventDraft } from '../events'
import type { AgentRunContext } from './types'

export function runDeliveryAgent(ctx: AgentRunContext): NetworkEventDraft[] {
  const { forecast, previousForecast } = ctx
  const onTimeRaw = forecast.target ? forecast.target.onTimeProbability : null
  const onTimeProbability = onTimeRaw !== null ? roundProb(onTimeRaw) : null
  const riskBand = classifyRiskBand(onTimeProbability)
  const overBudgetProb =
    forecast.money.overBudgetProbability !== null
      ? roundProb(forecast.money.overBudgetProbability)
      : null
  const calibrationApplied = forecast.calibration?.applied ?? false
  const tuned = isForecastTuned(calibrationApplied)
  const p85Label = p85DateLabel(tuned).toLowerCase()

  const forecastTitle =
    forecast.target && onTimeProbability !== null
      ? tuned
        ? `${formatDay(forecast.target.date)} is ${formatPercent(onTimeProbability)} likely; ${p85Label} ${formatDay(forecast.dates.p85)}`
        : `${formatDay(forecast.target.date)} has a ${formatPercent(onTimeProbability)} chance; ${p85Label} ${formatDay(forecast.dates.p85)}`
      : `${p85DateLabel(tuned)} ${formatDay(forecast.dates.p85)} (${forecast.remainingItems} tickets left at ${forecast.history.meanPerWeek.toFixed(1)}/wk)`

  const forecastEvent: NetworkEventDraft<'FORECAST_UPDATED'> = {
    key: 'delivery:forecast',
    type: 'FORECAST_UPDATED',
    source: 'DELIVERY',
    audience: ['PROJECT_MANAGER', 'EXECUTIVE', 'FINANCE', 'SALES', 'DEVELOPER'],
    title: forecastTitle,
    payload: {
      scopeLabel: forecast.scope.label,
      remainingItems: forecast.remainingItems,
      weeklyMean: Math.round(forecast.history.meanPerWeek * 10) / 10,
      historyWeeks: forecast.history.weeks,
      status: forecast.status,
      targetDate: forecast.target?.date ?? null,
      onTimeProbability,
      p50Date: forecast.dates.p50,
      p85Date: forecast.dates.p85,
      p95Date: forecast.dates.p95,
      riskBand,
      budget: forecast.money.budget ?? null,
      overBudgetProbability: overBudgetProb,
      totalCostP50: roundMoney(forecast.money.totalCost.p50),
      totalCostP85: roundMoney(forecast.money.totalCost.p85),
      weeklyRunRate: roundMoney(forecast.money.weeklyRunRate),
      contractValue: forecast.money.revenue ?? null,
      marginP85: forecast.money.margin ? roundMoney(forecast.money.margin.p85) : null,
      contractType: forecast.sources.contractValue === 'project' ? 'FIXED_PRICE' : 'INTERNAL',
      calibrationObservations: forecast.calibration?.observations ?? null,
      runs: forecast.assumptions.runs,
      calibrationApplied,
      typicalStretch: forecast.calibration?.typicalStretch ?? null,
      backfilledShare: forecast.history.backfilledShare,
      warnings: forecast.warnings,
      economicsSources: forecast.sources,
      confidence: forecast.confidence,
      scopeGrowthModelled: forecast.assumptions.scopeGrowthModelled,
      inputsSummary: {
        remainingItems: forecast.remainingItems,
        weeklyThroughput: forecast.history.weeklyThroughput,
        teamSize: ctx.teamSize,
        weeklyRunRate: roundMoney(forecast.money.weeklyRunRate),
        budget: forecast.money.budget ?? null,
        targetDate: forecast.target?.date ?? null,
      },
    },
  }

  const drafts: NetworkEventDraft[] = [forecastEvent]

  if (forecast.status === 'INSUFFICIENT_DATA' || forecast.remainingItems <= 0) {
    return drafts
  }

  const reasons: string[] = []
  const prevProb = previousForecast?.onTimeProbability ?? null
  const prevBand = previousForecast?.riskBand ?? null

  if (riskBand === 'at_risk' && forecast.target && onTimeProbability !== null) {
    reasons.push(
      `On-time odds for ${formatDay(forecast.target.date)} are ${formatPercent(onTimeProbability)} (below 70% threshold)`
    )
  } else if (
    prevBand !== null &&
    riskBand !== null &&
    riskBandSeverity(riskBand) > riskBandSeverity(prevBand) &&
    forecast.target &&
    onTimeProbability !== null
  ) {
    reasons.push(
      `Risk band shifted from ${prevBand.replace('_', ' ')} to ${riskBand.replace('_', ' ')} (${formatPercent(onTimeProbability)} on time)`
    )
  }

  if (
    prevProb !== null &&
    onTimeProbability !== null &&
    prevProb - onTimeProbability >= RISK_DROP_THRESHOLD
  ) {
    const dropPts = Math.round((prevProb - onTimeProbability) * 100)
    reasons.push(
      `On-time probability dropped ${dropPts} pts (from ${formatPercent(prevProb)} to ${formatPercent(onTimeProbability)})`
    )
  }

  if (reasons.length > 0) {
    const riskTitle =
      forecast.target && onTimeProbability !== null
        ? `Delivery risk: ${formatDay(forecast.target.date)} is at ${formatPercent(onTimeProbability)} (${p85Label} ${formatDay(forecast.dates.p85)})`
        : `Delivery risk raised (${p85Label} ${formatDay(forecast.dates.p85)})`

    const riskEvent: NetworkEventDraft<'RISK_RAISED'> = {
      key: 'delivery:risk',
      causedByKey: 'delivery:forecast',
      type: 'RISK_RAISED',
      source: 'DELIVERY',
      audience: ['PROJECT_MANAGER', 'EXECUTIVE', 'SALES'],
      title: riskTitle,
      payload: {
        targetDate: forecast.target?.date ?? null,
        onTimeProbability,
        previousOnTimeProbability: prevProb,
        riskBand,
        previousRiskBand: prevBand,
        reasons,
        remainingItems: forecast.remainingItems,
        safeDate: forecast.dates.p85,
      },
    }
    drafts.push(riskEvent)
  }

  return drafts
}
