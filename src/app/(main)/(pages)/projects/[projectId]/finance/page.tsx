import React, { Suspense } from 'react'
import { getProjectById } from '../../_actions/project-actions'
import { notFound } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DollarSign, ArrowLeft, Loader2 } from 'lucide-react'
import Link from 'next/link'
import {
  getBudgetOverview,
  getCostTrendAnalysis,
  getResourceCostBreakdown,
  getExpensesByCategory,
  getROIMetrics,
  getBudgetAlerts,
  getCostOptimizationSuggestions,
  getBurnRateData,
} from './_actions/finance-actions'
import FinanceDashboardClient from './_components/finance-dashboard-client'
import BudgetConfigButton from './_components/budget-config-button'
import { getLatestEventByType, getRoleFeedEvents } from '@/lib/network'
import { FinanceCostCard } from '@/components/network/role-cards'
import { NetworkFeed } from '@/components/network/network-feed'

type Props = {
  params: { projectId: string }
}

const FinanceDashboardContent = async ({ projectId }: { projectId: string }) => {
  // Fetch all finance data in parallel
  const [
    budgetResult,
    costTrendResult,
    resourceCostResult,
    expensesResult,
    roiResult,
    alertsResult,
    optimizationResult,
    burnRateResult,
    latestCost,
    financeFeedEvents,
  ] = await Promise.all([
    getBudgetOverview(projectId),
    getCostTrendAnalysis(projectId),
    getResourceCostBreakdown(projectId),
    getExpensesByCategory(projectId),
    getROIMetrics(projectId),
    getBudgetAlerts(projectId),
    getCostOptimizationSuggestions(projectId),
    getBurnRateData(projectId),
    getLatestEventByType(projectId, 'COST_ASSESSED').catch(() => null),
    getRoleFeedEvents(projectId, 'FINANCE', 6).catch(() => []),
  ])

  return (
    <>
      <div className="grid grid-cols-1 gap-4 px-6 pt-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <FinanceCostCard projectId={projectId} event={latestCost} />
        <NetworkFeed
          projectId={projectId}
          events={financeFeedEvents}
          title="Finance network feed"
        />
      </div>
      <FinanceDashboardClient
        projectId={projectId}
        budgetData={budgetResult.data}
        costTrendData={costTrendResult.data}
        resourceCostData={resourceCostResult.data}
        expensesData={expensesResult.data}
        roiData={roiResult.data}
        alertsData={alertsResult.data}
        optimizationData={optimizationResult.data}
        burnRateData={burnRateResult.data}
      />
    </>
  )
}

const FinanceDashboard = async ({ params }: Props) => {
  const { data: project, error } = await getProjectById(params.projectId)

  if (error || !project) {
    notFound()
  }

  return (
    <div className="flex flex-col relative">
      <div className="sticky top-0 z-[10] p-6 bg-background/50 backdrop-blur-lg border-b border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/projects">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/10 border border-white/20">
                <DollarSign className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold">Finance Dashboard</h1>
                  <Badge variant="secondary" className="font-mono text-sm">
                    {project.key}
                  </Badge>
                </div>
                <p className="text-muted-foreground text-sm">
                  {project.name} — Budget tracking, cost analysis & optimization
                </p>
              </div>
            </div>
          </div>
          <BudgetConfigButton 
            projectId={params.projectId}
            currentBudget={{
              totalBudget: project.totalBudget || undefined,
              laborBudget: project.laborBudget || undefined,
              expenseBudget: project.expenseBudget || undefined,
              fiscalPeriod: project.fiscalPeriod || undefined,
              budgetStartDate: project.budgetStartDate || undefined,
              budgetEndDate: project.budgetEndDate || undefined,
            }}
          />
        </div>
      </div>

      <Suspense
        fallback={
          <div className="flex items-center justify-center flex-1 py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <FinanceDashboardContent projectId={params.projectId} />
      </Suspense>
    </div>
  )
}

export default FinanceDashboard
