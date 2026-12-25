/**
 * Turning raw completion events into weekly throughput history.
 *
 * Throughput = number of work items finished per week. Weeks with zero
 * completions are kept: holidays, blocked weeks and slow weeks are exactly
 * the variability a forecast must include.
 */

export const DAY_MS = 24 * 60 * 60 * 1000
export const WEEK_MS = 7 * DAY_MS

export interface WeeklyBucket {
  weekStart: Date
  weekEnd: Date
  completed: number
}

/** Monday 00:00 UTC of the week containing `date`. */
export function startOfIsoWeek(date: Date): Date {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const day = d.getUTCDay() || 7 // Sunday -> 7
  d.setUTCDate(d.getUTCDate() - (day - 1))
  return d
}

export interface ThroughputOptions {
  /** Only count completions strictly before this instant (e.g. "now" or a backtest checkpoint). */
  asOf: Date
  /** How many full weeks of history to return, most recent last. Default 12. */
  weeks?: number
  /**
   * Whether to include the current, partially finished week. Default false:
   * a half-week would look like a slow week and bias the forecast.
   */
  includePartialWeek?: boolean
}

/**
 * Bucket completion timestamps into consecutive weekly counts ending at `asOf`.
 * Returns oldest -> newest.
 */
export function weeklyThroughput(completions: readonly Date[], options: ThroughputOptions): WeeklyBucket[] {
  const weeks = options.weeks ?? 12
  const currentWeekStart = startOfIsoWeek(options.asOf)
  const lastWeekStart = options.includePartialWeek
    ? currentWeekStart
    : new Date(currentWeekStart.getTime() - WEEK_MS)

  const buckets: WeeklyBucket[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const weekStart = new Date(lastWeekStart.getTime() - i * WEEK_MS)
    buckets.push({ weekStart, weekEnd: new Date(weekStart.getTime() + WEEK_MS), completed: 0 })
  }
  if (buckets.length === 0) return buckets

  const first = buckets[0].weekStart.getTime()
  const end = Math.min(buckets[buckets.length - 1].weekEnd.getTime(), options.asOf.getTime())
  for (const c of completions) {
    const t = c.getTime()
    if (t < first || t >= end) continue
    const idx = Math.floor((t - first) / WEEK_MS)
    if (idx >= 0 && idx < buckets.length) buckets[idx].completed++
  }
  return buckets
}

/**
 * Trim leading empty weeks (before the team started working) so a new
 * project is not punished for weeks in which it did not exist yet.
 */
export function trimLeadingZeros(counts: readonly number[]): number[] {
  const firstNonZero = counts.findIndex((c) => c > 0)
  return firstNonZero === -1 ? [] : counts.slice(firstNonZero)
}

export interface ThroughputStats {
  weeks: number
  mean: number
  median: number
  zeroWeeks: number
  /** Coefficient of variation: stdDev / mean. > 1 means a very erratic process. */
  variability: number
}

export function throughputStats(counts: readonly number[]): ThroughputStats {
  if (counts.length === 0) return { weeks: 0, mean: 0, median: 0, zeroWeeks: 0, variability: 0 }
  const mean = counts.reduce((a, b) => a + b, 0) / counts.length
  const sorted = [...counts].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  const variance = counts.reduce((s, c) => s + (c - mean) ** 2, 0) / counts.length
  return {
    weeks: counts.length,
    mean,
    median,
    zeroWeeks: counts.filter((c) => c === 0).length,
    variability: mean > 0 ? Math.sqrt(variance) / mean : 0,
  }
}
