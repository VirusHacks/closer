/**
 * Server actions for the Predictive Delivery Engine.
 *
 * Forecasts come from the calibrated throughput engine in `@/lib/forecast`,
 * fed by real issue completion history. Every action verifies that the
 * signed-in user can access the project before reading or writing anything.
 */

'use server'

import { db } from '@/lib/db'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import {
  compareCustomOption,
  compareDeliveryOptions,
  getForecast,
  saveForecast,
  type CustomOptionInput,
  type ForecastDTO,
  type OptionsComparisonDTO,
} from '@/lib/forecast/service'
import type { ForecastScope } from '@/lib/forecast/project-data'
import type { Intervention, ScenarioDefinition } from '@/lib/forecast'
import { analyzeDependencyImpact, findCriticalPaths, saveDependencyChain } from '@/lib/delivery-engine/dependency-analyzer'
import { activateScenario, getScenarios, scenarioTemplates } from '@/lib/delivery-engine/what-if'
import { onTimeProbability, refreshCommitmentsForProject, riskFor } from '@/lib/forecast/commitments'

type Result<T> = ({ success: true } & T) | { success: false; error: string }

function fail(error: unknown, where: string): { success: false; error: string } {
  if (error instanceof AccessError) return { success: false, error: error.message }
  console.error(`[${where}]`, error)
  return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
}

/** Shape the existing delivery-engine screens already render. */
function toLegacyPrediction(f: ForecastDTO) {
  return {
    p50Date: new Date(f.dates.p50),
    p70Date: new Date(f.dates.p70),
    p85Date: new Date(f.dates.p85),
    p90Date: new Date(f.dates.p90),
    bestCase: new Date(f.dates.p10),
    worstCase: new Date(f.dates.p95),
    mostLikely: new Date(f.dates.p50),
    confidence: f.confidence,
    historicalVelocity: f.history.meanPerWeek,
    currentTeamCapacity: f.money.weeklyRunRate,
    simulationRuns: f.assumptions.runs,
    assumptions: { ...f.assumptions, warnings: f.warnings, status: f.status },
  }
}

// ==========================================
// FORECASTS (new, full detail)
// ==========================================

/** Full forecast: dates, probability curve, target-date odds, cost and margin. */
export async function getDeliveryForecast(
  projectId: string,
  scope: ForecastScope = { type: 'PROJECT' },
  options: { includeScopeGrowth?: boolean; save?: boolean } = {},
): Promise<Result<{ forecast: ForecastDTO }>> {
  try {
    await requireProjectAccess(projectId)
    const forecast = await getForecast(projectId, scope, { includeScopeGrowth: options.includeScopeGrowth })
    if (options.save) await saveForecast(forecast)
    return { success: true, forecast }
  } catch (error) {
    return fail(error, 'getDeliveryForecast')
  }
}

/** Compare what the team could do next (suggested options, or custom ones). */
export async function getDeliveryOptions(
  projectId: string,
  scope: ForecastScope = { type: 'PROJECT' },
  custom?: ScenarioDefinition[],
): Promise<Result<{ comparison: OptionsComparisonDTO }>> {
  try {
    await requireProjectAccess(projectId)
    const comparison = await compareDeliveryOptions(projectId, scope, custom)
    return { success: true, comparison }
  } catch (error) {
    return fail(error, 'getDeliveryOptions')
  }
}

// ==========================================
// DELIVERY PREDICTIONS (existing API, now on the new engine)
// ==========================================

export async function predictIssueDelivery(projectId: string, issueId: string, _forceRefresh = false) {
  try {
    await requireProjectAccess(projectId)
    const forecast = await getForecast(projectId, { type: 'ISSUE', issueId })
    await saveForecast(forecast)
    return { success: true as const, prediction: toLegacyPrediction(forecast), forecast }
  } catch (error) {
    return fail(error, 'predictIssueDelivery')
  }
}

export async function predictSprintDelivery(projectId: string, sprintId: string, _forceRefresh = false) {
  try {
    await requireProjectAccess(projectId)
    const forecast = await getForecast(projectId, { type: 'SPRINT', sprintId })
    await saveForecast(forecast)
    return { success: true as const, prediction: toLegacyPrediction(forecast), forecast }
  } catch (error) {
    return fail(error, 'predictSprintDelivery')
  }
}

