'use client'

import React from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  Zap,
  TrendingUp,
  TrendingDown,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Clock,
  Target,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  projectId: string
  sprint: {
    id: string
    name: string
    goal: string | null
    startDate: string | null
    endDate: string | null
    totalIssues: number
    completedIssues: number
    inProgressIssues: number
    todoIssues: number
  } | null
  velocityTrend?: 'up' | 'down' | 'stable'
  avgVelocity?: number
}

const SprintHealthCard = ({ projectId, sprint, velocityTrend = 'stable', avgVelocity }: Props) => {
  if (!sprint) {
    return (
      <Card className="w-full">
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Zap className="h-5 w-5" />
              Sprint Health
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#111111]">
              <Zap className="h-6 w-6 text-gray-400" />
            </div>
            <p className="mb-4 text-base text-muted-foreground">No active sprint</p>
            <Link href={`/projects/${projectId}/project-manager/backlog`}>
              <Button size="lg" className="flex items-center gap-2">
                <Target className="h-5 w-5" />
                Start Sprint
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    )
  }

  const progressPercentage = sprint.totalIssues > 0 
    ? Math.round((sprint.completedIssues / sprint.totalIssues) * 100) 
    : 0

  const daysRemaining = sprint.endDate 
    ? Math.ceil((new Date(sprint.endDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
    : null

  const isOnTrack = progressPercentage >= 50 || daysRemaining === null || daysRemaining > 7
  const hasRisks = !isOnTrack || (daysRemaining !== null && daysRemaining < 3)

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col gap-4">
        <div className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Zap className="h-5 w-5" />
            Sprint Health
          </CardTitle>
          <div className="flex items-center gap-2">
            {hasRisks && (
              <Badge variant="outline" className="border-white/30 bg-white/10 text-white font-semibold">
                <AlertCircle className="mr-1 h-3 w-3" />
                ⚠ At Risk
              </Badge>
            )}
            {isOnTrack && !hasRisks && (
              <Badge variant="outline" className="border-white/30 bg-white/10 text-white font-bold">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                ✅ On Track
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Sprint Overview */}
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="flex-1 space-y-2">
            <h3 className="text-xl font-semibold">{sprint.name}</h3>
            {sprint.goal && (
              <p className="text-sm text-muted-foreground">{sprint.goal}</p>
            )}
            <div className="flex items-center gap-4 text-sm text-gray-400">
              {sprint.startDate && sprint.endDate && (
                <div className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  <span>
                    {new Date(sprint.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - {new Date(sprint.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                </div>
              )}
              {daysRemaining !== null && (
                <div className="flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  <span className={cn(
                    daysRemaining < 3 ? 'text-white font-semibold' : 'text-gray-400'
                  )}>
                    {daysRemaining} days remaining
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Velocity Indicator */}
          {avgVelocity && (
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-1 text-sm text-gray-400">
              {velocityTrend === 'up' && <TrendingUp className="h-4 w-4 text-white opacity-100" />}
              {velocityTrend === 'down' && <TrendingDown className="h-4 w-4 text-white opacity-40" />}
              {velocityTrend === 'stable' && <TrendingUp className="h-4 w-4 text-white opacity-60" />}
                <span className="text-xs">Velocity</span>
              </div>
              <span className="text-2xl font-semibold">{avgVelocity}</span>
              <span className="text-xs text-muted-foreground">avg points/sprint</span>
            </div>
          )}
        </div>

        {/* Progress Overview */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Sprint Progress</span>
            <span className="text-2xl font-semibold">{progressPercentage}%</span>
          </div>
          
          {/* Multi-segment progress bar */}
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#111111]">
            <div
              className="absolute left-0 top-0 h-full bg-white opacity-100 transition-all duration-300"
              style={{ width: `${(sprint.completedIssues / sprint.totalIssues) * 100}%` }}
            />
            <div
              className="absolute top-0 h-full bg-white opacity-60 transition-all duration-300"
              style={{
                left: `${(sprint.completedIssues / sprint.totalIssues) * 100}%`,
                width: `${(sprint.inProgressIssues / sprint.totalIssues) * 100}%`
              }}
            />
          </div>

          {/* Issue breakdown */}
          <div className="grid grid-cols-3 gap-4">
            <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
              <div className="flex items-center gap-1 text-xs text-gray-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-white opacity-100" />
                Completed
              </div>
              <span className="text-lg font-semibold">{sprint.completedIssues}</span>
            </div>
            <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
              <div className="flex items-center gap-1 text-xs text-gray-400">
                <Clock className="h-3.5 w-3.5 text-white opacity-60" />
                In Progress
              </div>
              <span className="text-lg font-semibold">{sprint.inProgressIssues}</span>
            </div>
            <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
              <div className="flex items-center gap-1 text-xs text-gray-400">
                <Target className="h-3.5 w-3.5 text-white opacity-40" />
                To Do
              </div>
              <span className="text-lg font-semibold">{sprint.todoIssues}</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Link href={`/projects/${projectId}/project-manager/sprints/${sprint.id}`} className="flex-1">
            <Button variant="outline" className="w-full">
              View Sprint Details
            </Button>
          </Link>
          <Link href={`/projects/${projectId}/project-manager/board`}>
            <Button size="lg" className="flex items-center gap-2">
              Open Board
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}

export default SprintHealthCard
