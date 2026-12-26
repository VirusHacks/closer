import 'server-only'
import { db } from '@/lib/db'
import { compareScenarios, type ScenarioDefinition, type ScenarioResult } from './scenarios'
import {
  forecastCompletion,
  forecastItemsByDate,
  probabilityDoneBy,
  summarizeSamples,
  type CompletionForecast,
} from './simulate'
import { calibrateSamples, type SelfCalibration } from './calibration'
import { learnProjectCalibration } from './self-calibration'
import { forecastMoney, type MoneyForecast } from './money'
import { seedFromString } from './random'
import { loadProjectSignals, type ForecastScope, type ProjectSignals } from './project-data'
import { WEEK_MS } from './throughput'

/**
 * Application-facing forecasting service. Returns plain JSON-safe objects
 * (ISO date strings, no typed arrays) ready for server actions, API routes,
 * alerts, the weekly brief and the MCP server.
 */

export interface ForecastDTO {
  projectId: string
  projectName: string
  scope: ForecastScope & { label: string }
  generatedAt: string
  status: CompletionForecast['status']
  confidence: CompletionForecast['confidence']
  remainingItems: number
  dates: Record<'p10' | 'p50' | 'p70' | 'p85' | 'p90' | 'p95', string>
  weeks: CompletionForecast['weeks']
  /** The date we recommend promising: P85. */
  recommendedCommitDate: string
  curve: { date: string; probabilityDone: number }[]
  target: { date: string; onTimeProbability: number; itemsLikelyDoneByTarget: number } | null
  money: MoneyForecast
  history: {
    weeks: number
    weeklyThroughput: number[]
    meanPerWeek: number
    variability: number
    backfilledShare: number
  }
  warnings: string[]
  sources: ProjectSignals['economicsSources']
  assumptions: CompletionForecast['assumptions']
  /**
   * Correction learned from this team's own completed sprints. When applied,
   * dates/curve/money above are calibrated and `steadyPaceDates` shows the raw model.
   */
  calibration: { applied: boolean; observations: number; typicalStretch: number; source: 'completed-sprints' } | null
  steadyPaceDates: { p50: string; p85: string; p95: string }
}

export interface OptionDTO {
  id: string
  name: string
  summary: string
  dates: { p50: string; p85: string }
  onTimeProbability: number | null
  money: MoneyForecast
  vsBaseline: ScenarioResult['vsBaseline']
  assumptions: string[]
}

export interface OptionsComparisonDTO {
  baseline: OptionDTO
  options: OptionDTO[]
  ranking: string[]
  bestOptionId: string
}

const RUNS = 10000

function applyCalibration(forecast: CompletionForecast, calibration: SelfCalibration | null, startDate: Date): CompletionForecast {
  if (!calibration || forecast.status === 'INSUFFICIENT_DATA' || forecast.assumptions.remainingItems <= 0) return forecast
  const samples = calibrateSamples(forecast.samples, calibration)
  return { ...forecast, ...summarizeSamples(samples, startDate, forecast.assumptions.horizonWeeks), samples }
}

function toIso(d: Date) {
  return d.toISOString()
}

function seedFor(signals: ProjectSignals, scope: ForecastScope) {
  // Same data -> same seed -> stable numbers between page loads.
  return seedFromString(
    `${signals.projectId}:${JSON.stringify(scope)}:${signals.weeklyThroughput.join(',')}:${signals.remainingItems}`,
  )
}