/**
 * Generate forecasts for the whole project, the active sprint, and each open
 * high-priority issue (position-in-queue forecasts).
 */
export async function generateAllPredictions(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const predictions: Record<string, unknown>[] = []

    const project = await getForecast(projectId, { type: 'PROJECT' })
    await saveForecast(project)
    predictions.push({ type: 'PROJECT', title: project.scope.label, ...toLegacyPrediction(project), forecast: project })

    const activeSprint = await db.sprint.findFirst({ where: { projectId, status: 'ACTIVE' }, select: { id: true } })
    if (activeSprint) {
      const sprint = await getForecast(projectId, { type: 'SPRINT', sprintId: activeSprint.id })
      await saveForecast(sprint)
      predictions.push({ type: 'SPRINT', sprintId: activeSprint.id, title: sprint.scope.label, ...toLegacyPrediction(sprint), forecast: sprint })
    }

    const important = await db.issue.findMany({
      where: { projectId, status: { not: 'DONE' }, isArchived: false, priority: { in: ['CRITICAL', 'HIGH'] } },
      select: { id: true, title: true, status: true, priority: true },
      take: 25,
    })
    for (const issue of important) {
      const f = await getForecast(projectId, { type: 'ISSUE', issueId: issue.id })
      await saveForecast(f)
      predictions.push({ issueId: issue.id, title: issue.title, status: issue.status, priority: issue.priority, ...toLegacyPrediction(f) })
    }

    return { success: true as const, predictions, count: predictions.length }
  } catch (error) {
    return fail(error, 'generateAllPredictions')
  }
}

export async function getProjectPredictions(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const predictions = await db.deliveryPrediction.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    })
    return { success: true as const, predictions }
  } catch (error) {
    return fail(error, 'getProjectPredictions')
  }
}

// ==========================================
// DEPENDENCY IMPACT ANALYSIS
// ==========================================

export async function analyzeDelayImpact(projectId: string, issueId: string, delayDays: number) {
  try {
    await requireProjectAccess(projectId)
    const impact = await analyzeDependencyImpact(projectId, issueId, delayDays)
    await saveDependencyChain(projectId, impact)
    return { success: true as const, impact }
  } catch (error) {
    return fail(error, 'analyzeDelayImpact')
  }
}

export async function getProjectCriticalPaths(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const paths = await findCriticalPaths(projectId)
    return { success: true as const, paths }
  } catch (error) {
    return fail(error, 'getProjectCriticalPaths')
  }
}

export async function getProjectDependencyChains(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const chains = await db.dependencyChain.findMany({ where: { projectId }, orderBy: { riskScore: 'desc' }, take: 20 })
    return { success: true as const, chains }
  } catch (error) {
    return fail(error, 'getProjectDependencyChains')
  }
}

// ==========================================
// WHAT-IF SCENARIOS
// ==========================================

type LegacyChange = { type: string; value: number; description?: string }

/** Translate the older what-if change format into engine interventions. */
function toInterventions(changes: LegacyChange[], remainingItems: number, weeklyCostPerPerson: number): Intervention[] {
  const out: Intervention[] = []
  for (const c of changes) {
    switch (c.type) {
      case 'ADD_DEVELOPERS':
        out.push({ type: 'ADD_PEOPLE', count: c.value, weeklyCostPerPerson })
        break
      case 'REDUCE_SCOPE':
        out.push({ type: 'REDUCE_SCOPE', items: Math.round((remainingItems * c.value) / 100) })
        break
      case 'EXTEND_HOURS':
        out.push({ type: 'OVERTIME', extraCapacity: c.value / 100, weeks: 4 })
        break
      case 'INCREASE_VELOCITY':
        out.push({ type: 'CAPACITY_CHANGE', factor: 1 + c.value / 100 })
        break
      case 'REMOVE_BLOCKERS':
        // Assumption: each removed blocker restores ~5% of flow, capped at +30%.
        out.push({ type: 'CAPACITY_CHANGE', factor: 1 + Math.min(0.3, c.value * 0.05) })
        break
      default:
        break
    }
  }
  return out
}

