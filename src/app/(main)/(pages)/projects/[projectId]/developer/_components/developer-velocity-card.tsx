'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { TrendingUp, TrendingDown, Minus, Activity } from 'lucide-react'
import { cn } from '@/lib/utils'

type VelocityData = {
  weeklyData: Array<{
    weekStart: string
    weekEnd: string
    tasksCompleted: number
    teamAvg: number
  }>
  currentSprintCompleted: number
  trendPercentage: number
  averageTasksPerWeek: number
}

type Props = {
  data: VelocityData | null
  isLoading?: boolean
  projectKey: string
}

export default function DeveloperVelocityCard({ data, isLoading, projectKey }: Props) {
  if (isLoading) {
    return (
      <Card className="col-span-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            Developer Velocity
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-12 text-sm text-white/60">
            Loading velocity data...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data) {
    return (
      <Card className="col-span-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5" />
            Developer Velocity
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-12 text-sm text-white/60">
            No velocity data available yet
          </div>
        </CardContent>
      </Card>
    )
  }

  const { weeklyData, currentSprintCompleted, trendPercentage, averageTasksPerWeek } = data

  // Determine trend icon and label
  const getTrendIcon = () => {
    if (trendPercentage > 5) return <TrendingUp className="h-4 w-4" />
    if (trendPercentage < -5) return <TrendingDown className="h-4 w-4" />
    return <Minus className="h-4 w-4" />
  }

  const getTrendLabel = () => {
    if (trendPercentage > 5) return 'Improving'
    if (trendPercentage < -5) return 'Declining'
    return 'Stable'
  }

  // Calculate max for chart scaling
  const allValues = weeklyData.flatMap(w => [w.tasksCompleted, w.teamAvg])
  const maxValue = Math.max(...allValues, 1)

  return (
    <Card className="col-span-full border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <Activity className="h-5 w-5" />
          Developer Velocity
        </CardTitle>
        <CardDescription>Your productivity trend over the last 8 weeks</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Key Metrics Row */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Current Sprint */}
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-white/60 mb-1">Current Sprint</p>
            <p className="text-3xl font-bold">{currentSprintCompleted}</p>
            <p className="text-xs text-white/60 mt-1">tasks completed</p>
          </div>

          {/* Average Tasks/Week */}
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-white/60 mb-1">Average Per Week</p>
            <p className="text-3xl font-bold">{averageTasksPerWeek}</p>
            <p className="text-xs text-white/60 mt-1">tasks</p>
          </div>

          {/* Trend */}
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-white/60 mb-1">Velocity Trend</p>
            <div className="flex items-center gap-2">
              <p className="text-3xl font-bold">{Math.abs(trendPercentage)}%</p>
              {getTrendIcon()}
            </div>
            <p className="text-xs text-white/60 mt-1">{getTrendLabel()}</p>
          </div>
        </div>

        {/* Velocity Chart */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold">Weekly Performance</h4>
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded-sm bg-white" />
                <span className="text-white/60">You</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-3 w-3 rounded-sm bg-white/30" />
                <span className="text-white/60">Team Avg</span>
              </div>
            </div>
          </div>

          {/* Bar Chart */}
          <div className="space-y-3">
            {weeklyData.map((week, index) => {
              const weekLabel = new Date(week.weekStart).toLocaleDateString('en-US', { 
                month: 'short', 
                day: 'numeric' 
              })
              
              // Calculate bar widths as percentage
              const myWidth = (week.tasksCompleted / maxValue) * 100
              const teamWidth = (week.teamAvg / maxValue) * 100

              return (
                <div key={index} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white/60 w-20">{weekLabel}</span>
                    <div className="flex gap-4 items-center">
                      <span className="text-white/80 w-8 text-right">{week.tasksCompleted}</span>
                      <span className="text-white/40 w-8 text-right">{Math.round(week.teamAvg * 10) / 10}</span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {/* User's bar */}
                    <div className="h-6 rounded bg-white transition-all" style={{ width: `${myWidth}%` }} />
                    {/* Team avg bar (overlay or side-by-side) */}
                    <div className="h-6 rounded bg-white/30 transition-all" style={{ width: `${teamWidth}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* AI Insight */}
        {trendPercentage > 10 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">✓ Strong Performance</p>
            <p className="text-white/70 mt-1">
              You're {trendPercentage}% more productive than your earlier pace. Keep up the excellent work!
            </p>
          </div>
        )}
        {trendPercentage < -10 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">⚠ Velocity Decline Detected</p>
            <p className="text-white/70 mt-1">
              Your velocity has decreased by {Math.abs(trendPercentage)}%. Consider reviewing your workload or blockers.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
