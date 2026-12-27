'use client'

import React from 'react'
import BudgetOverviewCard from './budget-overview-card'
import CostTrendChart from './cost-trend-chart'
import ResourceCostBreakdownCard from './resource-cost-breakdown-card'
import ExpenseTrackerCard from './expense-tracker-card'
import BudgetAlertsCard from './budget-alerts-card'
import FinancialExportCard from './financial-export-card'

type BudgetData = {
  budgetId?: string
  totalBudget: number
  hasHourlyRates: boolean
  weeklyTeamCost: number | null
  totalSpent: number | null
  remaining: number | null
  percentUsed: number | null
  laborBudget: number
  expenseBudget: number
  estimatedCost?: number | null
  actualExpenses?: number
  costBasis?: string
  fiscalPeriod?: string
  startDate?: Date
  endDate?: Date
}

type CostTrendData = {
  weeklyTrends: Array<{
    week: string
    estimated: number
    actual: number
    variance: number
    laborCost?: number
    expenseCost?: number
  }>
  totalEstimated: number
  totalActual: number
  averageVariance: number
  trendDirection: 'increasing' | 'decreasing' | 'stable'
}

type ResourceCostData = {
  teamCosts: Array<{
    userId: string
    userName: string
    hourlyRate: number
    allocatedHours: number
    totalCost: number
    utilization: number
    burnoutRisk: number
  }>
  totalLaborCost: number
  avgUtilization: number
  avgBurnoutRisk: number
  teamSize?: number
}

type ExpenseData = {
  recentExpenses: Array<{
    id: string
    category: string
    description: string
    amount: number
    date: Date
    status: string
  }>
  categoryBreakdown: Array<{
    category: string
    total: number
    count: number
  }>
  totalExpenses: number
  expenseCount: number
}

type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
type AlertType =
  | 'BUDGET_OVERRUN'
  | 'THRESHOLD_WARNING'
  | 'HIGH_BURN_RATE'
  | 'LOW_RUNWAY'
  | 'COST_ANOMALY'
  | 'DELIVERY_SLIP'
  | 'MARGIN_RISK'

type AlertAlert = {
  id: string
  type: AlertType
  severity: AlertSeverity
  message: string
  threshold: number | null
  currentValue: number | null
  triggeredAt: Date
}

type AlertData = {
  alerts: AlertAlert[]
  criticalCount: number
  highCount: number
  mediumCount: number
}

type Props = {
  projectId: string
  budgetData: BudgetData | null
  costTrendData: CostTrendData | null
  resourceCostData: ResourceCostData | null
  expensesData: ExpenseData | null
  alertsData: AlertData | null
}

const FinanceDashboardClient = ({
  projectId,
  budgetData,
  costTrendData,
  resourceCostData,
  expensesData,
  alertsData,
}: Props) => {
  return (
    <div className="p-6 space-y-6">
      <BudgetOverviewCard data={budgetData} />

      <div className="grid gap-6 md:grid-cols-2">
        <CostTrendChart data={costTrendData} />
        <ResourceCostBreakdownCard data={resourceCostData} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <ExpenseTrackerCard projectId={projectId} data={expensesData} />
        <BudgetAlertsCard data={alertsData} />
      </div>

      <FinancialExportCard projectId={projectId} />
    </div>
  )
}

export default FinanceDashboardClient
