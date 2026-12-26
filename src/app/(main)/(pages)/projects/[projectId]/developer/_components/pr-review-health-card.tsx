'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { GitPullRequest, FileCode, GitMerge, Clock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type PRData = {
  draft: any[]
  inReview: any[]
  approved: any[]
}

type Props = {
  data: PRData | null
  isLoading?: boolean
}

export default function PRReviewHealthCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GitPullRequest className="h-5 w-5" />
            Pull Requests
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading PRs...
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
            <GitPullRequest className="h-5 w-5" />
            Pull Requests
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No PR data available
          </div>
        </CardContent>
      </Card>
    )
  }

  const { draft, inReview, approved } = data
  const total = draft.length + inReview.length + approved.length

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GitPullRequest className="h-5 w-5" />
            Pull Requests
          </div>
          <span className="text-sm font-normal text-white/60">
            {total} total
          </span>
        </CardTitle>
        <CardDescription>Your open pull requests</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* PR Status Summary */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-center">
            <FileCode className="h-4 w-4 mx-auto mb-1 text-white/60" />
            <p className="text-2xl font-bold">{draft.length}</p>
            <p className="text-xs text-white/60 mt-1">Draft</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-center">
            <Clock className="h-4 w-4 mx-auto mb-1 text-white/60" />
            <p className="text-2xl font-bold">{inReview.length}</p>
            <p className="text-xs text-white/60 mt-1">In Review</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-center">
            <GitMerge className="h-4 w-4 mx-auto mb-1 text-white/60" />
            <p className="text-2xl font-bold">{approved.length}</p>
            <p className="text-xs text-white/60 mt-1">Merged</p>
          </div>
        </div>

        {/* Active PRs List */}
        {inReview.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">In Review</h4>
            <div className="space-y-2">
              {inReview.slice(0, 3).map((pr: any) => (
                <div
                  key={pr.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-white/10 bg-white/5 p-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-xs text-white/60">#{pr.number}</p>
                    <p className="text-sm font-medium truncate mt-0.5">{pr.title}</p>
                    <p className="text-xs text-white/60 mt-1">
                      {new Date(pr.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant="outline" className="flex-shrink-0 border-white/20 bg-white/10 text-xs">
                    {pr.comments || 0} comments
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Draft PRs */}
        {draft.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">Draft PRs</h4>
            <div className="space-y-2">
              {draft.slice(0, 2).map((pr: any) => (
                <div
                  key={pr.id}
                  className="flex items-start gap-3 rounded-lg border border-white/10 bg-white/5 p-3"
                >
                  <FileCode className="h-4 w-4 text-white/60 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-mono text-xs text-white/60">#{pr.number}</p>
                    <p className="text-sm font-medium truncate">{pr.title}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty State */}
        {total === 0 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-6 text-center">
            <GitPullRequest className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="font-semibold">No Open PRs</p>
            <p className="text-sm text-white/70 mt-1">
              Create a pull request to start collaborating
            </p>
          </div>
        )}

        {/* Health Indicator */}
        {inReview.length > 5 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">ℹ High PR Load</p>
            <p className="text-white/70 mt-1">
              You have {inReview.length} PRs in review. Consider focusing on getting these merged before opening new ones.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
