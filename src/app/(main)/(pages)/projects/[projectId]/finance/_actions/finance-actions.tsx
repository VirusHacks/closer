'use server'

import { db } from '@/lib/db'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { loadProjectSignals } from '@/lib/forecast/project-data'

// =====================================================
// BUDGET OVERVIEW
// =====================================================

export async function getBudgetOverview(projectId: string) {
  try {
    await requireProjectAccess(projectId)

    const [project, signals, approvedExpenses] = await Promise.all([
      db.project.findUnique({
        where: { id: projectId },
        select: {
          totalBudget: true,
          laborBudget: true,
          expenseBudget: true,
          fiscalPeriod: true,
          budgetStartDate: true,
          budgetEndDate: true,
        },
      }),
      loadProjectSignals(projectId),
      db.expense.aggregate({
        where: { projectId, status: 'APPROVED' },
        _sum: { amount: true },
      }),
    ])

    if (!project || !project.totalBudget) {
      return {
        data: null,
        error: null,
      }
    }

    const hasHourlyRates = signals.economicsSources.weeklyTeamCost === 'resource-allocations'
    const actualCost = approvedExpenses._sum.amount ?? 0
    // Use the exact same cost-to-date model as the forecast engine (project-data.ts)
    const totalSpent = hasHourlyRates ? signals.economics.costToDate : null
    const estimatedLaborCost = hasHourlyRates ? Math.max(0, signals.economics.costToDate - actualCost) : null
    const remaining = totalSpent !== null ? project.totalBudget - totalSpent : null
    const percentUsed =
      totalSpent !== null && project.totalBudget > 0 ? (totalSpent / project.totalBudget) * 100 : null

    return {
      data: {
        budgetId: projectId,
        totalBudget: project.totalBudget,
        laborBudget: project.laborBudget || 0,
        expenseBudget: project.expenseBudget || 0,
        hasHourlyRates,
        weeklyTeamCost: hasHourlyRates ? signals.economics.weeklyTeamCost : null,
        totalSpent,
        estimatedCost: estimatedLaborCost,
        actualExpenses: actualCost,
        remaining,
        percentUsed,
        costBasis: signals.economicsSources.costToDate,
        fiscalPeriod: project.fiscalPeriod || 'Not set',
        startDate: project.budgetStartDate || undefined,
        endDate: project.budgetEndDate || undefined,
      },
      error: null,
    }
  } catch (error) {
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_BUDGET_OVERVIEW]', error)
    return { error: 'Failed to fetch budget overview', data: null }
  }
}

// =====================================================
// COST TREND ANALYSIS
// =====================================================

export async function getCostTrendAnalysis(projectId: string) {
  try {
    await requireProjectAccess(projectId)

    const twelveWeeksAgo = new Date()
    twelveWeeksAgo.setDate(twelveWeeksAgo.getDate() - 84)

    const costHistory = await db.costHistory.findMany({
      where: {
        projectId,
        period: { gte: twelveWeeksAgo },
      },
      orderBy: { period: 'asc' },
    })

    if (costHistory.length === 0) {
      return {
        data: {
          weeklyTrends: [],
          totalEstimated: 0,
          totalActual: 0,
          averageVariance: 0,
          trendDirection: 'stable' as const,
        },
        error: null,
      }
    }

    const weeklyTrends = costHistory.map((record) => ({
      week: record.period.toISOString().split('T')[0],
      estimated: record.estimatedCost,
      actual: record.actualCost,
      variance: record.variance,
      laborCost: record.laborCost,
      expenseCost: record.expenseCost,
    }))

    const totalEstimated = costHistory.reduce((sum, rec) => sum + rec.estimatedCost, 0)
    const totalActual = costHistory.reduce((sum, rec) => sum + rec.actualCost, 0)
    const averageVariance =
      costHistory.reduce((sum, rec) => sum + Math.abs(rec.variance), 0) / costHistory.length

    const last4Weeks = costHistory.slice(-4)
    const previous4Weeks = costHistory.slice(-8, -4)

    const last4Avg =
      last4Weeks.reduce((sum, rec) => sum + (rec.actualCost || rec.estimatedCost), 0) /
      last4Weeks.length
    const prev4Avg =
      previous4Weeks.length > 0
        ? previous4Weeks.reduce((sum, rec) => sum + (rec.actualCost || rec.estimatedCost), 0) /
          previous4Weeks.length
        : last4Avg

    const trendDirection: 'increasing' | 'decreasing' | 'stable' =
      last4Avg > prev4Avg * 1.1 ? 'increasing' : last4Avg < prev4Avg * 0.9 ? 'decreasing' : 'stable'

    return {
      data: {
        weeklyTrends,
        totalEstimated,
        totalActual,
        averageVariance,
        trendDirection,
      },
      error: null,
    }
  } catch (error) {
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_COST_TREND_ANALYSIS]', error)
    return { error: 'Failed to analyze cost trends', data: null }
  }
}

