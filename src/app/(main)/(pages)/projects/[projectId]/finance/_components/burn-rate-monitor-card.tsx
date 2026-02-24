'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Flame, Calendar } from 'lucide-react'
import { cn } from '@/lib/utils'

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
  data: BurnRateData | null
  isLoading?: boolean
}

export default function BurnRateMonitorCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Flame className="h-5 w-5" />
            Burn Rate Monitor
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading burn rate data...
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
            <Flame className="h-5 w-5" />
            Burn Rate Monitor
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No burn rate data available.
          </div>
        </CardContent>
      </Card>
    )
  }

  const { currentBurnRate, runwayDays, budgetRemaining, projectedDepletionDate, weeklyBurnRate } =
    data

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const runwayStatus =
    runwayDays < 14 ? 'critical' : runwayDays < 30 ? 'warning' : runwayDays < 60 ? 'moderate' : 'healthy'

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Flame className="h-5 w-5" />
          Burn Rate Monitor
        </CardTitle>
        <CardDescription>Real-time spending velocity</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Current Burn Rate - Hero Metric */}
        <div className="rounded-lg border-2 border-white/20 bg-white/10 p-6 text-center">
          <p className="text-xs font-semibold text-white/60 mb-2">CURRENT BURN RATE</p>
          <p className="text-4xl font-bold">{formatCurrency(currentBurnRate)}</p>
          <p className="text-sm text-white/60 mt-2">per day</p>
        </div>

        {/* Runway Indicator */}
        <div
          className={cn(
            'rounded-lg border p-6',
            runwayStatus === 'critical' && 'border-white/40 bg-white/20',
            runwayStatus === 'warning' && 'border-white/30 bg-white/15',
            runwayStatus === 'moderate' && 'border-white/20 bg-white/10',
            runwayStatus === 'healthy' && 'border-white/10 bg-white/5'
          )}
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-xs text-white/60">Runway Remaining</p>
              <p
                className={cn(
                  'text-3xl font-bold mt-1',
                  runwayStatus === 'critical' && 'font-bold',
                  runwayStatus === 'warning' && 'font-semibold'
                )}
              >
                {runwayDays >= 999 ? '∞' : runwayDays}
                {runwayDays < 999 && <span className="text-lg font-normal text-white/60"> days</span>}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-white/60">Budget Remaining</p>
              <p className="text-xl font-semibold mt-1">{formatCurrency(budgetRemaining)}</p>
            </div>
          </div>

          {/* Runway Progress Bar */}
          {runwayDays < 999 && (
            <div className="space-y-2">
              <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full',
                    runwayStatus === 'critical' && 'bg-white',
                    runwayStatus === 'warning' && 'bg-white/80',
                    runwayStatus === 'moderate' && 'bg-white/60',
                    runwayStatus === 'healthy' && 'bg-white/40'
                  )}
                  style={{ width: `${Math.min((runwayDays / 90) * 100, 100)}%` }}
                />
              </div>
              {projectedDepletionDate && (
                <div className="flex items-center gap-2 text-xs text-white/60">
                  <Calendar className="h-3 w-3" />
                  <span>
                    Projected depletion:{' '}
                    {projectedDepletionDate.toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Weekly Burn Rate Trend */}
        {weeklyBurnRate.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-white/80">WEEKLY BURN RATE TREND</p>
            <div className="space-y-2">
              {weeklyBurnRate.map((week, index) => {
                const maxCost = Math.max(...weeklyBurnRate.map((w) => w.cost || 0))
                return (
                  <div key={index} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/40">
                        {new Date(week.week).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                      <span className="text-white/60">{formatCurrency(week.cost || 0)}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-white/60 rounded-full"
                        style={{ width: `${((week.cost || 0) / maxCost) * 100}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Alerts */}
        {runwayStatus === 'critical' && (
          <div className="flex items-start gap-3 rounded-lg border-2 border-white/40 bg-white/20 p-4">
            <div>
              <p className="text-sm font-bold">⚠ Critical Runway Alert</p>
              <p className="text-xs text-white/70 mt-1">
                Less than {runwayDays} days of runway remaining. Urgent action needed to reduce burn
                rate or increase budget.
              </p>
            </div>
          </div>
        )}
        {runwayStatus === 'warning' && (
          <div className="flex items-start gap-3 rounded-lg border border-white/30 bg-white/15 p-4">
            <div>
              <p className="text-sm font-semibold">ℹ Low Runway Warning</p>
              <p className="text-xs text-white/70 mt-1">
                {runwayDays} days of runway remaining. Consider reviewing spending priorities.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
