'use client'

import React from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type Deadline = {
  id: string
  title: string
  type: 'sprint' | 'milestone' | 'release' | 'issue'
  dueDate: string
  status: 'upcoming' | 'today' | 'overdue'
  priority?: 'Low' | 'Medium' | 'High' | 'Critical'
  assignee?: string
}

type Props = {
  projectId: string
  deadlines: Deadline[]
}

const UpcomingDeadlinesCard = ({ projectId, deadlines }: Props) => {
  const sortedDeadlines = [...deadlines].sort((a, b) => 
    new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
  )

  const todayDeadlines = deadlines.filter(d => d.status === 'today')
  const overdueDeadlines = deadlines.filter(d => d.status === 'overdue')
  const upcomingDeadlines = deadlines.filter(d => d.status === 'upcoming')

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'sprint':
        return Clock
      case 'milestone':
        return CheckCircle2
      case 'release':
        return Calendar
      default:
        return Calendar
    }
  }

  const getTypeBadge = (type: string) => {
    const colors = {
      sprint: 'border-white/30 bg-white/10 text-white',
      milestone: 'border-white/30 bg-white/10 text-white',
      release: 'border-white/30 bg-white/10 text-white',
      issue: 'border-white/20 bg-white/5 text-gray-400',
    }
    return colors[type as keyof typeof colors] || colors.issue
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'overdue':
        return 'text-white font-bold border-2'
      case 'today':
        return 'text-white font-semibold opacity-80'
      default:
        return 'text-white font-normal opacity-60'
    }
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffTime = date.getTime() - now.getTime()
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))

    if (diffDays === 0) return 'Today'
    if (diffDays === 1) return 'Tomorrow'
    if (diffDays === -1) return 'Yesterday'
    if (diffDays < 0) return `${Math.abs(diffDays)} days ago`
    if (diffDays <= 7) return `In ${diffDays} days`
    
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  }

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col gap-4">
        <div className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Calendar className="h-5 w-5" />
            Upcoming Deadlines
          </CardTitle>
          {(todayDeadlines.length > 0 || overdueDeadlines.length > 0) && (
            <Badge variant="outline" className="border-white/30 bg-white/10 text-white font-semibold">
              ⚠ {todayDeadlines.length + overdueDeadlines.length} Urgent
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-4">
          <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
            <div className="flex items-center gap-1 text-xs text-gray-400">
              <AlertTriangle className="h-3.5 w-3.5 text-white opacity-100" />
              Overdue
            </div>
            <span className="text-lg font-bold text-white border-2 border-transparent">{overdueDeadlines.length}</span>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
            <div className="flex items-center gap-1 text-xs text-gray-400">
              <Clock className="h-3.5 w-3.5 text-white opacity-80" />
              Today
            </div>
            <span className="text-lg font-semibold text-white opacity-80">{todayDeadlines.length}</span>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
            <div className="flex items-center gap-1 text-xs text-gray-400">
              <Calendar className="h-3.5 w-3.5 text-white opacity-60" />
              Upcoming
            </div>
            <span className="text-lg font-normal text-white opacity-60">{upcomingDeadlines.length}</span>
          </div>
        </div>

        {/* Deadlines List */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium">Next Deadlines</h3>

          {sortedDeadlines.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-[#222222] bg-[#111111] p-8 text-center">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
                <CheckCircle2 className="h-5 w-5 text-white opacity-80" />
              </div>
              <p className="text-sm text-muted-foreground">No upcoming deadlines</p>
              <p className="text-xs text-gray-400">You're all caught up!</p>
            </div>
          ) : (
            <div className="space-y-2">
              {sortedDeadlines.slice(0, 5).map((deadline) => {
                const TypeIcon = getTypeIcon(deadline.type)
                return (
                  <Link
                    key={deadline.id}
                    href={`/projects/${projectId}/project-manager/${deadline.type}s/${deadline.id}`}
                    className="group block"
                  >
                    <div className="flex items-start gap-4 rounded-lg border border-[#222222] bg-[#111111] p-4 transition-colors hover:bg-[#161616]">
                      <TypeIcon className={cn('mt-0.5 h-4 w-4 flex-shrink-0', getStatusColor(deadline.status))} />
                      
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium">{deadline.title}</p>
                          <Badge variant="outline" className={cn('h-5 text-[10px]', getTypeBadge(deadline.type))}>
                            {deadline.type}
                          </Badge>
                        </div>
                        
                        <div className="flex items-center gap-4 text-xs">
                          <span className={cn('font-medium', getStatusColor(deadline.status))}>
                            {formatDate(deadline.dueDate)}
                          </span>
                          {deadline.assignee && (
                            <>
                              <span className="text-gray-600">•</span>
                              <span className="text-gray-400">{deadline.assignee}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <ArrowRight className="h-4 w-4 flex-shrink-0 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                  </Link>
                )
              })}
              
              {sortedDeadlines.length > 5 && (
                <Link href={`/projects/${projectId}/project-manager/calendar`}>
                  <Button variant="ghost" size="sm" className="w-full text-xs">
                    View all {sortedDeadlines.length} deadlines
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Action */}
        <Link href={`/projects/${projectId}/project-manager/calendar`}>
          <Button variant="outline" className="w-full">
            View Calendar
          </Button>
        </Link>
      </CardContent>
    </Card>
  )
}

export default UpcomingDeadlinesCard