export async function getForecast(
  projectId: string,
  scope: ForecastScope = { type: 'PROJECT' },
  options: { asOf?: Date; includeScopeGrowth?: boolean; calibrate?: boolean } = {},
): Promise<ForecastDTO> {
  const signals = await loadProjectSignals(projectId, scope, { asOf: options.asOf })
  const seed = seedFor(signals, scope)
  const forecast = forecastCompletion({
    weeklyThroughput: signals.weeklyThroughput,
    weeklyArrivals: options.includeScopeGrowth ? signals.weeklyArrivals : undefined,
    remainingItems: signals.remainingItems,
    startDate: signals.asOf,
    runs: RUNS,
    seed,
  })
  const steadyPaceDates = { p50: toIso(forecast.dates.p50), p85: toIso(forecast.dates.p85), p95: toIso(forecast.dates.p95) }
  const calibration = options.calibrate === false ? null : await learnProjectCalibration(projectId, signals.asOf)
  const calibrated = applyCalibration(forecast, calibration, signals.asOf)
  const money = forecastMoney(calibrated.samples, signals.economics)

  const warnings = [...forecast.warnings]
  if (calibrated !== forecast && calibration) {
    const stretch = calibration.typicalStretch
    if (stretch > 1.15) {
      warnings.push(
        `Calibrated from ${calibration.observations} past sprint checkpoints: this team usually takes about ${stretch.toFixed(1)}x longer than its steady pace suggests.`,
      )
    }
  } else if (forecast.status !== 'INSUFFICIENT_DATA') {
    warnings.push('Not yet calibrated against this team’s completed sprints (needs 2+ completed sprints); odds may be optimistic.')
  }
  if (signals.backfilledShare > 0.5) {
    warnings.push(
      'Most recent history was reconstructed from last-update times (before status tracking was enabled), so dates may be less precise for a few weeks.',
    )
  }
  if (signals.economicsSources.weeklyTeamCost === 'none') {
    warnings.push('No hourly rates are set in Resource Planning, so cost and margin forecasts are zero. Add rates to see money impact.')
  }

  let target: ForecastDTO['target'] = null
  if (signals.targetDate) {
    const weeksToTarget = Math.max(0, (signals.targetDate.getTime() - signals.asOf.getTime()) / WEEK_MS)
    target = {
      date: toIso(signals.targetDate),
      onTimeProbability: probabilityDoneBy(calibrated, signals.asOf, signals.targetDate),
      itemsLikelyDoneByTarget: forecastItemsByDate({
        weeklyThroughput: signals.weeklyThroughput,
        weeksAvailable: weeksToTarget,
        runs: RUNS,
        seed,
      }).p85,
    }
  }

  return {
    projectId,
    projectName: signals.projectName,
    scope: { ...scope, label: signals.scopeLabel },
    generatedAt: toIso(signals.asOf),
    status: forecast.status,
    confidence: forecast.confidence,
    remainingItems: signals.remainingItems,
    dates: {
      p10: toIso(calibrated.dates.p10),
      p50: toIso(calibrated.dates.p50),
      p70: toIso(calibrated.dates.p70),
      p85: toIso(calibrated.dates.p85),
      p90: toIso(calibrated.dates.p90),
      p95: toIso(calibrated.dates.p95),
    },
    weeks: calibrated.weeks,
    recommendedCommitDate: toIso(calibrated.dates.p85),
    curve: calibrated.curve.map((c) => ({ date: toIso(c.date), probabilityDone: c.probabilityDone })),
    target,
    money,
    history: {
      weeks: forecast.history.weeks,
      weeklyThroughput: signals.weeklyThroughput,
      meanPerWeek: forecast.history.mean,
      variability: forecast.history.variability,
      backfilledShare: signals.backfilledShare,
    },
    warnings,
    sources: signals.economicsSources,
    assumptions: forecast.assumptions,
    calibration: calibration
      ? {
          applied: calibrated !== forecast,
          observations: calibration.observations,
          typicalStretch: calibration.typicalStretch,
          source: 'completed-sprints',
        }
      : null,
    steadyPaceDates,
  }
}

/**
 * Build the options a delivery lead would realistically consider, sized from
 * the project's own numbers rather than generic templates.
 */
export function suggestOptions(signals: ProjectSignals, seed: number): ScenarioDefinition[] {
  const { economics } = signals
  const perPerson = economics.teamSize > 0 ? economics.weeklyTeamCost / economics.teamSize : 0
  const options: ScenarioDefinition[] = []

  if (signals.targetDate && signals.remainingItems > 0) {
    const weeksToTarget = Math.max(0, (signals.targetDate.getTime() - signals.asOf.getTime()) / WEEK_MS)
    const fits = forecastItemsByDate({
      weeklyThroughput: signals.weeklyThroughput,
      weeksAvailable: weeksToTarget,
      runs: 4000,
      seed,
    }).p85
    const cut = signals.remainingItems - fits
    if (cut > 0 && fits > 0) {
      options.push({
        id: 'cut-to-target',
        name: `Move ${cut} lowest-priority item${cut === 1 ? '' : 's'} to a later phase`,
        interventions: [{ type: 'REDUCE_SCOPE', items: cut }],
      })
    }
  }

  options.push({
    id: 'add-person',
    name: 'Add one developer',
    interventions: [{ type: 'ADD_PEOPLE', count: 1, weeklyCostPerPerson: perPerson || 0 }],
  })

  options.push({
    id: 'overtime',
    name: 'Short push: +20% hours for 3 weeks',
    interventions: [{ type: 'OVERTIME', extraCapacity: 0.2, weeks: 3 }],
  })

  if (economics.contractValue && economics.weeklyTeamCost > 0) {
    // Price a change order that restores the original margin at P85 for the
    // extra time the forecast says the project needs.
    const baseline = forecastCompletion({
      weeklyThroughput: signals.weeklyThroughput,
      remainingItems: signals.remainingItems,
      startDate: signals.asOf,
      runs: 4000,
      seed,
    })
    const money = forecastMoney(baseline.samples, economics)
    const overrun = economics.budget ? Math.max(0, money.totalCost.p85 - economics.budget) : 0
    if (overrun > 0) {
      options.push({
        id: 'change-order',
        name: `Ask the client for a change order of $${Math.round(overrun).toLocaleString('en-US')}`,
        interventions: [{ type: 'CHANGE_ORDER', addedItems: 0, addedRevenue: Math.round(overrun) }],
      })
    }
  }

  if (economics.teamSize > 1) {
    options.push({
      id: 'risk-key-person-out',
      name: 'Risk check: one person out for 2 weeks',
      interventions: [{ type: 'CAPACITY_CHANGE', weeks: 2, factor: 1 - 1 / economics.teamSize }],
    })
  }
  return options
}

