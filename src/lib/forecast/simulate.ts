/**
 * Monte Carlo delivery forecasting from weekly throughput (no estimates needed).
 *
 * Method: for each simulated future, walk forward week by week. Each week's
 * throughput is drawn at random from the team's own recent weeks (bootstrap
 * resampling), then optionally scaled by a what-if multiplier. The run ends
 * when the remaining items reach zero. Thousands of runs give a distribution
 * of completion times, from which we read percentiles ("85% of futures
 * finished by June 20").
 *
 * Why bootstrap instead of a fitted normal distribution: real weekly
 * throughput is skewed, bounded at zero and often has empty weeks. Resampling
 * the team's actual weeks keeps that shape without inventing parameters.
 * (Miranda et al., ACM SAC 2021, found takt/throughput Monte Carlo far more
 * accurate than developer estimates once ~20 data points exist.)
 */

import { createRng, pick, type Rng } from './random'
import { DAY_MS, throughputStats, trimLeadingZeros, type ThroughputStats } from './throughput'

export type ForecastStatus = 'OK' | 'LOW_DATA' | 'INSUFFICIENT_DATA'
export type ForecastConfidence = 'LOW' | 'MEDIUM' | 'HIGH'

export const PERCENTILES = [0.1, 0.5, 0.7, 0.85, 0.9, 0.95] as const
export type PercentileKey = 'p10' | 'p50' | 'p70' | 'p85' | 'p90' | 'p95'

/** Per-week throughput multiplier for what-if scenarios. Week index starts at 0. */
export type ThroughputMultiplier = (weekIndex: number) => number

export interface CompletionForecastInput {
  /** Items finished per week, oldest -> newest. Include zero weeks. */
  weeklyThroughput: readonly number[]
  /** Items still to finish. */
  remainingItems: number
  /** When the forecast starts counting. */
  startDate: Date
  runs?: number
  seed?: number
  /** Give up on a run after this many weeks (it is then reported as "beyond horizon"). Default 156 (3 years). */
  horizonWeeks?: number
  multiplier?: ThroughputMultiplier
  /**
   * Optional history of items ADDED per week (scope growth), oldest -> newest.
   * When given, each simulated week also samples new work arriving.
   */
  weeklyArrivals?: readonly number[]
  /** Drop leading zero weeks from history (new projects). Default true. */
  trimLeadingZeroWeeks?: boolean
  /**
   * Account for the fact that a few weeks of history only estimate the team's
   * real pace. When true (default), every simulated future first draws its own
   * plausible "team pace" by resampling the history (Bayesian bootstrap), then
   * samples weeks from that. Without this, short histories give ranges that
   * are too narrow and P85 dates get missed far more than 15% of the time.
   */
  parameterUncertainty?: boolean
}

export interface CompletionForecast {
  status: ForecastStatus
  confidence: ForecastConfidence
  /** Weeks from startDate, fractional. */
  weeks: Record<PercentileKey, number>
  dates: Record<PercentileKey, Date>
  /** Weekly cumulative probability of being done, for fan / S-curve charts. */
  curve: { week: number; date: Date; probabilityDone: number }[]
  /** Share of runs that did not finish within the horizon. */
  beyondHorizonShare: number
  history: ThroughputStats
  warnings: string[]
  assumptions: {
    method: 'bootstrap-weekly-throughput'
    runs: number
    seed: number
    horizonWeeks: number
    remainingItems: number
    scopeGrowthModelled: boolean
  }
  /** Sorted completion times in weeks (beyond-horizon runs = horizonWeeks). Not for JSON transport. */
  samples: Float64Array
}

const MIN_WEEKS_OK = 8
const MIN_WEEKS_LOW = 3

function emptyPercentiles(value: number): Record<PercentileKey, number> {
  return { p10: value, p50: value, p70: value, p85: value, p90: value, p95: value }
}

export function percentileOfSorted(sorted: ArrayLike<number>, p: number): number {
  if (sorted.length === 0) return NaN
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))
  return sorted[idx]
}

export function addWeeks(date: Date, weeks: number): Date {
  return new Date(date.getTime() + weeks * 7 * DAY_MS)
}

/** Probability (0-1) that the work is done by `target`, from a forecast's samples. */
export function probabilityDoneBy(forecast: Pick<CompletionForecast, 'samples'>, startDate: Date, target: Date): number {
  const targetWeeks = (target.getTime() - startDate.getTime()) / (7 * DAY_MS)
  const s = forecast.samples
  if (s.length === 0) return 0
  // binary search for count of samples <= targetWeeks
  let lo = 0
  let hi = s.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (s[mid] <= targetWeeks) lo = mid + 1
    else hi = mid
  }
  return lo / s.length
}

/**
 * Bayesian bootstrap: draw Dirichlet(1,...,1) weights over the observed weeks
 * and return a sampler that picks weeks with those weights. Each simulated
 * future therefore believes in a slightly different "true" team pace.
 */