// =====================================================
// RESOURCE COST BREAKDOWN
// =====================================================

export async function getResourceCostBreakdown(projectId: string) {
  try {
    await requireProjectAccess(projectId)

    const allocations = await db.resourceAllocation.findMany({
      where: { projectId },
      include: {
        user: {
          select: {
            id: true,
            clerkId: true,
            name: true,
            email: true,
          },
        },
      },
    })

    const teamCosts = allocations.map((allocation) => {
      const utilizationPercent = allocation.totalCapacityHours > 0
        ? (allocation.allocatedHours / allocation.totalCapacityHours) * 100
        : 0

      return {
        userId: allocation.user.clerkId,
        userName: allocation.user.name || allocation.user.email || 'Unknown',
        hourlyRate: allocation.hourlyRate,
        allocatedHours: allocation.allocatedHours,
        totalCost: allocation.costThisSprint,
        utilization: Math.round(utilizationPercent),
        burnoutRisk: allocation.burnoutRiskScore,
      }
    })

    teamCosts.sort((a, b) => b.totalCost - a.totalCost)

    const totalLaborCost = teamCosts.reduce((sum, member) => sum + member.totalCost, 0)
    const avgUtilization =
      teamCosts.length > 0
        ? teamCosts.reduce((sum, member) => sum + member.utilization, 0) / teamCosts.length
        : 0
    const avgBurnoutRisk =
      teamCosts.length > 0
        ? teamCosts.reduce((sum, member) => sum + member.burnoutRisk, 0) / teamCosts.length
        : 0

    return {
      data: {
        teamCosts,
        totalLaborCost,
        avgUtilization: Math.round(avgUtilization),
        avgBurnoutRisk: Math.round(avgBurnoutRisk),
        teamSize: teamCosts.length,
      },
      error: null,
    }
  } catch (error) {
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_RESOURCE_COST_BREAKDOWN]', error)
    return { error: 'Failed to fetch resource costs', data: null }
  }
}

// =====================================================
// EXPENSES BY CATEGORY
// =====================================================

export async function getExpensesByCategory(projectId: string) {
  try {
    await requireProjectAccess(projectId)

    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    const expenses = await db.expense.findMany({
      where: {
        projectId,
        date: { gte: thirtyDaysAgo },
      },
      orderBy: { date: 'desc' },
      take: 10,
    })

    const categoryTotals: { [key: string]: number } = {}
    const allExpenses = await db.expense.findMany({
      where: { projectId },
    })

    allExpenses.forEach((expense) => {
      categoryTotals[expense.category] = (categoryTotals[expense.category] || 0) + expense.amount
    })

    const categoryBreakdown = Object.entries(categoryTotals).map(([category, total]) => ({
      category,
      total,
      count: allExpenses.filter((e) => e.category === category).length,
    }))

    categoryBreakdown.sort((a, b) => b.total - a.total)

    const totalExpenses = Object.values(categoryTotals).reduce((sum, val) => sum + val, 0)

    return {
      data: {
        recentExpenses: expenses.map((exp) => ({
          id: exp.id,
          category: exp.category,
          amount: exp.amount,
          description: exp.description,
          date: exp.date,
          status: exp.status,
        })),
        categoryBreakdown,
        totalExpenses,
        expenseCount: allExpenses.length,
      },
      error: null,
    }
  } catch (error) {
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_EXPENSES_BY_CATEGORY]', error)
    return { error: 'Failed to fetch expenses', data: null }
  }
}

// =====================================================
// BUDGET ALERTS
// =====================================================

export async function getBudgetAlerts(projectId: string) {
  try {
    await requireProjectAccess(projectId)

    const alerts = await db.budgetAlert.findMany({
      where: {
        projectId,
        resolved: false,
      },
      orderBy: [{ severity: 'desc' }, { triggeredAt: 'desc' }],
    })

    return {
      data: {
        alerts: alerts.map((alert) => ({
          id: alert.id,
          type: alert.type,
          severity: alert.severity,
          message: alert.message,
          threshold: alert.threshold,
          currentValue: alert.currentValue,
          triggeredAt: alert.triggeredAt,
        })),
        criticalCount: alerts.filter((a) => a.severity === 'CRITICAL').length,
        highCount: alerts.filter((a) => a.severity === 'HIGH').length,
        mediumCount: alerts.filter((a) => a.severity === 'MEDIUM').length,
      },
      error: null,
    }
  } catch (error) {
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_BUDGET_ALERTS]', error)
    return { error: 'Failed to fetch budget alerts', data: null }
  }
}
