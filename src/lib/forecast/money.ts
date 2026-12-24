/**
 * Turning a date forecast into a money forecast.
 *
 * Cost grows with time: costToDate + weekly run-rate x weeks + intervention
 * extras. Because cost only ever increases with duration, each completion-time
 * sample maps to exactly one total cost, so "85% chance to finish by June 20"
 * and "85% chance to spend at most $X" come from the same simulated futures.
 */

import type { AppliedInterventions, TeamEconomics } from './interventions'
import { percentileOfSorted } from './simulate'

export interface MoneyForecast {
  /** Total project cost at completion. */
  totalCost: { p50: number; p85: number; p95: number }
  /** Probability (0-1) that total cost exceeds the budget. Null when no budget. */
  overBudgetProbability: number | null
  /** Budget minus cost (negative = overrun). */
  budgetVariance: { p50: number; p85: number } | null
  /** Revenue minus cost, when contract value is known. */
  margin: { p50: number; p85: number; p50Percent: number; p85Percent: number } | null
  /** Weeks from now until the budget runs out at the current run-rate. Null when no budget. */
  weeksOfBudgetLeft: number | null
  weeklyRunRate: number
  revenue: number | null
  costToDate: number
  budget: number | null
}

export function costForDuration(
  weeks: number,
  economics: TeamEconomics,
  applied?: Pick<AppliedInterventions, 'extraCost' | 'weeklyCostDelta'>,
): number {
  const weekly = economics.weeklyTeamCost + (economics.weeklyOtherCost ?? 0) + (applied?.weeklyCostDelta ?? 0)
  return economics.costToDate + Math.max(0, weekly) * weeks + (applied?.extraCost(weeks) ?? 0)
}

export function forecastMoney(
  sortedWeekSamples: Float64Array,
  economics: TeamEconomics,
  applied?: Pick<AppliedInterventions, 'extraCost' | 'weeklyCostDelta' | 'revenueDelta'>,
): MoneyForecast {
  const weeklyRunRate = Math.max(
    0,
    economics.weeklyTeamCost + (economics.weeklyOtherCost ?? 0) + (applied?.weeklyCostDelta ?? 0),
  )
  const cost = (w: number) => costForDuration(w, economics, applied)
  const totalCost = {
    p50: cost(percentileOfSorted(sortedWeekSamples, 0.5)),
    p85: cost(percentileOfSorted(sortedWeekSamples, 0.85)),
    p95: cost(percentileOfSorted(sortedWeekSamples, 0.95)),
  }

  let overBudgetProbability: number | null = null
  let budgetVariance: MoneyForecast['budgetVariance'] = null
  let weeksOfBudgetLeft: number | null = null
  if (economics.budget != null && economics.budget > 0) {
    let over = 0
    for (let i = 0; i < sortedWeekSamples.length; i++) if (cost(sortedWeekSamples[i]) > economics.budget) over++
    overBudgetProbability = sortedWeekSamples.length ? over / sortedWeekSamples.length : 0
    budgetVariance = { p50: economics.budget - totalCost.p50, p85: economics.budget - totalCost.p85 }
    weeksOfBudgetLeft = weeklyRunRate > 0 ? Math.max(0, (economics.budget - economics.costToDate) / weeklyRunRate) : null
  }

  let margin: MoneyForecast['margin'] = null
  let revenue: number | null = null
  if (economics.contractValue != null && economics.contractValue > 0) {
    revenue = economics.contractValue + (applied?.revenueDelta ?? 0)
    const m50 = revenue - totalCost.p50
    const m85 = revenue - totalCost.p85
    margin = { p50: m50, p85: m85, p50Percent: m50 / revenue, p85Percent: m85 / revenue }
  }

  return {
    totalCost,
    overBudgetProbability,
    budgetVariance,
    margin,
    weeksOfBudgetLeft,
    weeklyRunRate,
    revenue,
    costToDate: economics.costToDate,
    budget: economics.budget != null && economics.budget > 0 ? economics.budget : null,
  }
}