function makeWeightedSampler(history: readonly number[], rng: Rng): () => number {
  const n = history.length
  const cumulative = new Float64Array(n)
  let total = 0
  for (let i = 0; i < n; i++) {
    total += -Math.log(rng() || Number.MIN_VALUE) // Exponential(1) = Gamma(1)
    cumulative[i] = total
  }
  return () => {
    const u = rng() * total
    let lo = 0
    let hi = n - 1
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (cumulative[mid] < u) lo = mid + 1
      else hi = mid
    }
    return history[lo]
  }
}

function simulateOneRun(
  history: readonly number[],
  arrivals: readonly number[] | undefined,
  remainingItems: number,
  horizon: number,
  multiplier: ThroughputMultiplier | undefined,
  rng: Rng,
  parameterUncertainty: boolean,
): number {
  const sampleWeek = parameterUncertainty ? makeWeightedSampler(history, rng) : () => pick(history, rng)
  let remaining = remainingItems
  for (let week = 0; week < horizon; week++) {
    if (arrivals && arrivals.length > 0) remaining += pick(arrivals, rng)
    const base = sampleWeek()
    const done = base * (multiplier ? Math.max(0, multiplier(week)) : 1)
    if (done >= remaining) {
      // Interpolate inside the final week so dates are not all on week boundaries.
      return week + (done > 0 ? remaining / done : 1)
    }
    remaining -= done
  }
  return horizon
}

export function forecastCompletion(input: CompletionForecastInput): CompletionForecast {
  const runs = Math.max(100, Math.floor(input.runs ?? 10000))
  const seed = input.seed ?? 42
  const horizon = input.horizonWeeks ?? 156
  const trim = input.trimLeadingZeroWeeks ?? true
  const parameterUncertainty = input.parameterUncertainty ?? true
  const history = trim ? trimLeadingZeros(input.weeklyThroughput) : [...input.weeklyThroughput]
  const stats = throughputStats(history)
  const warnings: string[] = []
  const scopeGrowthModelled = !!input.weeklyArrivals && input.weeklyArrivals.length > 0

  const base = {
    history: stats,
    assumptions: {
      method: 'bootstrap-weekly-throughput' as const,
      runs,
      seed,
      horizonWeeks: horizon,
      remainingItems: input.remainingItems,
      scopeGrowthModelled,
      parameterUncertainty,
    },
  }

  if (input.remainingItems <= 0) {
    const zero = emptyPercentiles(0)
    return {
      ...base,
      status: 'OK',
      confidence: 'HIGH',
      weeks: zero,
      dates: mapDates(input.startDate, zero),
      curve: [{ week: 0, date: input.startDate, probabilityDone: 1 }],
      beyondHorizonShare: 0,
      warnings,
      samples: new Float64Array(runs),
    }
  }

  if (stats.weeks === 0 || stats.mean === 0) {
    warnings.push('No completed work in the history window, so there is nothing to forecast from yet.')
    const h = emptyPercentiles(horizon)
    return {
      ...base,
      status: 'INSUFFICIENT_DATA',
      confidence: 'LOW',
      weeks: h,
      dates: mapDates(input.startDate, h),
      curve: [],
      beyondHorizonShare: 1,
      warnings,
      samples: new Float64Array(runs).fill(horizon),
    }
  }

  let status: ForecastStatus = 'OK'
  if (stats.weeks < MIN_WEEKS_LOW) {
    status = 'LOW_DATA'
    warnings.push(`Only ${stats.weeks} week(s) of history. Treat this forecast as a rough guide until ${MIN_WEEKS_OK}+ weeks exist.`)
  } else if (stats.weeks < MIN_WEEKS_OK) {
    status = 'LOW_DATA'
    warnings.push(`${stats.weeks} weeks of history; accuracy improves noticeably after ${MIN_WEEKS_OK}+ weeks.`)
  }
  if (stats.variability > 1) {
    warnings.push('Weekly output is very erratic (variability above 100%), so the date range is wide.')
  }

  const rng = createRng(seed)
  const samples = new Float64Array(runs)
  let beyond = 0
  for (let i = 0; i < runs; i++) {
    const w = simulateOneRun(
      history,
      input.weeklyArrivals,
      input.remainingItems,
      horizon,
      input.multiplier,
      rng,
      parameterUncertainty,
    )
    if (w >= horizon) beyond++
    samples[i] = w
  }
  samples.sort()

  const beyondHorizonShare = beyond / runs
  if (beyondHorizonShare > 0) {
    warnings.push(
      `${Math.round(beyondHorizonShare * 100)}% of simulated futures never finish within ${horizon} weeks` +
        (scopeGrowthModelled ? ' because new work arrives about as fast as work is finished.' : '.'),
    )
  }

  const weeks = {
    p10: percentileOfSorted(samples, 0.1),
    p50: percentileOfSorted(samples, 0.5),
    p70: percentileOfSorted(samples, 0.7),
    p85: percentileOfSorted(samples, 0.85),
    p90: percentileOfSorted(samples, 0.9),
    p95: percentileOfSorted(samples, 0.95),
  }

  // Curve: cumulative probability at each whole week up to p95 (+1).
  const curve: CompletionForecast['curve'] = []
  const lastWeek = Math.min(horizon, Math.ceil(weeks.p95) + 1)
  let idx = 0
  for (let w = 0; w <= lastWeek; w++) {
    while (idx < samples.length && samples[idx] <= w) idx++
    curve.push({ week: w, date: addWeeks(input.startDate, w), probabilityDone: idx / samples.length })
  }

  return {
    ...base,
    status,
    confidence: confidenceFor(stats, weeks),
    weeks,
    dates: mapDates(input.startDate, weeks),
    curve,
    beyondHorizonShare,
    warnings,
    samples,
  }
}

