/**
 * The decision layer: forecast the project as it is, then each option the
 * manager could take, and compare them on date AND money.
 *
 * All scenarios use the same seed, so differences between them come from the
 * intervention, not from random noise.
 */

import { calibrateSamples, type SelfCalibration } from './calibration'
import { applyInterventions, type Intervention, type TeamEconomics } from './interventions'
import { forecastMoney, type MoneyForecast } from './money'
import {
  forecastCompletion,
  probabilityDoneBy,
  summarizeSamples,
  type CompletionForecast,
  type CompletionForecastInput,
} from './simulate'

export interface ScenarioDefinition {
  id: string
  name: string
  interventions: Intervention[]
}

export interface ScenarioResult {
  id: string
  name: string
  forecast: Omit<CompletionForecast, 'samples'>
  money: MoneyForecast
  /** Probability of finishing by the target date, if one was given. */
  onTimeProbability: number | null
  assumptions: string[]
  /** Differences vs the baseline (positive days = later, positive money = better for the company). */
  vsBaseline: {
    p85DaysLater: number
    p50DaysLater: number
    p85CostDelta: number
    p85MarginDelta: number | null
    onTimeProbabilityDelta: number | null
  } | null
}

export interface ScenarioComparisonInput {
  base: Omit<CompletionForecastInput, 'multiplier'>
  economics: TeamEconomics
  targetDate?: Date
  scenarios: ScenarioDefinition[]
  /** Correction learned from the team's own past; applied to every scenario alike. */
  calibration?: SelfCalibration | null
}

export interface ScenarioComparison {
  baseline: ScenarioResult
  scenarios: ScenarioResult[]
  /** Scenario ids ordered best-first by expected margin at P85 (or cost when no contract value), then date. */
  ranking: string[]
}

const DAYS_PER_WEEK = 7

function stripSamples(f: CompletionForecast): Omit<CompletionForecast, 'samples'> {
  const { samples: _samples, ...rest } = f
  return rest
}

function runScenario(
  input: ScenarioComparisonInput,
  def: ScenarioDefinition,
): { result: ScenarioResult; raw: CompletionForecast } {
  const applied = applyInterventions(input.base.remainingItems, input.economics, def.interventions)
  let forecast = forecastCompletion({
    ...input.base,
    remainingItems: applied.remainingItems,
    multiplier: applied.multiplier,
  })
  if (input.calibration && forecast.status !== 'INSUFFICIENT_DATA' && applied.remainingItems > 0) {
    const samples = calibrateSamples(forecast.samples, input.calibration)
    forecast = { ...forecast, ...summarizeSamples(samples, input.base.startDate, input.base.horizonWeeks), samples }
  }
  const money = forecastMoney(forecast.samples, input.economics, applied)
  const onTimeProbability = input.targetDate
    ? probabilityDoneBy(forecast, input.base.startDate, input.targetDate)
    : null
  return {
    raw: forecast,
    result: {
      id: def.id,
      name: def.name,
      forecast: stripSamples(forecast),
      money,
      onTimeProbability,
      assumptions: applied.assumptions,
      vsBaseline: null,
    },
  }
}

export function compareScenarios(input: ScenarioComparisonInput): ScenarioComparison {
  const { result: baseline } = runScenario(input, { id: 'baseline', name: 'Keep going as planned', interventions: [] })

  const scenarios = input.scenarios.map((def) => {
    const { result } = runScenario(input, def)
    const marginDelta =
      result.money.margin && baseline.money.margin ? result.money.margin.p85 - baseline.money.margin.p85 : null
    result.vsBaseline = {
      p85DaysLater: (result.forecast.weeks.p85 - baseline.forecast.weeks.p85) * DAYS_PER_WEEK,
      p50DaysLater: (result.forecast.weeks.p50 - baseline.forecast.weeks.p50) * DAYS_PER_WEEK,
      p85CostDelta: baseline.money.totalCost.p85 - result.money.totalCost.p85,
      p85MarginDelta: marginDelta,
      onTimeProbabilityDelta:
        result.onTimeProbability != null && baseline.onTimeProbability != null
          ? result.onTimeProbability - baseline.onTimeProbability
          : null,
    }
    return result
  })

  const score = (r: ScenarioResult) => {
    const money = r.money.margin ? r.money.margin.p85 : -r.money.totalCost.p85
    return { money, days: r.forecast.weeks.p85 }
  }
  const ranking = [baseline, ...scenarios]
    .map((r) => ({ id: r.id, ...score(r) }))
    .sort((a, b) => (b.money !== a.money ? b.money - a.money : a.days - b.days))
    .map((r) => r.id)

  return { baseline, scenarios, ranking }
}