export async function runWhatIfAnalysis(
  projectId: string,
  targetId: string,
  targetType: 'ISSUE' | 'SPRINT' | 'MILESTONE' | 'FEATURE_GROUP',
  scenarioName: string,
  scenarioDescription: string,
  changes: LegacyChange[],
) {
  try {
    const access = await requireProjectAccess(projectId)
    const scope: ForecastScope =
      targetType === 'SPRINT' ? { type: 'SPRINT', sprintId: targetId } : targetType === 'ISSUE' ? { type: 'ISSUE', issueId: targetId } : { type: 'PROJECT' }
    const base = await getForecast(projectId, scope)
    const allocations = await db.resourceAllocation.findMany({ where: { projectId }, select: { hourlyRate: true, allocatedHours: true } })
    const weeklyCostPerPerson = allocations.length
      ? allocations.reduce((s, a) => s + a.hourlyRate * a.allocatedHours, 0) / allocations.length
      : 0
    const interventions = toInterventions(changes, base.remainingItems, weeklyCostPerPerson)
    const comparison = await compareDeliveryOptions(projectId, scope, [{ id: 'custom', name: scenarioName, interventions }])
    const option = comparison.options[0]

    const scenario = await db.deliveryScenario.create({
      data: {
        projectId,
        name: scenarioName,
        description: scenarioDescription,
        changes: JSON.parse(JSON.stringify(changes)),
        originalP70Date: new Date(base.dates.p70),
        scenarioP70Date: new Date(option.dates.p85),
        daysSaved: Math.round(-(option.vsBaseline?.p85DaysLater ?? 0)),
        confidenceChange: Math.round((option.vsBaseline?.onTimeProbabilityDelta ?? 0) * 100),
        costImpact: Math.round(-(option.vsBaseline?.p85CostDelta ?? 0)),
        riskImpact: option.assumptions.join(' '),
        createdBy: access.userId,
      },
    })
    return { success: true as const, comparison, scenarioId: scenario.id }
  } catch (error) {
    return fail(error, 'runWhatIfAnalysis')
  }
}

export async function getScenarioTemplates() {
  return {
    success: true,
    templates: {
      addDevelopers: (count: number) => scenarioTemplates.addDevelopers(count),
      reduceScope: (percent: number) => scenarioTemplates.reduceScope(percent),
      removeBlockers: (count: number) => scenarioTemplates.removeBlockers(count),
      extendHours: (percent: number) => scenarioTemplates.extendHours(percent),
      combined: (devs: number, scope: number) => scenarioTemplates.combined(devs, scope),
    },
  }
}

export async function getProjectScenarios(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const scenarios = await getScenarios(projectId)
    return { success: true as const, scenarios }
  } catch (error) {
    return fail(error, 'getProjectScenarios')
  }
}

export async function activateProjectScenario(scenarioId: string) {
  try {
    const scenario = await db.deliveryScenario.findUnique({ where: { id: scenarioId }, select: { projectId: true } })
    if (!scenario) return { success: false as const, error: 'Scenario not found' }
    await requireProjectAccess(scenario.projectId, { minimumRole: 'MEMBER' })
    await activateScenario(scenarioId)
    return { success: true as const }
  } catch (error) {
    return fail(error, 'activateProjectScenario')
  }
}

// ==========================================
// COMMITMENT TRACKING
// ==========================================

export async function createDeliveryCommitment(
  projectId: string,
  targetId: string,
  targetType: string,
  targetTitle: string,
  committedDate: Date,
  committedTo: string,
  revenueImpact?: number,
  penaltyClause?: number,
) {
  try {
    const access = await requireProjectAccess(projectId, { minimumRole: 'MEMBER' })
    const probability = await onTimeProbability(projectId, targetType, targetId, new Date(committedDate))
    const commitment = await db.deliveryCommitment.create({
      data: {
        projectId,
        commitmentType: targetType,
        targetId,
        targetTitle,
        committedDate,
        committedTo,
        committedBy: access.userId,
        initialConfidence: probability,
        currentConfidence: probability,
        revenueImpact,
        penaltyClause,
        status: 'PENDING',
        riskLevel: riskFor(probability).riskLevel,
      },
    })
    return { success: true as const, commitment, onTimeProbability: probability }
  } catch (error) {
    return fail(error, 'createDeliveryCommitment')
  }
}

