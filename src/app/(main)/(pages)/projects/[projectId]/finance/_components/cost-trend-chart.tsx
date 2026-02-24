'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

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

type Props = {
  data: CostTrendData | null
  isLoading?: boolean
}

export default function CostTrendChart({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle>Cost Trends</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading cost trends...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.weeklyTrends.length === 0) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle>Cost Trends</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No cost history available yet.
          </div>
        </CardContent>
      </Card>
    )
  }

  const { weeklyTrends, totalEstimated, totalActual, averageVariance, trendDirection } = data

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  // Calculate max value for scaling bars
  const maxCost = Math.max(...weeklyTrends.map((w) => Math.max(w.estimated, w.actual)))

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Cost Trends</CardTitle>
            <CardDescription className="mt-2 flex items-center gap-2">
              {trendDirection === 'increasing' && (
                <>
                  <TrendingUp className="h-4 w-4" />
                  <span>Costs increasing</span>
                </>
              )}
              {trendDirection === 'decreasing' && (
                <>
                  <TrendingDown className="h-4 w-4" />
                  <span>Costs decreasing</span>
                </>
              )}
              {trendDirection === 'stable' && (
                <>
                  <Minus className="h-4 w-4" />
                  <span>Costs stable</span>
                </>
              )}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Summary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Total Estimated</p>
            <p className="text-xl font-bold">{formatCurrency(totalEstimated)}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Total Actual</p>
            <p className="text-xl font-bold">{formatCurrency(totalActual)}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Avg Variance</p>
            <p className="text-xl font-bold">{formatCurrency(averageVariance)}</p>
          </div>
        </div>

        {/* Bar Chart */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-white/60">
            <span>Last {weeklyTrends.length} Weeks</span>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded bg-white/60" />
                <span>Estimated</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded bg-white/90" />
                <span>Actual</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {weeklyTrends.map((week, index) => (
              <div key={index} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/40">
                    {new Date(week.week).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                  <span className="text-white/60">{formatCurrency(week.actual || week.estimated)}</span>
                </div>
                <div className="flex gap-1">
                  {/* Estimated bar */}
                  <div className="flex-1 h-8 rounded bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-white/60"
                      style={{ width: `${(week.estimated / maxCost) * 100}%` }}
                    />
                  </div>
                  {/* Actual bar */}
                  <div className="flex-1 h-8 rounded bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-white/90"
                      style={{ width: `${(week.actual / maxCost) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Variance Analysis */}
        {averageVariance > totalActual * 0.1 && (
          <div className="rounded-lg border border-white/30 bg-white/15 p-4">
            <p className="text-sm font-semibold">ℹ High Variance Detected</p>
            <p className="text-xs text-white/70 mt-1">
              Average variance is {((averageVariance / totalActual) * 100).toFixed(1)}% of actual
              costs. Review estimation accuracy.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
