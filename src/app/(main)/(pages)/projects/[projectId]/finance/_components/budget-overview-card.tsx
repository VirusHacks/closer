'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DollarSign, TrendingDown, TrendingUp, Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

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
            No budget configured. Create a budget to track finances.
          </div>
        </CardContent>
      </Card>
    )
  }

  const {
    totalBudget,
    laborBudget,
    expenseBudget,
    totalSpent,
    remaining,
    percentUsed,
    dailyBurnRate,
    runwayDays,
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
    percentUsed >= 90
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
              budgetStatus === 'healthy' && 'border-white/10 bg-white/5'
            )}
          >
            <p
              className={cn(
                'text-xs text-white/60',
                budgetStatus === 'critical' && 'font-bold text-white',
                budgetStatus === 'warning' && 'font-semibold text-white/90'
              )}
            >
              {percentUsed.toFixed(1)}% Used
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Main Budget Display */}
        <div className="rounded-lg border-2 border-white/20 bg-white/10 p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Total Budget */}
            <div className="text-center">
              <p className="text-xs font-semibold text-white/60 mb-2">TOTAL BUDGET</p>
              <p className="text-3xl font-bold">{formatCurrency(totalBudget)}</p>
            </div>

            {/* Total Spent */}
            <div className="text-center">
              <p className="text-xs font-semibold text-white/60 mb-2">TOTAL SPENT</p>
              <p className="text-3xl font-bold">{formatCurrency(totalSpent)}</p>
              <div className="flex items-center justify-center gap-1 mt-2">
                {totalSpent > totalBudget ? (
                  <>
                    <TrendingUp className="h-4 w-4 text-white" />
                    <span className="text-xs font-bold">OVER BUDGET</span>
                  </>
                ) : (
                  <span className="text-xs text-white/60">{percentUsed.toFixed(1)}% of budget</span>
                )}
              </div>
            </div>

            {/* Remaining */}
            <div className="text-center">
              <p className="text-xs font-semibold text-white/60 mb-2">REMAINING</p>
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
                  <span className="text-xs text-white/60">{(100 - percentUsed).toFixed(1)}% left</span>
                )}
              </div>
            </div>
          </div>

          {/* Progress Bar */}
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
        </div>

        {/* Budget Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Labor Budget */}
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/60">Labor Budget</p>
                <p className="text-lg font-semibold mt-1">{formatCurrency(laborBudget)}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold">
                  {totalBudget > 0 ? ((laborBudget / totalBudget) * 100).toFixed(0) : 0}%
                </p>
                <p className="text-xs text-white/40">of total</p>
              </div>
            </div>
          </div>

          {/* Expense Budget */}
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-white/60">Expense Budget</p>
                <p className="text-lg font-semibold mt-1">{formatCurrency(expenseBudget)}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold">
                  {totalBudget > 0 ? ((expenseBudget / totalBudget) * 100).toFixed(0) : 0}%
                </p>
                <p className="text-xs text-white/40">of total</p>
              </div>
            </div>
          </div>
        </div>

        {/* Burn Rate & Runway */}
        <div className="rounded-lg border border-white/20 bg-white/10 p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-semibold text-white/80 mb-2">DAILY BURN RATE</p>
              <p className="text-2xl font-bold">{formatCurrency(dailyBurnRate)}/day</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-white/80 mb-2">RUNWAY</p>
              <p className="text-2xl font-bold">
                {runwayDays >= 999 ? '∞' : runwayDays}{' '}
                {runwayDays < 999 && <span className="text-sm font-normal text-white/60">days</span>}
              </p>
            </div>
          </div>
        </div>

        {/* Alert Messages */}
        {percentUsed >= 90 && (
          <div className="flex items-start gap-3 rounded-lg border-2 border-white/40 bg-white/20 p-4">
            <div>
              <p className="text-sm font-bold">⚠ Critical Budget Alert</p>
              <p className="text-xs text-white/70 mt-1">
                Budget is {percentUsed.toFixed(1)}% depleted. Immediate action required.
              </p>
            </div>
          </div>
        )}
        {percentUsed >= 75 && percentUsed < 90 && (
          <div className="flex items-start gap-3 rounded-lg border border-white/30 bg-white/15 p-4">
            <div>
              <p className="text-sm font-semibold">ℹ Budget Warning</p>
              <p className="text-xs text-white/70 mt-1">
                Budget is {percentUsed.toFixed(1)}% used. Consider reviewing spending.
              </p>
            </div>
          </div>
        )}
        {runwayDays < 30 && runwayDays >= 0 && (
          <div className="flex items-start gap-3 rounded-lg border border-white/30 bg-white/15 p-4">
            <div>
              <p className="text-sm font-semibold">ℹ Low Runway Alert</p>
              <p className="text-xs text-white/70 mt-1">
                Only {runwayDays} days of runway remaining at current burn rate.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