/** Re-score open commitments against the latest forecast (used by the scheduled job and on demand). */
export async function refreshCommitmentConfidence(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const updated = await refreshCommitmentsForProject(projectId)
    return { success: true as const, updated }
  } catch (error) {
    return fail(error, 'refreshCommitmentConfidence')
  }
}

export async function getProjectCommitments(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const commitments = await db.deliveryCommitment.findMany({ where: { projectId }, orderBy: { committedDate: 'asc' } })
    return { success: true as const, commitments }
  } catch (error) {
    return fail(error, 'getProjectCommitments')
  }
}

export async function updateCommitmentStatus(
  commitmentId: string,
  status: 'PENDING' | 'ON_TRACK' | 'AT_RISK' | 'DELAYED' | 'DELIVERED' | 'MISSED',
  actualDelivery?: Date,
) {
  try {
    const commitment = await db.deliveryCommitment.findUnique({ where: { id: commitmentId } })
    if (!commitment) return { success: false as const, error: 'Commitment not found' }
    await requireProjectAccess(commitment.projectId, { minimumRole: 'MEMBER' })

    const daysEarly = actualDelivery
      ? Math.round((commitment.committedDate.getTime() - new Date(actualDelivery).getTime()) / (24 * 60 * 60 * 1000))
      : undefined
    await db.deliveryCommitment.update({ where: { id: commitmentId }, data: { status, actualDelivery, daysEarly } })
    return { success: true as const }
  } catch (error) {
    return fail(error, 'updateCommitmentStatus')
  }
}

export async function getCommitmentHealthDashboard(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const commitments = await db.deliveryCommitment.findMany({ where: { projectId } })

    const total = commitments.length
    const delivered = commitments.filter((c) => c.status === 'DELIVERED').length
    const missed = commitments.filter((c) => c.status === 'MISSED').length
    const atRisk = commitments.filter((c) => c.status === 'AT_RISK' || c.status === 'DELAYED').length
    const pending = commitments.filter((c) => c.status === 'PENDING' || c.status === 'ON_TRACK').length
    const totalRevenue = commitments.reduce((sum, c) => sum + (c.revenueImpact || 0), 0)
    const atRiskRevenue = commitments
      .filter((c) => c.status === 'AT_RISK' || c.status === 'DELAYED')
      .reduce((sum, c) => sum + (c.revenueImpact || 0), 0)
    const withOutcome = commitments.filter((c) => c.daysEarly !== null)
    const avgDaysEarly = withOutcome.length
      ? withOutcome.reduce((sum, c) => sum + (c.daysEarly || 0), 0) / withOutcome.length
      : 0

    return {
      success: true as const,
      dashboard: {
        total,
        delivered,
        missed,
        atRisk,
        pending,
        deliveryRate: total > 0 ? (delivered / total) * 100 : 0,
        missRate: total > 0 ? (missed / total) * 100 : 0,
        totalRevenue,
        atRiskRevenue,
        avgDaysEarly: Math.round(avgDaysEarly),
      },
    }
  } catch (error) {
    return fail(error, 'getCommitmentHealthDashboard')
  }
}

// ==========================================
// SCOPES (what can be forecast)
// ==========================================

export async function listForecastScopes(projectId: string) {
  try {
    await requireProjectAccess(projectId)
    const sprints = await db.sprint.findMany({
      where: { projectId, status: { in: ['ACTIVE', 'PLANNED'] } },
      select: {
        id: true,
        name: true,
        status: true,
        _count: { select: { issues: { where: { status: { not: 'DONE' }, isArchived: false } } } },
      },
      orderBy: [{ status: 'asc' }, { startDate: 'asc' }],
    })
    return {
      success: true as const,
      sprints: sprints.map((s) => ({ id: s.id, name: s.name, status: s.status, openItems: s._count.issues })),
    }
  } catch (error) {
    return fail(error, 'listForecastScopes')
  }
}

/** Try a manager-defined combination of changes against the current forecast. */
export async function tryCustomDeliveryOption(projectId: string, scope: ForecastScope, input: CustomOptionInput) {
  try {
    await requireProjectAccess(projectId)
    const comparison = await compareCustomOption(projectId, scope, input)
    return { success: true as const, comparison }
  } catch (error) {
    return fail(error, 'tryCustomDeliveryOption')
  }
}