/** Percentiles, dates and S-curve from any sorted sample set of completion weeks. */
export function summarizeSamples(
  sorted: Float64Array,
  startDate: Date,
  horizonWeeks = 156,
): Pick<CompletionForecast, 'weeks' | 'dates' | 'curve'> {
  const weeks = {
    p10: percentileOfSorted(sorted, 0.1),
    p50: percentileOfSorted(sorted, 0.5),
    p70: percentileOfSorted(sorted, 0.7),
    p85: percentileOfSorted(sorted, 0.85),
    p90: percentileOfSorted(sorted, 0.9),
    p95: percentileOfSorted(sorted, 0.95),
  }
  const curve: CompletionForecast['curve'] = []
  const lastWeek = Math.min(horizonWeeks, Math.ceil(weeks.p95) + 1)
  let idx = 0
  for (let w = 0; w <= lastWeek; w++) {
    while (idx < sorted.length && sorted[idx] <= w) idx++
    curve.push({ week: w, date: addWeeks(startDate, w), probabilityDone: sorted.length ? idx / sorted.length : 0 })
  }
  return { weeks, dates: mapDates(startDate, weeks), curve }
}

function mapDates(start: Date, weeks: Record<PercentileKey, number>): Record<PercentileKey, Date> {
  return {
    p10: addWeeks(start, weeks.p10),
    p50: addWeeks(start, weeks.p50),
    p70: addWeeks(start, weeks.p70),
    p85: addWeeks(start, weeks.p85),
    p90: addWeeks(start, weeks.p90),
    p95: addWeeks(start, weeks.p95),
  }
}

/**
 * Confidence describes how much to trust the forecast, combining the amount
 * of history with how wide the range is relative to its median.
 */
function confidenceFor(stats: ThroughputStats, weeks: Record<PercentileKey, number>): ForecastConfidence {
  const relativeSpread = weeks.p50 > 0 ? (weeks.p85 - weeks.p50) / weeks.p50 : 0
  if (stats.weeks < MIN_WEEKS_LOW || relativeSpread > 0.6) return 'LOW'
  if (stats.weeks < MIN_WEEKS_OK || relativeSpread > 0.3) return 'MEDIUM'
  return 'HIGH'
}

export interface ItemsByDateInput {
  weeklyThroughput: readonly number[]
  weeksAvailable: number
  runs?: number
  seed?: number
  multiplier?: ThroughputMultiplier
}

/**
 * "How many items will we finish by the deadline?" Returns item counts the
 * team will reach with at least the given probability (p85 = 85% sure of at
 * least this many).
 */
export function forecastItemsByDate(input: ItemsByDateInput): Record<'p50' | 'p70' | 'p85' | 'p95', number> {
  const history = trimLeadingZeros(input.weeklyThroughput)
  const runs = Math.max(100, Math.floor(input.runs ?? 10000))
  if (history.length === 0) return { p50: 0, p70: 0, p85: 0, p95: 0 }
  const rng = createRng(input.seed ?? 42)
  const totals = new Float64Array(runs)
  const fullWeeks = Math.floor(input.weeksAvailable)
  const partial = input.weeksAvailable - fullWeeks
  for (let i = 0; i < runs; i++) {
    let total = 0
    for (let w = 0; w < fullWeeks; w++) total += pick(history, rng) * (input.multiplier ? input.multiplier(w) : 1)
    if (partial > 0) total += pick(history, rng) * partial * (input.multiplier ? input.multiplier(fullWeeks) : 1)
    totals[i] = total
  }
  totals.sort()
  // "At least X with probability p" = the (1-p) quantile.
  const atLeast = (p: number) => Math.floor(percentileOfSorted(totals, 1 - p))
  return { p50: atLeast(0.5), p70: atLeast(0.7), p85: atLeast(0.85), p95: atLeast(0.95) }
}
