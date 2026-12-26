'use client'

import React from 'react'
import BudgetOverviewCard from './budget-overview-card'
import CostTrendChart from './cost-trend-chart'
import BurnRateMonitorCard from './burn-rate-monitor-card'
import ResourceCostBreakdownCard from './resource-cost-breakdown-card'
import ExpenseTrackerCard from './expense-tracker-card'
import ROIMetricsCard from './roi-metrics-card'
import CostOptimizationPanel from './cost-optimization-panel'
import BudgetAlertsCard from './budget-alerts-card'
import FinancialExportCard from './financial-export-card'

type BudgetData = {
  budgetId?: string
  totalBudget: number
  totalSpent: number
  remaining: number
  percentUsed: number
  laborBudget: number
  laborSpent?: number
  expenseBudget: number
  expenseSpent?: number
  estimatedCost?: number
  actualExpenses?: number
  dailyBurnRate: number
  runwayDays: number
  budgetStatus?: 'ACTIVE' | 'DRAFT' | 'COMPLETED' | 'ARCHIVED'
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

type ROIData = {
  totalRevenue: number
  totalCost: number
  profit: number
  roiPercent: number
  riskAdjustedRevenue: number
  riskAdjustedProfit: number
  riskAdjustedROI: number
  commitmentCount: number
  atRiskRevenue: number
  potentialPenalty: number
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

type OptimizationData = {
  suggestions: Array<{
    type: 'REBALANCE' | 'OPTIMIZE'
    title: string
    description: string
    potentialSaving: number
    confidence: number
  }>
  totalPotentialSaving: number
}

type BurnRateData = {
  currentBurnRate: number
  weeklyBurnRate: Array<{
    week: string
    cost?: number
    burnRate: number
  }>
  runwayDays: number
  budgetRemaining: number
  projectedDepletionDate: Date | null
}

type Props = {
  projectId: string
  budgetData: BudgetData | null
  costTrendData: CostTrendData | null
  resourceCostData: ResourceCostData | null
  expensesData: ExpenseData | null
  roiData: ROIData | null
  alertsData: AlertData | null
  optimizationData: OptimizationData | null
  burnRateData: BurnRateData | null
}

const FinanceDashboardClient = ({
  projectId,
  budgetData,
  costTrendData,
  resourceCostData,
  expensesData,
  roiData,
  alertsData,
  optimizationData,
  burnRateData,
}: Props) => {
  return (
    <div className="p-6 space-y-6">
      {/* Hero: Budget Overview */}
      <BudgetOverviewCard data={budgetData} />

      {/* Row 1: Cost Trends + Burn Rate */}
      <div className="grid gap-6 md:grid-cols-2">
        <CostTrendChart data={costTrendData} />
        <BurnRateMonitorCard data={burnRateData} />
      </div>

      {/* Row 2: Resource Costs + Expenses */}
      <div className="grid gap-6 md:grid-cols-2">
        <ResourceCostBreakdownCard data={resourceCostData} />
        <ExpenseTrackerCard projectId={projectId} data={expensesData} />
      </div>

      {/* Row 3: ROI + Optimization */}
      <div className="grid gap-6 md:grid-cols-2">
        <ROIMetricsCard data={roiData} />
        <CostOptimizationPanel data={optimizationData} />
      </div>

      {/* Row 4: Alerts + Export */}
      <div className="grid gap-6 md:grid-cols-2">
        <BudgetAlertsCard data={alertsData} />
        <FinancialExportCard projectId={projectId} />
      </div>
    </div>
  )
}

export default FinanceDashboardClient
