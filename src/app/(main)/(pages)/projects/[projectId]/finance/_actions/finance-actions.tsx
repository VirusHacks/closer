'use server'

import { auth } from '@clerk/nextjs/server'
import { db } from '@/lib/db'

// =====================================================
// BUDGET OVERVIEW
// =====================================================

export async function getBudgetOverview(projectId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized', data: null }
    }

    // Get project with budget fields
    const project = await db.project.findUnique({
      where: { id: projectId },
      select: {
        totalBudget: true,
        laborBudget: true,
        expenseBudget: true,
        fiscalPeriod: true,
        budgetStartDate: true,
        budgetEndDate: true,
      },
    })

    if (!project || !project.totalBudget) {
      return {
        data: null,
        error: null,
      }
    }

    // Calculate labor costs from ResourceAllocation (LINKED DATA!)
    const resourceAllocations = await db.resourceAllocation.findMany({
      where: { projectId },
      select: {
        costThisSprint: true,
        allocatedHours: true,
        hourlyRate: true,
      },
    })

    const estimatedCost = resourceAllocations.reduce((sum, r) => sum + r.costThisSprint, 0)

    // Get actual expenses
    const expenses = await db.expense.findMany({
      where: {
        projectId,
        status: 'APPROVED',
      },
    })

    const actualCost = expenses.reduce((sum, exp) => sum + exp.amount, 0)
    const totalSpent = estimatedCost + actualCost
    const remaining = project.totalBudget - totalSpent
    const percentUsed = project.totalBudget > 0 ? (totalSpent / project.totalBudget) * 100 : 0

    // Calculate burn rate (last 7 days)
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    const recentExpenses = await db.expense.findMany({
      where: {
        projectId,
        date: { gte: sevenDaysAgo },
        status: 'APPROVED',
      },
    })

    const recentSpend = recentExpenses.reduce((sum, exp) => sum + exp.amount, 0)
    const dailyBurnRate = recentSpend / 7
    const runwayDays = dailyBurnRate > 0 ? Math.floor(remaining / dailyBurnRate) : 999

    return {
      data: {
        budgetId: projectId, // Using project ID since budget is on project
        totalBudget: project.totalBudget,
        laborBudget: project.laborBudget || 0,
        expenseBudget: project.expenseBudget || 0,
        totalSpent,
        estimatedCost,
        actualExpenses: actualCost,
        remaining,
        percentUsed,
        dailyBurnRate,
        runwayDays,
        fiscalPeriod: project.fiscalPeriod || 'Not set',
        startDate: project.budgetStartDate || new Date(),
        endDate: project.budgetEndDate || new Date(),
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_BUDGET_OVERVIEW]', error)
    return { error: 'Failed to fetch budget overview', data: null }
  }
}

// =====================================================
// COST TREND ANALYSIS
// =====================================================

export async function getCostTrendAnalysis(projectId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized', data: null }
    }

    // Get last 12 weeks of cost history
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

    // Calculate trend direction (last 4 weeks vs previous 4 weeks)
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
    console.error('[GET_COST_TREND_ANALYSIS]', error)
    return { error: 'Failed to analyze cost trends', data: null }
  }
}

// =====================================================
// RESOURCE COST BREAKDOWN
// =====================================================

export async function getResourceCostBreakdown(projectId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized', data: null }
    }

    // Get resource allocations with user info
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

    // Sort by highest cost first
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
    console.error('[GET_RESOURCE_COST_BREAKDOWN]', error)
    return { error: 'Failed to fetch resource costs', data: null }
  }
}

// =====================================================
// EXPENSES BY CATEGORY
// =====================================================

export async function getExpensesByCategory(projectId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized', data: null }
    }

    // Get recent expenses (last 30 days)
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

    // Group by category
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
    console.error('[GET_EXPENSES_BY_CATEGORY]', error)
    return { error: 'Failed to fetch expenses', data: null }
  }
}

// =====================================================
// ROI METRICS
// =====================================================

