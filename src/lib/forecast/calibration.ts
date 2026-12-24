/**
 * Backtesting: would the forecast have been right in the past?
 *
 * We go back to a checkpoint date, pretend we only know what was known then
 * (history before the checkpoint, scope that existed at the checkpoint),
 * forecast, and compare with when the work actually finished.
 *
 * A calibrated forecaster's P85 date should be met about 85% of the time.
 * That single number, measured across many real projects, is the proof that
 * the forecasts can be trusted.
 */

import { forecastCompletion, percentileOfSorted } from './simulate'
import { weeklyThroughput, DAY_MS } from './throughput'

export interface BacktestWorkItem {
  createdAt: Date
  completedAt: Date | null
}

export interface BacktestMilestoneInput {
  /** Label for reporting (e.g. "facebook/react v19.0"). */
  label: string
  /** Items belonging to the milestone being forecast. */
  milestoneItems: readonly BacktestWorkItem[]
  /** Completion timestamps of ALL the team's work (throughput history), not just this milestone. */
  teamCompletions: readonly Date[]
  checkpoints: readonly Date[]
  historyWeeks?: number
  runs?: number
  seed?: number
}

export interface BacktestPoint {
  label: string
  checkpoint: Date
  remainingItems: number
  actualWeeks: number
  forecastWeeks: { p50: number; p85: number; p95: number }
  /** Share of simulated futures that finished at or before the actual date (probability integral transform). */
  pit: number
  historyWeeks: number
}

export function backtestMilestone(input: BacktestMilestoneInput): BacktestPoint[] {
  const points: BacktestPoint[] = []
  const historyWeeks = input.historyWeeks ?? 12
  for (const checkpoint of input.checkpoints) {
    const t = checkpoint.getTime()
    const knownScope = input.milestoneItems.filter((i) => i.createdAt.getTime() <= t)
    const remaining = knownScope.filter((i) => !i.completedAt || i.completedAt.getTime() > t)
    if (remaining.length === 0) continue
    // The known scope must actually have finished for us to grade the forecast.
    if (remaining.some((i) => !i.completedAt)) continue
    const actualFinish = Math.max(...remaining.map((i) => i.completedAt!.getTime()))
    const actualWeeks = (actualFinish - t) / (7 * DAY_MS)

    const history = weeklyThroughput(input.teamCompletions, { asOf: checkpoint, weeks: historyWeeks }).map(
      (b) => b.completed,
    )
    const forecast = forecastCompletion({
      weeklyThroughput: history,
      remainingItems: remaining.length,
      startDate: checkpoint,
      runs: input.runs ?? 4000,
      seed: input.seed ?? 7,
    })
    if (forecast.status === 'INSUFFICIENT_DATA') continue

    let below = 0
    for (let i = 0; i < forecast.samples.length; i++) if (forecast.samples[i] <= actualWeeks) below++
    points.push({
      label: input.label,
      checkpoint,
      remainingItems: remaining.length,
      actualWeeks,
      forecastWeeks: { p50: forecast.weeks.p50, p85: forecast.weeks.p85, p95: forecast.weeks.p95 },
      pit: below / forecast.samples.length,
      historyWeeks: forecast.history.weeks,
    })
  }
  return points
}

export interface CalibrationSummary {
  points: number
  milestones: number
  /** Share of cases where the actual finish was on or before the forecast percentile. Ideal ≈ the percentile. */
  coverage: { p50: number; p85: number; p95: number }
  /** Median absolute error of the P50 forecast, as a share of the actual duration. */
  medianAbsoluteP50Error: number
  /** Calibration histogram of PIT values in 10 bins (ideal: flat, ~10% each). */
  pitHistogram: number[]
  verdict: 'CALIBRATED' | 'OPTIMISTIC' | 'PESSIMISTIC' | 'NOT_ENOUGH_DATA'
}

