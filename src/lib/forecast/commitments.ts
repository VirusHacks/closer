import 'server-only'
import { db } from '@/lib/db'
import { classifyRiskBand } from '@/lib/network/constants'
import type { ForecastScope } from './project-data'
import { getForecast, type ForecastDTO } from './service'

/**
 * Delivery commitments ("we told the client June 12") scored with the real
 * probability of being met, re-scored as new history arrives.
 * No auth here: callers (server actions, scheduled jobs) are responsible.
 */

export function scopeForTarget(targetType: string, targetId: string): ForecastScope {
  if (targetType === 'SPRINT') return { type: 'SPRINT', sprintId: targetId }
  if (targetType === 'ISSUE') return { type: 'ISSUE', issueId: targetId }
  return { type: 'PROJECT' }
}

export function riskFor(probability: number): { riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; status: 'ON_TRACK' | 'AT_RISK' } {
  const band = classifyRiskBand(probability)
  if (band === 'safe') return { riskLevel: 'LOW', status: 'ON_TRACK' }
  if (band === 'watch') return { riskLevel: 'MEDIUM', status: 'ON_TRACK' }
  if (probability >= 0.4) return { riskLevel: 'HIGH', status: 'AT_RISK' }
  return { riskLevel: 'CRITICAL', status: 'AT_RISK' }
}

/** Read P(done by date) off a forecast's probability curve (linear between weekly points). */
export function probabilityFromForecast(forecast: ForecastDTO, date: Date): number {
  if (forecast.remainingItems === 0) return 1
  const t = date.getTime()
  // Weekly curve points plus the exact percentile dates, so reading the odds
  // at (say) the P85 date returns ~85% rather than a coarse weekly interpolation.
  const percentilePoints = (['p10', 'p50', 'p70', 'p85', 'p90', 'p95'] as const).map((k) => ({
    date: forecast.dates[k],
    probabilityDone: Number(k.slice(1)) / 100,
  }))
  const curve = [...forecast.curve, ...percentilePoints].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || a.probabilityDone - b.probabilityDone,
  )
  for (let i = 1; i < curve.length; i++) {
    if (curve[i].probabilityDone < curve[i - 1].probabilityDone) curve[i] = { ...curve[i], probabilityDone: curve[i - 1].probabilityDone }
  }
  if (curve.length === 0) return 0
  if (t <= new Date(curve[0].date).getTime()) return curve[0].probabilityDone
  for (let i = 1; i < curve.length; i++) {
    const t1 = new Date(curve[i].date).getTime()
    if (t === t1) {
      // Several points can share a date (coarse calibrated samples): take the highest.
      let j = i
      while (j + 1 < curve.length && new Date(curve[j + 1].date).getTime() === t1) j++
      return curve[j].probabilityDone
    }
    if (t < t1) {
      const t0 = new Date(curve[i - 1].date).getTime()
      const p0 = curve[i - 1].probabilityDone
      const p1 = curve[i].probabilityDone
      return p0 + ((p1 - p0) * (t - t0)) / Math.max(1, t1 - t0)
    }
  }
  return curve[curve.length - 1].probabilityDone
}

export async function onTimeProbability(projectId: string, targetType: string, targetId: string, committedDate: Date) {
  const forecast = await getForecast(projectId, scopeForTarget(targetType, targetId))
  return probabilityFromForecast(forecast, committedDate)
}

/** Update confidence, risk and status for every open commitment of a project. */
export async function refreshCommitmentsForProject(projectId: string): Promise<number> {
  const open = await db.deliveryCommitment.findMany({
    where: { projectId, status: { in: ['PENDING', 'ON_TRACK', 'AT_RISK', 'DELAYED'] } },
  })
  const cache = new Map<string, ForecastDTO>()
  let updated = 0
  for (const c of open) {
    const key = `${c.commitmentType}:${c.targetId}`
    let forecast = cache.get(key)
    if (!forecast) {
      forecast = await getForecast(projectId, scopeForTarget(c.commitmentType, c.targetId))
      cache.set(key, forecast)
    }
    const probability = probabilityFromForecast(forecast, c.committedDate)
    const pastDue = c.committedDate.getTime() < Date.now() && forecast.remainingItems > 0
    const { riskLevel, status } = riskFor(probability)
    await db.deliveryCommitment.update({
      where: { id: c.id },
      data: { currentConfidence: probability, riskLevel, status: pastDue ? 'DELAYED' : status },
    })
    updated++
  }
  return updated
}
