import 'server-only'
import { db } from '@/lib/db'
import { measureRecommendationOutcomes } from '@/lib/resource-allocation/learning'
import { refreshCommitmentsForProject } from './commitments'
import { getForecast, saveForecast, type ForecastDTO } from './service'
import { startOfIsoWeek, WEEK_MS } from './throughput'

/**
 * The daily heartbeat of the forecasting system, run per project by the
 * scheduler (see lib/inngest/functions.ts). Every step is idempotent so a
 * retried or duplicated run never double-counts.
 */

export interface DailyForecastSummary {
  projectId: string
  forecast: Pick<ForecastDTO, 'status' | 'confidence' | 'recommendedCommitDate' | 'remainingItems'> | null
  commitmentsRescored: number
  outcomesMeasured: number
  velocitySnapshotWeek: string | null
  alerts: string[]
}

/** Alert when the safe (P85) date moves later by at least this many days. */
export const SLIP_ALERT_DAYS = 5
/** Alert when the chance of going over budget reaches this level. */
export const MARGIN_RISK_PROBABILITY = 0.5

export async function runDailyForecast(projectId: string, now = new Date()): Promise<DailyForecastSummary> {
  const alerts: string[] = []

  const previous = await db.deliveryPrediction.findFirst({
    where: { projectId, targetType: 'MILESTONE', targetId: projectId },
    orderBy: { calculatedAt: 'desc' },
    select: { p85Date: true, calculatedAt: true },
  })

  const forecast = await getForecast(projectId, { type: 'PROJECT' }, { asOf: now })
  await saveForecast(forecast)

  if (forecast.status !== 'INSUFFICIENT_DATA' && previous) {
    const slipDays = (new Date(forecast.dates.p85).getTime() - previous.p85Date.getTime()) / (24 * 60 * 60 * 1000)
    if (slipDays >= SLIP_ALERT_DAYS) {
      const message = `Safe delivery date moved ${Math.round(slipDays)} days later, to ${forecast.dates.p85.slice(0, 10)}.`
      await raiseAlertOnce(projectId, 'DELIVERY_SLIP', slipDays >= 14 ? 'HIGH' : 'MEDIUM', message, SLIP_ALERT_DAYS, slipDays)
      alerts.push(message)
    }
  }

  const overBudget = forecast.money.overBudgetProbability
  if (overBudget != null && overBudget >= MARGIN_RISK_PROBABILITY && forecast.money.budgetVariance) {
    const overrun = Math.round(-forecast.money.budgetVariance.p85)
    const message = `${Math.round(overBudget * 100)}% chance of exceeding budget; likely overrun up to ${overrun.toLocaleString('en-US')}.`
    await raiseAlertOnce(projectId, 'MARGIN_RISK', overBudget >= 0.8 ? 'CRITICAL' : 'HIGH', message, MARGIN_RISK_PROBABILITY, overBudget)
    alerts.push(message)
  }

  const commitmentsRescored = await refreshCommitmentsForProject(projectId)
  const outcomesMeasured = await measureRecommendationOutcomes(projectId, now)
  const velocitySnapshotWeek = await writeLastWeekVelocity(projectId, now)

  return {
    projectId,
    forecast: {
      status: forecast.status,
      confidence: forecast.confidence,
      recommendedCommitDate: forecast.recommendedCommitDate,
      remainingItems: forecast.remainingItems,
    },
    commitmentsRescored,
    outcomesMeasured,
    velocitySnapshotWeek,
    alerts,
  }
}

async function raiseAlertOnce(
  projectId: string,
  type: 'DELIVERY_SLIP' | 'MARGIN_RISK',
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL',
  message: string,
  threshold: number,
  currentValue: number,
) {
  // One open alert per type: update it instead of stacking duplicates.
  const open = await db.budgetAlert.findFirst({ where: { projectId, type, resolved: false } })
  if (open) {
    await db.budgetAlert.update({ where: { id: open.id }, data: { severity, message, currentValue, triggeredAt: new Date() } })
  } else {
    await db.budgetAlert.create({ data: { projectId, type, severity, message, threshold, currentValue } })
  }
}

/**
 * Record last full week's REAL delivery numbers in VelocitySnapshot, so the
 * existing dashboards and charts stop depending on seeded data.
 */
async function writeLastWeekVelocity(projectId: string, now: Date): Promise<string | null> {
  const weekStart = new Date(startOfIsoWeek(now).getTime() - WEEK_MS)
  const weekEnd = new Date(weekStart.getTime() + WEEK_MS)
  const [tasksCompleted, bugsCreated, allocations] = await Promise.all([
    db.issue.count({ where: { projectId, status: 'DONE', completedAt: { gte: weekStart, lt: weekEnd } } }),
    db.issue.count({ where: { projectId, type: 'BUG', createdAt: { gte: weekStart, lt: weekEnd } } }),
    db.resourceAllocation.findMany({
      where: { projectId },
      select: { userId: true, allocatedHours: true, totalCapacityHours: true, burnoutRiskScore: true },
    }),
  ])
  const people = new Map(allocations.map((a) => [a.userId, a]))
  const list = Array.from(people.values())
  const teamSize = Math.max(1, list.length)
  const avgUtilization = list.length
    ? list.reduce((s, a) => s + (a.totalCapacityHours > 0 ? a.allocatedHours / a.totalCapacityHours : 0), 0) / list.length
    : 0
  const avgBurnout = list.length ? list.reduce((s, a) => s + a.burnoutRiskScore, 0) / list.length / 100 : 0

  const data = {
    weekEnd,
    storyPoints: tasksCompleted, // items, not points: the engine forecasts in items
    tasksCompleted,
    teamSize,
    avgUtilization,
    avgBurnout,
    bugsCreated,
  }
  const existing = await db.velocitySnapshot.findFirst({ where: { projectId, weekStart }, select: { id: true } })
  if (existing) await db.velocitySnapshot.update({ where: { id: existing.id }, data })
  else await db.velocitySnapshot.create({ data: { projectId, weekStart, ...data } })
  return weekStart.toISOString().slice(0, 10)
}

/** Projects worth forecasting: not archived and with issue activity in the last 60 days. */
export async function listActiveProjectIds(now = new Date()): Promise<string[]> {
  const since = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000)
  const projects = await db.project.findMany({
    where: { isArchived: false, issues: { some: { updatedAt: { gte: since } } } },
    select: { id: true },
    take: 1000,
  })
  return projects.map((p) => p.id)
}