export async function getROIMetrics(projectId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized', data: null }
    }

    // Get delivery commitments with revenue impact
    const commitments = await db.deliveryCommitment.findMany({
      where: {
        projectId,
        revenueImpact: { not: null },
      },
    })

    const totalRevenue = commitments.reduce((sum, c) => sum + (c.revenueImpact || 0), 0)
    const totalPenalty = commitments.reduce((sum, c) => sum + (c.penaltyClause || 0), 0)

    // Get total costs
    const costHistory = await db.costHistory.findMany({
      where: { projectId },
    })

    const totalCost =
      costHistory.reduce((sum, rec) => sum + (rec.actualCost || rec.estimatedCost), 0) || 1

    // Calculate ROI
    const profit = totalRevenue - totalCost
    const roiPercent = (profit / totalCost) * 100

    // Risk-adjusted revenue (revenue × delivery confidence)
    const riskAdjustedRevenue = commitments.reduce(
      (sum, c) => sum + (c.revenueImpact || 0) * (c.currentConfidence || c.initialConfidence || 1),
      0
    )

    const riskAdjustedProfit = riskAdjustedRevenue - totalCost
    const riskAdjustedROI = (riskAdjustedProfit / totalCost) * 100

    return {
      data: {
        totalRevenue,
        totalCost,
        profit,
        roiPercent,
        riskAdjustedRevenue,
        riskAdjustedProfit,
        riskAdjustedROI,
        commitmentCount: commitments.length,
        atRiskRevenue: totalRevenue - riskAdjustedRevenue,
        potentialPenalty: totalPenalty,
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_ROI_METRICS]', error)
    return { error: 'Failed to calculate ROI metrics', data: null }
  }
}

// =====================================================
// BUDGET ALERTS
// =====================================================

export async function getBudgetAlerts(projectId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized', data: null }
    }

    // Get unresolved alerts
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
    console.error('[GET_BUDGET_ALERTS]', error)
    return { error: 'Failed to fetch budget alerts', data: null }
  }
}

// =====================================================
// COST OPTIMIZATION SUGGESTIONS (From Agent Collaboration)
// =====================================================

export async function getCostOptimizationSuggestions(projectId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized', data: null }
    }

    // Import the existing cost analysis from agent-collaboration
    // For now, return mock structure that matches the expected pattern
    const resourceData = await db.resourceAllocation.findMany({
      where: { projectId },
      include: { user: true },
    })

    // Calculate potential optimizations
    const suggestions: Array<{
      type: 'REBALANCE' | 'OPTIMIZE'
      title: string
      description: string
      potentialSaving: number
      confidence: number
    }> = []

    // Check for overallocated team members
    const overallocated = resourceData.filter(
      (r) => r.allocatedHours > r.totalCapacityHours * 0.9
    )
    if (overallocated.length > 0) {
      suggestions.push({
        type: 'REBALANCE',
        title: 'Rebalance Workload',
        description: `${overallocated.length} team members are overloaded. Consider redistributing tasks.`,
        potentialSaving: overallocated.reduce((sum, r) => sum + r.hourlyRate * 5, 0), // 5 hours saved
        confidence: 85,
      })
    }

    // Check for underutilized team members
    const underutilized = resourceData.filter(
      (r) => r.totalCapacityHours > 0 && r.allocatedHours < r.totalCapacityHours * 0.5
    )
    if (underutilized.length > 0) {
      suggestions.push({
        type: 'OPTIMIZE',
        title: 'Optimize Team Capacity',
        description: `${underutilized.length} team members are underutilized. Consider reassigning or reducing allocation.`,
        potentialSaving: underutilized.reduce((sum, r) => sum + r.hourlyRate * 10, 0),
        confidence: 70,
      })
    }

    return {
      data: {
        suggestions,
        totalPotentialSaving: suggestions.reduce((sum, s) => sum + s.potentialSaving, 0),
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_COST_OPTIMIZATION_SUGGESTIONS]', error)
    return { error: 'Failed to generate optimization suggestions', data: null }
  }
}

// =====================================================
// BURN RATE MONITORING
// =====================================================

export async function getBurnRateData(projectId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized', data: null }
    }

    // Get budget overview first
    const budgetResult = await getBudgetOverview(projectId)
    if (!budgetResult.data) {
      return {
        data: null,
        error: null,
      }
    }

    const budget = budgetResult.data

    // Get last 4 weeks of spending
    const fourWeeksAgo = new Date()
    fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28)

    const recentCosts = await db.costHistory.findMany({
      where: {
        projectId,
        period: { gte: fourWeeksAgo },
      },
      orderBy: { period: 'asc' },
    })

    const weeklyBurnRate = recentCosts.map((record) => ({
      week: record.period.toISOString().split('T')[0],
      cost: record.actualCost || record.estimatedCost,
      burnRate: record.burnRate,
    }))

    return {
      data: {
        currentBurnRate: budget.dailyBurnRate,
        weeklyBurnRate,
        runwayDays: budget.runwayDays,
        budgetRemaining: budget.remaining,
        projectedDepletionDate:
          budget.runwayDays < 999
            ? new Date(Date.now() + budget.runwayDays * 24 * 60 * 60 * 1000)
            : null,
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_BURN_RATE_DATA]', error)
    return { error: 'Failed to fetch burn rate data', data: null }
  }
}
