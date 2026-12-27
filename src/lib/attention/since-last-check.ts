import { formatDay, formatPercent } from '@/lib/network/constants'
import { isForecastTuned, p85DateLabel } from '@/lib/evidence/tuning'
import type { StoredNetworkEvent } from '@/lib/network/events'

export interface SinceLastCheckSummary {
  sentences: string[]
  previousCheckedAt: string
  latestCheckedAt: string
}

/**
 * Compares the two most recent FORECAST_UPDATED events and states only observed changes,
 * never attributing a cause (no "because", "due to", "caused by").
 */
export function buildSinceLastCheck(
  latest: StoredNetworkEvent<'FORECAST_UPDATED'> | null,
  previous: StoredNetworkEvent<'FORECAST_UPDATED'> | null,
): SinceLastCheckSummary | null {
  if (!latest || !previous) return null
  if (latest.id === previous.id) return null

  const sentences: string[] = []
  const l = latest.payload
  const p = previous.payload

  if (l.targetDate !== p.targetDate) {
    if (l.targetDate && p.targetDate) {
      sentences.push(
        `Promised date changed from ${formatDay(p.targetDate)} to ${formatDay(l.targetDate)}.`,
      )
    } else if (l.targetDate) {
      sentences.push(`Promised date was set to ${formatDay(l.targetDate)}.`)
    } else if (p.targetDate) {
      sentences.push(`Promised date ${formatDay(p.targetDate)} was cleared.`)
    }
  } else if (l.onTimeProbability !== null && p.onTimeProbability !== null) {
    const prevPct = Math.round(p.onTimeProbability * 100)
    const nextPct = Math.round(l.onTimeProbability * 100)
    if (nextPct < prevPct) {
      sentences.push(`Chance fell from ${formatPercent(p.onTimeProbability)} to ${formatPercent(l.onTimeProbability)}.`)
    } else if (nextPct > prevPct) {
      sentences.push(`Chance rose from ${formatPercent(p.onTimeProbability)} to ${formatPercent(l.onTimeProbability)}.`)
    }
  }

  const itemDelta = l.remainingItems - p.remainingItems
  if (itemDelta > 0) {
    // Only the net count is known, so don't claim tickets were "added" (some may be reopened or moved in).
    sentences.push(`${itemDelta} more ticket${itemDelta === 1 ? '' : 's'} left.`)
  } else if (itemDelta < 0) {
    const done = Math.abs(itemDelta)
    sentences.push(`${done} fewer ticket${done === 1 ? '' : 's'} left.`)
  }

  if (l.p85Date !== p.p85Date && l.status === 'OK' && p.status === 'OK') {
    // Two checks can differ in tuning; only call both dates "safe" when both were tuned.
    const label = p85DateLabel(isForecastTuned(l.calibrationApplied) && isForecastTuned(p.calibrationApplied))
    sentences.push(`${label} moved from ${formatDay(p.p85Date)} to ${formatDay(l.p85Date)}.`)
  }

  if (sentences.length === 0) return null

  return {
    sentences,
    previousCheckedAt: previous.createdAt,
    latestCheckedAt: latest.createdAt,
  }
}
