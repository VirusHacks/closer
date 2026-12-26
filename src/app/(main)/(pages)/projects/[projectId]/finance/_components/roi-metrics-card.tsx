'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { TrendingUp, AlertTriangle } from 'lucide-react'
import { cn } from '@/lib/utils'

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

type Props = {
  data: ROIData | null
  isLoading?: boolean
}

export default function ROIMetricsCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            ROI & Revenue
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading ROI data...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.commitmentCount === 0) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            ROI & Revenue
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No delivery commitments with revenue data.
          </div>
        </CardContent>
      </Card>
    )
  }

  const {
    totalRevenue,
    totalCost,
    profit,
    roiPercent,
    riskAdjustedRevenue,
    riskAdjustedProfit,
    riskAdjustedROI,
    commitmentCount,
    atRiskRevenue,
    potentialPenalty,
  } = data

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const roiStatus =
    roiPercent < 0 ? 'negative' : roiPercent < 15 ? 'low' : roiPercent < 30 ? 'moderate' : 'healthy'

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5" />
          ROI & Revenue
        </CardTitle>
        <CardDescription>{commitmentCount} active commitments</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* ROI Hero Metric */}
        <div
          className={cn(
            'rounded-lg border-2 p-6 text-center',
            roiStatus === 'negative' && 'border-white/40 bg-white/20',
            roiStatus === 'low' && 'border-white/30 bg-white/15',
            roiStatus === 'moderate' && 'border-white/20 bg-white/10',
            roiStatus === 'healthy' && 'border-white/10 bg-white/5'
          )}
        >
          <p className="text-xs font-semibold text-white/60 mb-2">RETURN ON INVESTMENT</p>
          <p
            className={cn(
              'text-4xl font-bold',
              roiStatus === 'negative' && 'font-bold',
              roiStatus === 'low' && 'font-semibold'
            )}
          >
            {roiPercent > 0 && '+'}
            {roiPercent.toFixed(1)}%
          </p>
          <p className="text-sm text-white/60 mt-2">
            {roiStatus === 'negative' && '✗ Negative ROI'}
            {roiStatus === 'low' && 'ℹ Low ROI'}
            {roiStatus === 'moderate' && '✓ Moderate ROI'}
            {roiStatus === 'healthy' && '✓ Healthy ROI'}
          </p>
        </div>

        {/* Revenue vs Cost */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Total Revenue</p>
            <p className="text-xl font-bold">{formatCurrency(totalRevenue)}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Total Cost</p>
            <p className="text-xl font-bold">{formatCurrency(totalCost)}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Net Profit</p>
            <p className={cn('text-xl font-bold', profit < 0 && 'text-white/60')}>
              {formatCurrency(Math.abs(profit))}
            </p>
          </div>
        </div>

        {/* Risk-Adjusted Metrics */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-white/80">RISK-ADJUSTED PROJECTIONS</p>

          <div className="rounded-lg border border-white/20 bg-white/10 p-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-white/60 mb-1">Risk-Adjusted Revenue</p>
                <p className="text-lg font-semibold">{formatCurrency(riskAdjustedRevenue)}</p>
              </div>
              <div>
                <p className="text-xs text-white/60 mb-1">Risk-Adjusted ROI</p>
                <p className="text-lg font-semibold">
                  {riskAdjustedROI > 0 && '+'}
                  {riskAdjustedROI.toFixed(1)}%
                </p>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between text-sm">
                <span className="text-white/60">Revenue at Risk</span>
                <span className="font-semibold">{formatCurrency(atRiskRevenue)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Visual Comparison */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/60">Revenue vs Cost</span>
            <span className="text-white/60">
              {((totalRevenue / (totalRevenue + totalCost)) * 100).toFixed(0)}% revenue
            </span>
          </div>
          <div className="h-8 w-full rounded-lg bg-white/10 overflow-hidden flex">
            <div
              className="bg-white/60 flex items-center justify-center text-xs font-semibold"
              style={{ width: `${(totalRevenue / (totalRevenue + totalCost)) * 100}%` }}
            >
              {totalRevenue > totalCost * 0.3 && 'Revenue'}
            </div>
            <div
              className="bg-white/30 flex items-center justify-center text-xs font-semibold"
              style={{ width: `${(totalCost / (totalRevenue + totalCost)) * 100}%` }}
            >
              {totalCost > totalRevenue * 0.3 && 'Cost'}
            </div>
          </div>
        </div>

        {/* Alerts */}
        {atRiskRevenue > totalRevenue * 0.2 && (
          <div className="flex items-start gap-3 rounded-lg border border-white/30 bg-white/15 p-4">
            <AlertTriangle className="h-5 w-5 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold">ℹ Revenue Risk Alert</p>
              <p className="text-xs text-white/70 mt-1">
                {formatCurrency(atRiskRevenue)} ({((atRiskRevenue / totalRevenue) * 100).toFixed(0)}%
                of revenue) is at risk due to delivery uncertainty.
              </p>
            </div>
          </div>
        )}
        {potentialPenalty > 0 && (
          <div className="flex items-start gap-3 rounded-lg border border-white/30 bg-white/15 p-4">
            <AlertTriangle className="h-5 w-5 flex-shrink-0" />
            <div>
              <p className="text-sm font-semibold">ℹ Penalty Exposure</p>
              <p className="text-xs text-white/70 mt-1">
                Potential penalties: {formatCurrency(potentialPenalty)} if commitments are missed.
              </p>
            </div>
          </div>
        )}
        {profit < 0 && (
          <div className="flex items-start gap-3 rounded-lg border-2 border-white/40 bg-white/20 p-4">
            <div>
              <p className="text-sm font-bold">⚠ Project is Running at a Loss</p>
              <p className="text-xs text-white/70 mt-1">
                Current costs exceed revenue by {formatCurrency(Math.abs(profit))}. Review budget and
                delivery commitments.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
