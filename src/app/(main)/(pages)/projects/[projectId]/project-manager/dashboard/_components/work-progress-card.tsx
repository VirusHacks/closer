'use client'

import React from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CheckCircle2,
  Circle,
  Clock,
  AlertCircle,
  BarChart2,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  projectId: string
  totalIssues: number
  completedIssues: number
  inProgressIssues: number
  todoIssues: number
  overdueIssues: number
  byPriority: {
    Critical: number
    High: number
    Medium: number
    Low: number
  }
}

const WorkProgressCard = ({ 
  projectId, 
  totalIssues, 
  completedIssues, 
  inProgressIssues, 
  todoIssues,
  overdueIssues,
  byPriority 
}: Props) => {
  const completionPercentage = totalIssues > 0 
    ? Math.round((completedIssues / totalIssues) * 100) 
    : 0

  const statusData = [
    { label: 'Completed', count: completedIssues, color: 'bg-white opacity-100', icon: CheckCircle2, textColor: 'text-white font-bold opacity-100' },
    { label: 'In Progress', count: inProgressIssues, color: 'bg-white opacity-80', icon: Clock, textColor: 'text-white font-semibold opacity-80' },
    { label: 'To Do', count: todoIssues, color: 'bg-white opacity-40', icon: Circle, textColor: 'text-white font-normal opacity-40' },
  ]

  const priorityData = [
    { label: 'Critical', count: byPriority.Critical, color: 'text-white font-bold opacity-100' },
    { label: 'High', count: byPriority.High, color: 'text-white font-semibold opacity-80' },
    { label: 'Medium', count: byPriority.Medium, color: 'text-white font-normal opacity-60' },
    { label: 'Low', count: byPriority.Low, color: 'text-white font-light opacity-40' },
  ]

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col gap-4">
        <div className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <BarChart2 className="h-5 w-5" />
            Work Progress
          </CardTitle>
          {overdueIssues > 0 && (
            <Badge variant="outline" className="border-white/30 bg-white/10 text-white font-bold border-2">
              {overdueIssues} Overdue
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Overall Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Overall Completion</span>
            <span className="text-2xl font-semibold">{completionPercentage}%</span>
          </div>
          
          {/* Stacked progress bar */}
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#111111]">
            <div
              className="absolute left-0 top-0 h-full bg-white opacity-100 transition-all duration-300"
              style={{ width: `${(completedIssues / totalIssues) * 100}%` }}
            />
            <div
              className="absolute top-0 h-full bg-white opacity-60 transition-all duration-300"
              style={{
                left: `${(completedIssues / totalIssues) * 100}%`,
                width: `${(inProgressIssues / totalIssues) * 100}%`
              }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{completedIssues} of {totalIssues} issues completed</span>
          </div>
        </div>

        {/* Status Breakdown */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium">By Status</h3>
          <div className="grid grid-cols-3 gap-4">
            {statusData.map((status) => {
              const StatusIcon = status.icon
              return (
                <div key={status.label} className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
                  <div className="flex items-center gap-1 text-xs text-gray-400">
                    <StatusIcon className={cn('h-3.5 w-3.5', status.textColor)} />
                    {status.label}
                  </div>
                  <span className="text-lg font-semibold">{status.count}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Priority Breakdown */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium">By Priority</h3>
          <div className="grid grid-cols-4 gap-2">
            {priorityData.map((priority) => (
              <div key={priority.label} className="flex flex-col items-center gap-1 rounded-lg border border-[#222222] bg-[#111111] p-3 text-center">
                <span className="text-xs text-gray-400">{priority.label}</span>
                <span className={cn('text-lg font-semibold', priority.color)}>
                  {priority.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Overdue Alert */}
        {overdueIssues > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-white/30 bg-white/10 p-4">
            <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-white opacity-100" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-white">
                {overdueIssues} overdue issue{overdueIssues > 1 ? 's' : ''} require attention
              </p>
              <Link href={`/projects/${projectId}/project-manager/issues?filter=overdue`}>
                <Button variant="ghost" size="sm" className="mt-2 h-auto p-0 text-xs text-white hover:text-white/80">
                  View overdue issues →
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* Action */}
        <Link href={`/projects/${projectId}/project-manager/issues`}>
          <Button variant="outline" className="w-full">
            View All Issues
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}

export default WorkProgressCard
