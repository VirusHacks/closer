'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Clock, Zap, TrendingUp } from 'lucide-react'
import { cn } from '@/lib/utils'

type FocusTimeData = {
  deepWorkHoursThisWeek: number
  avgContextSwitchesPerDay: number
  mostProductiveHour: number
  productivityHeatmap: { [hour: number]: number }
}

type Props = {
  data: FocusTimeData | null
  isLoading?: boolean
}

export default function FocusTimeCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Focus Time Protector
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading analysis...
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
            <Clock className="h-5 w-5" />
            Focus Time Protector
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No focus data available
          </div>
        </CardContent>
      </Card>
    )
  }

  const { deepWorkHoursThisWeek, avgContextSwitchesPerDay, mostProductiveHour, productivityHeatmap } = data

  // Convert productivityHeatmap object to 24-hour array
  const hourlyProductivity = Array.from({ length: 24 }, (_, hour) => productivityHeatmap[hour] || 0)

  const formatHour = (hour: number) => {
    if (hour === 0) return '12am'
    if (hour < 12) return `${hour}am`
    if (hour === 12) return '12pm'
    return `${hour - 12}pm`
  }

  const maxProductivity = Math.max(...hourlyProductivity)

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Clock className="h-5 w-5" />
          Focus Time Protector
        </CardTitle>
        <CardDescription>Deep work & productivity insights</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Key Metrics */}
        <div className="grid grid-cols-1 gap-4">
          {/* Deep Work Hours */}
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-3">
              <Zap className="h-4 w-4 text-white/60" />
              <div>
                <p className="text-xs text-white/60">Deep Work Hours</p>
                <p className="text-sm font-semibold mt-0.5">This week</p>
              </div>
            </div>
            <p className="text-2xl font-bold">{deepWorkHoursThisWeek}h</p>
          </div>

          {/* Context Switches */}
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-3">
              <TrendingUp className="h-4 w-4 text-white/60" />
              <div>
                <p className="text-xs text-white/60">Context Switches</p>
                <p className="text-sm font-semibold mt-0.5">Per day average</p>
              </div>
            </div>
            <p className="text-2xl font-bold">{avgContextSwitchesPerDay}</p>
          </div>

          {/* Most Productive Hour */}
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-3">
              <Clock className="h-4 w-4 text-white/60" />
              <div>
                <p className="text-xs text-white/60">Peak Focus Time</p>
                <p className="text-sm font-semibold mt-0.5">Most productive</p>
              </div>
            </div>
            <p className="text-2xl font-bold">{formatHour(mostProductiveHour)}</p>
          </div>
        </div>

        {/* Productivity Heatmap */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-white/80">24-HOUR PRODUCTIVITY HEATMAP</p>
          <div className="grid grid-cols-12 gap-1">
            {hourlyProductivity.map((productivity, hour) => (
              <div
                key={hour}
                className={cn(
                  'aspect-square rounded-sm transition-all',
                  productivity === 0 && 'bg-white/5',
                  productivity > 0 && productivity <= maxProductivity * 0.25 && 'bg-white/20',
                  productivity > maxProductivity * 0.25 && productivity <= maxProductivity * 0.5 && 'bg-white/40',
                  productivity > maxProductivity * 0.5 && productivity <= maxProductivity * 0.75 && 'bg-white/60',
                  productivity > maxProductivity * 0.75 && 'bg-white/100'
                )}
                title={`${formatHour(hour)}: ${productivity} commits`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between text-[10px] text-white/40">
            <span>12am</span>
            <span>6am</span>
            <span>12pm</span>
            <span>6pm</span>
            <span>11pm</span>
          </div>
        </div>

        {/* AI Insight */}
        {avgContextSwitchesPerDay < 5 && deepWorkHoursThisWeek > 15 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">✓ Excellent Focus Discipline</p>
            <p className="text-white/70 mt-1">
              You're maintaining great focus with minimal context switches. Keep it up!
            </p>
          </div>
        )}
        {mostProductiveHour && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">ℹ Peak Performance Window</p>
            <p className="text-white/70 mt-1">
              You're most productive around {formatHour(mostProductiveHour)}. Schedule your most important work during this time.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