export function summarizeCalibration(points: readonly BacktestPoint[]): CalibrationSummary {
  const n = points.length
  const milestones = new Set(points.map((p) => p.label)).size
  if (n === 0) {
    return {
      points: 0,
      milestones: 0,
      coverage: { p50: 0, p85: 0, p95: 0 },
      medianAbsoluteP50Error: 0,
      pitHistogram: new Array(10).fill(0),
      verdict: 'NOT_ENOUGH_DATA',
    }
  }
  const covered = (key: 'p50' | 'p85' | 'p95') => points.filter((p) => p.actualWeeks <= p.forecastWeeks[key]).length / n
  const coverage = { p50: covered('p50'), p85: covered('p85'), p95: covered('p95') }
  const errors = points
    .map((p) => Math.abs(p.forecastWeeks.p50 - p.actualWeeks) / Math.max(p.actualWeeks, 1 / 7))
    .sort((a, b) => a - b)
  const hist = new Array(10).fill(0)
  for (const p of points) hist[Math.min(9, Math.floor(p.pit * 10))]++

  let verdict: CalibrationSummary['verdict'] = 'CALIBRATED'
  if (n < 20 || milestones < 5) verdict = 'NOT_ENOUGH_DATA'
  else if (coverage.p85 < 0.75) verdict = 'OPTIMISTIC'
  else if (coverage.p85 > 0.95) verdict = 'PESSIMISTIC'

  return {
    points: n,
    milestones,
    coverage,
    medianAbsoluteP50Error: errors[Math.floor(errors.length / 2)],
    pitHistogram: hist.map((c) => c / n),
    verdict,
  }
}

// ---------------------------------------------------------------------------
// Self-calibration: learn how a team really delivers compared with steady pace.
//
// Backtests on the team's own past give, for every checkpoint, the ratio
//   actual duration / steady-pace median forecast.
// The spread of those ratios is the team's real uncertainty (release crunches,
// stragglers, interruptions). A new forecast's percentiles are then
//   P_q = steady-pace median x (q-th quantile of past ratios),
// a split-conformal style correction that needs no assumptions about why the
// team deviates. It is only used once enough past checkpoints exist.
// ---------------------------------------------------------------------------

export interface SelfCalibration {
  /** Past checkpoints the correction was learned from. */
  observations: number
  /** Sorted ratios actual / forecast median. */
  ratios: number[]
  /** Median ratio: > 1 means the team usually takes longer than its steady pace suggests. */
  typicalStretch: number
}

export const MIN_CALIBRATION_OBSERVATIONS = 8

export function learnSelfCalibration(points: readonly Pick<BacktestPoint, 'actualWeeks' | 'forecastWeeks'>[]): SelfCalibration | null {
  const ratios = points
    .filter((p) => p.forecastWeeks.p50 > 0)
    .map((p) => p.actualWeeks / p.forecastWeeks.p50)
    .filter((r) => Number.isFinite(r) && r >= 0)
    .sort((a, b) => a - b)
  if (ratios.length < MIN_CALIBRATION_OBSERVATIONS) return null
  return { observations: ratios.length, ratios, typicalStretch: quantileSorted(ratios, 0.5) }
}

function quantileSorted(sorted: readonly number[], q: number): number {
  // Conformal-style finite-sample quantile: ceil((n + 1) q) / n, clamped.
  const n = sorted.length
  const idx = Math.min(n - 1, Math.max(0, Math.ceil((n + 1) * q) - 1))
  return sorted[idx]
}

/** Calibrated percentiles (in weeks) for a new forecast, given its steady-pace median. */
export function applySelfCalibration(
  steadyPaceMedianWeeks: number,
  calibration: SelfCalibration,
): { p50: number; p70: number; p85: number; p90: number; p95: number } {
  const at = (q: number) => steadyPaceMedianWeeks * quantileSorted(calibration.ratios, q)
  return { p50: at(0.5), p70: at(0.7), p85: at(0.85), p90: at(0.9), p95: at(0.95) }
}

/**
 * Calibrated sample set: steady-pace median x each past ratio. Dates, curves,
 * on-time odds and money then all come from the same corrected distribution.
 */
export function calibrateSamples(steadyPaceSortedSamples: Float64Array, calibration: SelfCalibration): Float64Array {
  const median = percentileOfSorted(steadyPaceSortedSamples, 0.5)
  const out = new Float64Array(calibration.ratios.length)
  for (let i = 0; i < calibration.ratios.length; i++) out[i] = median * calibration.ratios[i]
  out.sort()
  return out
}
