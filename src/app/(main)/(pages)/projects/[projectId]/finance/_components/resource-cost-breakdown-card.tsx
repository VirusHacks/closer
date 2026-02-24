'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Users, Activity } from 'lucide-react'
import { cn } from '@/lib/utils'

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

type Props = {
  data: ResourceCostData | null
  isLoading?: boolean
}

export default function ResourceCostBreakdownCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Resource Costs
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading resource data...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.teamCosts.length === 0) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Resource Costs
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No team resource data available.
          </div>
        </CardContent>
      </Card>
    )
  }

  const { teamCosts, totalLaborCost, avgUtilization, avgBurnoutRisk, teamSize } = data

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Resource Cost Breakdown
        </CardTitle>
        <CardDescription>{teamSize} team members</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Summary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Total Labor Cost</p>
            <p className="text-xl font-bold">{formatCurrency(totalLaborCost)}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Avg Utilization</p>
            <p className="text-xl font-bold">{avgUtilization}%</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Avg Burnout Risk</p>
            <p className={cn('text-xl font-bold', avgBurnoutRisk >= 70 && 'font-bold')}>
              {avgBurnoutRisk}%
            </p>
          </div>
        </div>

        {/* Team Member Breakdown */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-white/80">TEAM MEMBER COSTS</p>
            <p className="text-xs text-white/40">Sorted by cost</p>
          </div>
          <div className="space-y-2 max-h-[400px] overflow-y-auto">
            {teamCosts.map((member, index) => {
              const utilizationStatus =
                member.utilization > 90
                  ? 'overloaded'
                  : member.utilization < 50
                    ? 'underutilized'
                    : 'optimal'

              return (
                <div key={member.userId} className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold">{member.userName}</p>
                        {index === 0 && (
                          <span className="text-[10px] px-2 py-0.5 rounded border border-white/20 bg-white/10 font-semibold">
                            HIGHEST
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/60 mt-0.5">
                        {formatCurrency(member.hourlyRate)}/hr • {member.allocatedHours.toFixed(0)} hrs
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold">{formatCurrency(member.totalCost)}</p>
                    </div>
                  </div>

                  {/* Utilization Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-white/60">Utilization</span>
                      <span
                        className={cn(
                          'font-semibold',
                          utilizationStatus === 'overloaded' && 'font-bold',
                          utilizationStatus === 'underutilized' && 'text-white/60'
                        )}
                      >
                        {member.utilization}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          utilizationStatus === 'overloaded' && 'bg-white',
                          utilizationStatus === 'optimal' && 'bg-white/60',
                          utilizationStatus === 'underutilized' && 'bg-white/30'
                        )}
                        style={{ width: `${Math.min(member.utilization, 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Burnout Risk Indicator */}
                  {member.burnoutRisk >= 70 && (
                    <div className="mt-2 flex items-center gap-2 text-xs">
                      <Activity className="h-3 w-3" />
                      <span className={cn('font-semibold', member.burnoutRisk >= 85 && 'font-bold')}>
                        {member.burnoutRisk >= 85 ? '⚠ High' : 'ℹ Elevated'} burnout risk ({member.burnoutRisk}
                        %)
                      </span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Insights */}
        {avgUtilization > 85 && (
          <div className="rounded-lg border border-white/30 bg-white/15 p-4">
            <p className="text-sm font-semibold">ℹ High Team Utilization</p>
            <p className="text-xs text-white/70 mt-1">
              Average utilization is {avgUtilization}%. Consider hiring or redistributing workload.
            </p>
          </div>
        )}
        {avgBurnoutRisk >= 70 && (
          <div className="rounded-lg border border-white/30 bg-white/15 p-4">
            <p className="text-sm font-semibold">⚠ Burnout Risk Alert</p>
            <p className="text-xs text-white/70 mt-1">
              Team burnout risk is at {avgBurnoutRisk}%. Review workload distribution immediately.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