export async function compareDeliveryOptions(
  projectId: string,
  scope: ForecastScope = { type: 'PROJECT' },
  custom?: ScenarioDefinition[],
  options: { asOf?: Date } = {},
): Promise<OptionsComparisonDTO> {
  const signals = await loadProjectSignals(projectId, scope, { asOf: options.asOf })
  const seed = seedFor(signals, scope)
  const scenarios = custom && custom.length ? custom : suggestOptions(signals, seed)
  const comparison = compareScenarios({
    base: {
      weeklyThroughput: signals.weeklyThroughput,
      remainingItems: signals.remainingItems,
      startDate: signals.asOf,
      runs: RUNS,
      seed,
    },
    economics: signals.economics,
    targetDate: signals.targetDate ?? undefined,
    scenarios,
    calibration: await learnProjectCalibration(projectId, signals.asOf),
  })

  const toOption = (r: ScenarioResult): OptionDTO => ({
    id: r.id,
    name: r.name,
    summary: summarize(r),
    dates: { p50: toIso(r.forecast.dates.p50), p85: toIso(r.forecast.dates.p85) },
    onTimeProbability: r.onTimeProbability,
    money: r.money,
    vsBaseline: r.vsBaseline,
    assumptions: r.assumptions,
  })

  return {
    baseline: toOption(comparison.baseline),
    options: comparison.scenarios.map(toOption),
    ranking: comparison.ranking,
    bestOptionId: pickRecommended(comparison.scenarios, comparison.baseline),
  }
}

/**
 * The option to recommend. With a promised date, the chance of keeping it comes
 * first (in 5-point bands, so noise does not decide) and margin breaks ties;
 * without one, margin (or cost) decides. Risk checks are never recommended,
 * and an option must actually improve on the current plan.
 */
export function pickRecommended(scenarios: ScenarioResult[], baseline: ScenarioResult): string {
  const value = (r: ScenarioResult) => (r.money.margin ? r.money.margin.p85 : -r.money.totalCost.p85)
  const band = (p: number | null) => (p == null ? 0 : Math.floor(p * 20))
  const candidates = scenarios.filter((r) => !r.id.startsWith('risk-'))
  const better = candidates.filter((r) => band(r.onTimeProbability) > band(baseline.onTimeProbability) || value(r) > value(baseline))
  if (better.length === 0) return 'baseline'
  better.sort((a, b) => band(b.onTimeProbability) - band(a.onTimeProbability) || value(b) - value(a))
  return better[0].id
}

function summarize(r: ScenarioResult): string {
  if (!r.vsBaseline) return 'Current plan'
  const days = Math.round(r.vsBaseline.p85DaysLater)
  const when = days === 0 ? 'same date' : days < 0 ? `${-days} days earlier` : `${days} days later`
  const parts = [when]
  if (r.vsBaseline.p85MarginDelta != null) {
    const m = Math.round(r.vsBaseline.p85MarginDelta)
    parts.push(m >= 0 ? `+${m.toLocaleString('en-US')} margin` : `${m.toLocaleString('en-US')} margin`)
  } else {
    const c = Math.round(r.vsBaseline.p85CostDelta)
    parts.push(c >= 0 ? `saves ${c.toLocaleString('en-US')}` : `costs ${(-c).toLocaleString('en-US')} more`)
  }
  if (r.vsBaseline.onTimeProbabilityDelta != null) {
    const pp = Math.round(r.vsBaseline.onTimeProbabilityDelta * 100)
    parts.push(`${pp >= 0 ? '+' : ''}${pp} pts on-time chance`)
  }
  return parts.join(' · ')
}

