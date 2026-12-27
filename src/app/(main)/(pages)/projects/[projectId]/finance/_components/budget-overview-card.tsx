'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DollarSign, TrendingDown, TrendingUp, Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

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

type Props = {
  data: BudgetData | null
  isLoading?: boolean
}

export default function BudgetOverviewCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Budget Overview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading budget data...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5" />
            Budget Overview
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            Not known: no budget is set for this project.
          </div>
        </CardContent>
      </Card>
    )
  }

  const {
    totalBudget,
    laborBudget,
    expenseBudget,
    hasHourlyRates,
    weeklyTeamCost,
    totalSpent,
    remaining,
    percentUsed,
    actualExpenses,
    costBasis,
    fiscalPeriod,
  } = data

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const budgetStatus =
    percentUsed === null
      ? 'unknown'
      : percentUsed >= 90
        ? 'critical'
        : percentUsed >= 75
          ? 'warning'
          : percentUsed >= 50
            ? 'moderate'
            : 'healthy'

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Budget Overview
            </CardTitle>
            <CardDescription className="mt-2 flex items-center gap-2">
              <Calendar className="h-3 w-3" />
              {fiscalPeriod || 'Current Period'}
            </CardDescription>
          </div>
          <div
            className={cn(
              'rounded-lg border px-4 py-2',
              budgetStatus === 'critical' && 'border-white/40 bg-white/20',
              budgetStatus === 'warning' && 'border-white/30 bg-white/15',
              budgetStatus === 'moderate' && 'border-white/20 bg-white/10',
              (budgetStatus === 'healthy' || budgetStatus === 'unknown') && 'border-white/10 bg-white/5'
            )}
          >
            <p
              className={cn(
                'text-xs text-white/60',
                budgetStatus === 'critical' && 'font-bold text-white',
                budgetStatus === 'warning' && 'font-semibold text-white/90'
              )}
            >
              {percentUsed !== null ? `${percentUsed.toFixed(1)}% Used` : 'Rates not set'}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="rounded-lg border-2 border-white/20 bg-white/10 p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <p className="text-xs font-semibold text-white/60 mb-2">TOTAL BUDGET</p>
              <p className="text-3xl font-bold">{formatCurrency(totalBudget)}</p>
            </div>

            <div className="text-center">
              <p className="text-xs font-semibold text-white/60 mb-2">
                {hasHourlyRates ? 'COST SO FAR (ESTIMATED)' : 'COST SO FAR'}
              </p>
              {totalSpent !== null ? (
                <>
                  <p className="text-3xl font-bold">{formatCurrency(totalSpent)}</p>
                  <div className="flex items-center justify-center gap-1 mt-2">
                    {totalSpent > totalBudget ? (
                      <>
                        <TrendingUp className="h-4 w-4 text-white" />
                        <span className="text-xs font-bold">OVER BUDGET</span>
                      </>
                    ) : (
                      <span className="text-xs text-white/60">
                        {percentUsed !== null ? `${percentUsed.toFixed(1)}% of budget` : ''}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-white/70 mt-2">
                  Not known: no hourly rates set
                  {actualExpenses ? ` (${formatCurrency(actualExpenses)} in approved expenses)` : ''}
                </p>
              )}
            </div>

            <div className="text-center">
              <p className="text-xs font-semibold text-white/60 mb-2">REMAINING</p>
              {remaining !== null ? (
                <>
                  <p className={cn('text-3xl font-bold', remaining < 0 && 'text-white/60')}>
                    {formatCurrency(Math.abs(remaining))}
                  </p>
                  <div className="flex items-center justify-center gap-1 mt-2">
                    {remaining < 0 ? (
                      <>
                        <TrendingDown className="h-4 w-4" />
                        <span className="text-xs font-semibold">Deficit</span>
                      </>
                    ) : (
                      <span className="text-xs text-white/60">
                        {percentUsed !== null ? `${(100 - percentUsed).toFixed(1)}% left` : ''}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-white/70 mt-2">Not known: no hourly rates set</p>
              )}
            </div>
          </div>

          {percentUsed !== null && (
            <div className="mt-6">
              <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all',
                    budgetStatus === 'critical' && 'bg-white',
                    budgetStatus === 'warning' && 'bg-white/80',
                    budgetStatus === 'moderate' && 'bg-white/60',
                    budgetStatus === 'healthy' && 'bg-white/40'
                  )}
                  style={{ width: `${Math.min(percentUsed, 100)}%` }}
                />
              </div>
            </div>
          )}

          {costBasis && hasHourlyRates && (
            <p className="mt-3 text-xs text-white/50 text-center">{costBasis}</p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-white/60">Weekly Team Cost</p>
            <p className="text-lg font-semibold mt-1">
              {weeklyTeamCost !== null ? `${formatCurrency(weeklyTeamCost)}/wk` : 'Not known'}
            </p>
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/60">Labor Budget</p>
                <p className="text-lg font-semibold mt-1">{formatCurrency(laborBudget)}</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold">
                  {totalBudget > 0 ? ((laborBudget / totalBudget) * 100).toFixed(0) : 0}%
                </p>
                <p className="text-xs text-white/40">of total</p>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/60">Expense Budget</p>
                <p className="text-lg font-semibold mt-1">{formatCurrency(expenseBudget)}</p>
              </div>
              <div className="text-right">
                <p className="text-xl font-bold">
                  {totalBudget > 0 ? ((expenseBudget / totalBudget) * 100).toFixed(0) : 0}%
                </p>
                <p className="text-xs text-white/40">of total</p>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
