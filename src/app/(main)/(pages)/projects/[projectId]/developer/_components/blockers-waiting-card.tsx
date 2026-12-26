'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, Clock, GitPullRequest, Ban } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type BlockersData = {
  blockedTasks: Array<{
    id: string
    number: number
    title: string
    status: string
    daysStuck: number
  }>
  dependencyChains: Array<{
    rootIssueId: string
    rootIssueTitle: string
    chainLength: number
    riskScore: number
  }>
  awaitingMyReview: number
}

type Props = {
  data: BlockersData | null
  isLoading?: boolean
  projectKey: string
}

export default function BlockersWaitingCard({ data, isLoading, projectKey }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ban className="h-5 w-5" />
            Blockers & Waiting
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Checking blockers...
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
            <Ban className="h-5 w-5" />
            Blockers & Waiting
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No blocker data available
          </div>
        </CardContent>
      </Card>
    )
  }

  const { blockedTasks, dependencyChains, awaitingMyReview } = data

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Ban className="h-5 w-5" />
          Blockers & Waiting
        </CardTitle>
        <CardDescription>Dependencies and pending reviews</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Summary Metrics */}
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Blocked Tasks</p>
            <p className="text-3xl font-bold">{blockedTasks.length}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4 text-center">
            <p className="text-xs text-white/60 mb-1">Awaiting Review</p>
            <p className="text-3xl font-bold">{awaitingMyReview}</p>
          </div>
        </div>

        {/* Blocked Tasks List */}
        {blockedTasks.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              Your Blocked Tasks
            </h4>
            <div className="space-y-2">
              {blockedTasks.slice(0, 5).map(task => (
                <div
                  key={task.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-white/10 bg-white/5 p-3 text-sm"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-xs text-white/60">{projectKey}-{task.number}</p>
                    <p className="font-medium truncate">{task.title}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Clock className="h-3.5 w-3.5 text-white/60" />
                    <span className="text-xs text-white/60 whitespace-nowrap">
                      {task.daysStuck}d stuck
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Dependency Chains */}
        {dependencyChains.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Critical Dependencies</h4>
            <div className="space-y-2">
              {dependencyChains.slice(0, 3).map((chain, index) => (
                <div
                  key={index}
                  className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm"
                >
                  <div className="flex items-center justify-between mb-1">
                    <p className="font-medium text-xs">{chain.rootIssueTitle}</p>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-xs border-white/20',
                        chain.riskScore > 70 ? 'bg-white/20 font-bold' :
                        chain.riskScore > 40 ? 'bg-white/15 font-semibold' :
                        'bg-white/10'
                      )}
                    >
                      Risk: {Math.round(chain.riskScore)}
                    </Badge>
                  </div>
                  <p className="text-xs text-white/60">
                    Blocks {chain.chainLength} issue{chain.chainLength !== 1 ? 's' : ''}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {blockedTasks.length === 0 && dependencyChains.length === 0 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-center">
            <p className="font-semibold">✓ No Blockers</p>
            <p className="text-sm text-white/70 mt-1">
              All your tasks are clear to proceed!
            </p>
          </div>
        )}

        {/* Action Needed */}
        {awaitingMyReview > 0 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold flex items-center gap-2">
              <GitPullRequest className="h-4 w-4" />
              Action Needed
            </p>
            <p className="text-white/70 mt-1">
              {awaitingMyReview} PR{awaitingMyReview !== 1 ? 's' : ''} waiting for your review
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