/** Persist a forecast so the history of predictions can be compared with what actually happened. */
export async function saveForecast(dto: ForecastDTO): Promise<string> {
  const targetId = dto.scope.type === 'SPRINT' ? dto.scope.sprintId : dto.scope.type === 'ISSUE' ? dto.scope.issueId : dto.projectId
  const row = await db.deliveryPrediction.create({
    data: {
      projectId: dto.projectId,
      targetId,
      targetType: dto.scope.type === 'PROJECT' ? 'MILESTONE' : dto.scope.type,
      targetTitle: dto.scope.label,
      p50Date: new Date(dto.dates.p50),
      p70Date: new Date(dto.dates.p70),
      p85Date: new Date(dto.dates.p85),
      p90Date: new Date(dto.dates.p90),
      confidence: dto.confidence,
      historicalVelocity: dto.history.meanPerWeek,
      currentTeamCapacity: dto.money.weeklyRunRate,
      remainingComplexity: dto.remainingItems,
      simulationRuns: dto.assumptions.runs,
      simulationMethod: dto.assumptions.method,
      assumptions: JSON.parse(
        JSON.stringify({ ...dto.assumptions, warnings: dto.warnings, sources: dto.sources, money: dto.money, target: dto.target }),
      ),
      bestCase: new Date(dto.dates.p10),
      worstCase: new Date(dto.dates.p95),
      mostLikely: new Date(dto.dates.p50),
      validUntil: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  })
  return row.id
}

export interface CustomOptionInput {
  /** Items moved out of scope. */
  cutItems?: number
  /** People added (priced at the team's average weekly cost per person). */
  addPeople?: number
  /** Extra hours as a share, e.g. 0.2 = +20%, for `overtimeWeeks`. */
  overtimeShare?: number
  overtimeWeeks?: number
  /** Change order: extra revenue and extra items. */
  changeOrderRevenue?: number
  changeOrderItems?: number
}

export async function compareCustomOption(
  projectId: string,
  scope: ForecastScope,
  input: CustomOptionInput,
): Promise<OptionsComparisonDTO> {
  const signals = await loadProjectSignals(projectId, scope)
  const perPerson = signals.economics.teamSize > 0 ? signals.economics.weeklyTeamCost / signals.economics.teamSize : 0
  const interventions: ScenarioDefinition['interventions'] = []
  const parts: string[] = []
  const clampInt = (v: number | undefined, max: number) => Math.max(0, Math.min(max, Math.round(v ?? 0)))

  const cut = clampInt(input.cutItems, signals.remainingItems)
  if (cut) {
    interventions.push({ type: 'REDUCE_SCOPE', items: cut })
    parts.push(`move ${cut} item${cut === 1 ? '' : 's'} out`)
  }
  const people = clampInt(input.addPeople, 20)
  if (people) {
    interventions.push({ type: 'ADD_PEOPLE', count: people, weeklyCostPerPerson: perPerson })
    parts.push(`add ${people} ${people === 1 ? 'person' : 'people'}`)
  }
  const share = Math.max(0, Math.min(0.6, input.overtimeShare ?? 0))
  const weeks = clampInt(input.overtimeWeeks, 26)
  if (share > 0 && weeks > 0) {
    interventions.push({ type: 'OVERTIME', extraCapacity: share, weeks })
    parts.push(`+${Math.round(share * 100)}% hours for ${weeks} week${weeks === 1 ? '' : 's'}`)
  }
  const revenue = Math.max(0, input.changeOrderRevenue ?? 0)
  const coItems = clampInt(input.changeOrderItems, 1000)
  if (revenue > 0 || coItems > 0) {
    interventions.push({ type: 'CHANGE_ORDER', addedItems: coItems, addedRevenue: revenue })
    parts.push(`change order of $${Math.round(revenue).toLocaleString('en-US')}${coItems ? ` for ${coItems} new items` : ''}`)
  }
  const name = parts.length ? parts.join(', ').replace(/^./, (c) => c.toUpperCase()) : 'No change'
  return compareDeliveryOptions(projectId, scope, [{ id: 'custom', name, interventions }])
}
