'use client'

import React from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  TrendingUp,
  TrendingDown,
  Activity,
  BarChart3,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type SprintVelocity = {
  sprintName: string
  completed: number
  committed: number
}

type Props = {
  projectId: string
  velocityData: SprintVelocity[]
  averageVelocity: number
  trend: 'up' | 'down' | 'stable'
}

const VelocityChartCard = ({ projectId, velocityData, averageVelocity, trend }: Props) => {
  const maxValue = Math.max(...velocityData.map(d => Math.max(d.completed, d.committed)), 1)
  const lastSprint = velocityData[velocityData.length - 1]
  const predictedNext = lastSprint ? Math.round(lastSprint.completed * (trend === 'up' ? 1.1 : trend === 'down' ? 0.9 : 1)) : 0

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col gap-4">
        <div className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Activity className="h-5 w-5" />
            Velocity Trend
          </CardTitle>
          <div className="flex items-center gap-2">
            {trend === 'up' && (
              <Badge variant="outline" className="border-white/30 bg-white/10 text-white font-bold">
                <TrendingUp className="mr-1 h-3 w-3" />
                ↑ Improving
              </Badge>
            )}
            {trend === 'down' && (
              <Badge variant="outline" className="border-white/30 bg-white/10 text-white font-light">
                <TrendingDown className="mr-1 h-3 w-3" />
                ↓ Declining
              </Badge>
            )}
            {trend === 'stable' && (
              <Badge variant="outline" className="border-white/20 bg-white/5 text-white font-normal">
                → Stable
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Average Velocity */}
        <div className="flex items-center justify-between rounded-lg border border-[#222222] bg-[#111111] p-4">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Average Velocity</p>
            <p className="text-2xl font-semibold">{averageVelocity}</p>
            <p className="text-xs text-gray-400">story points per sprint</p>
          </div>
          <div className="space-y-1 text-right">
            <p className="text-xs text-muted-foreground">Predicted Next</p>
            <p className="text-lg font-semibold text-white opacity-80">{predictedNext}</p>
            <p className="text-xs text-gray-400">points</p>
          </div>
        </div>

        {/* Bar Chart */}
        {velocityData.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-[#222222] bg-[#111111] p-8 text-center">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#111111]">
              <BarChart3 className="h-5 w-5 text-gray-400" />
            </div>
            <p className="text-sm text-muted-foreground">No velocity data available</p>
            <p className="text-xs text-gray-400">Complete sprints to see velocity trends</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Last 6 Sprints</h3>
              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1">
                  <div className="h-2 w-2 rounded-full bg-white opacity-100" />
                  <span className="text-gray-400">Completed</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="h-2 w-2 rounded-full bg-white opacity-30" />
                  <span className="text-gray-400">Committed</span>
                </div>
              </div>
            </div>

            {/* Velocity Bars */}
            <div className="space-y-3">
              {velocityData.map((sprint, index) => (
                <div key={index} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-400">{sprint.sprintName}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-white font-semibold">{sprint.completed}</span>
                      <span className="text-gray-600">/ {sprint.committed}</span>
                    </div>
                  </div>
                  <div className="relative h-8 w-full overflow-hidden rounded-lg bg-[#111111]">
                    {/* Committed bar (background) */}
                    <div
                      className="absolute left-0 top-0 h-full bg-white opacity-30 transition-all duration-300"
                      style={{ width: `${(sprint.committed / maxValue) * 100}%` }}
                    />
                    {/* Completed bar (foreground) */}
                    <div
                      className="absolute left-0 top-0 h-full bg-white opacity-100 transition-all duration-300"
                      style={{ width: `${(sprint.completed / maxValue) * 100}%` }}
                    />
                    {/* Labels inside */}
                    <div className="relative flex h-full items-center justify-between px-3">
                      <span className="text-xs font-medium text-white">
                        {sprint.completed}
                      </span>
                      {sprint.committed > sprint.completed && (
                        <span className="text-xs text-gray-400">
                          {sprint.committed}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action */}
        <Link href={`/projects/${projectId}/project-manager/reports?tab=velocity`}>
          <Button variant="outline" className="w-full">
            View Detailed Reports
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}

export default VelocityChartCard
