'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Bell, AlertTriangle, Bug, Users, Flame } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type AttentionItem = {
  id: string
  number: number
  title: string
  priority: string
}

type AttentionData = {
  highPriorityUnassigned: AttentionItem[]
  overdueCount: number
  agentNotifications: number
  failingBuilds: number
}

type Props = {
  data: AttentionData | null
  isLoading?: boolean
  projectKey: string
}

export default function AttentionFeedCard({ data, isLoading, projectKey }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Needs Attention
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading notifications...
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
            <Bell className="h-5 w-5" />
            Needs Attention
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No attention items
          </div>
        </CardContent>
      </Card>
    )
  }

  const { highPriorityUnassigned, overdueCount, agentNotifications, failingBuilds } = data

  const totalItems = highPriorityUnassigned.length + overdueCount + agentNotifications + failingBuilds

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Needs Attention
          {totalItems > 0 && (
            <Badge variant="outline" className="ml-auto border-white/30 bg-white/20 font-bold">
              {totalItems}
            </Badge>
          )}
        </CardTitle>
        <CardDescription>Items requiring your action</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Alert Badges */}
        <div className="grid grid-cols-2 gap-3">
          {overdueCount > 0 && (
            <div className="rounded-lg border-2 border-white/30 bg-white/15 p-3">
              <div className="flex items-center gap-2 mb-1">
                <AlertTriangle className="h-4 w-4" />
                <span className="text-xs font-bold">OVERDUE</span>
              </div>
              <p className="text-2xl font-bold">{overdueCount}</p>
            </div>
          )}
          
          {failingBuilds > 0 && (
            <div className="rounded-lg border-2 border-white/30 bg-white/15 p-3">
              <div className="flex items-center gap-2 mb-1">
                <Bug className="h-4 w-4" />
                <span className="text-xs font-bold">FAILING</span>
              </div>
              <p className="text-2xl font-bold">{failingBuilds}</p>
            </div>
          )}
          
          {agentNotifications > 0 && (
            <div className="rounded-lg border border-white/20 bg-white/10 p-3">
              <div className="flex items-center gap-2 mb-1">
                <Users className="h-4 w-4" />
                <span className="text-xs font-semibold">TEAM REQUESTS</span>
              </div>
              <p className="text-2xl font-bold">{agentNotifications}</p>
            </div>
          )}
        </div>

        {/* High Priority Unassigned */}
        {highPriorityUnassigned.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <Flame className="h-4 w-4" />
              High Priority - Unassigned
            </h4>
            <div className="space-y-2">
              {highPriorityUnassigned.slice(0, 3).map(item => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-white/10 bg-white/5 p-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-xs text-white/60">{projectKey}-{item.number}</p>
                    <p className="text-sm font-medium truncate mt-0.5">{item.title}</p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      'flex-shrink-0 text-xs',
                      item.priority === 'CRITICAL' ? 'border-white/40 bg-white/20 font-bold' :
                      'border-white/20 bg-white/10 font-semibold'
                    )}
                  >
                    {item.priority}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {totalItems === 0 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-6 text-center">
            <p className="font-semibold">✓ All Clear</p>
            <p className="text-sm text-white/70 mt-1">
              No urgent items need your attention right now
            </p>
          </div>
        )}

        {/* Action Summary */}
        {totalItems > 0 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">⚠ {totalItems} Item{totalItems !== 1 ? 's' : ''} Need Attention</p>
            <p className="text-white/70 mt-1">
              Review high-priority tasks and team requests to keep the project on track.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
