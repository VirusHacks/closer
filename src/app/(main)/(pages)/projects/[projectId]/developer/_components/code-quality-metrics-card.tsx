'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Code2, TrendingUp, Clock, Award } from 'lucide-react'
import { cn } from '@/lib/utils'

type CodeQualityData = {
  prsOpened: number
  approvalRate: number
  avgTimeToMerge: number
  reviewScore: number
}

type Props = {
  data: CodeQualityData | null
  isLoading?: boolean
}

export default function CodeQualityMetricsCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Code2 className="h-5 w-5" />
            Code Quality
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading metrics...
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
            <Code2 className="h-5 w-5" />
            Code Quality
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

  const { prsOpened, approvalRate, avgTimeToMerge, reviewScore } = data

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Code2 className="h-5 w-5" />
          Code Quality
        </CardTitle>
        <CardDescription>Your PR and review metrics</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Review Score - Prominent Display */}
        <div className="rounded-lg border border-white/20 bg-white/10 p-6 text-center">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Award className="h-5 w-5" />
            <p className="text-xs text-white/60 font-semibold">QUALITY SCORE</p>
          </div>
          <p className="text-5xl font-bold">{reviewScore}</p>
          <p className="text-xs text-white/60 mt-2">out of 100</p>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 gap-4">
          {/* PRs Opened */}
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-3">
              <Code2 className="h-4 w-4 text-white/60" />
              <div>
                <p className="text-xs text-white/60">PRs Opened</p>
                <p className="text-sm font-semibold mt-0.5">Last 30 days</p>
              </div>
            </div>
            <p className="text-2xl font-bold">{prsOpened}</p>
          </div>

          {/* Approval Rate */}
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-3">
              <TrendingUp className="h-4 w-4 text-white/60" />
              <div>
                <p className="text-xs text-white/60">Approval Rate</p>
                <p className="text-sm font-semibold mt-0.5">Merged successfully</p>
              </div>
            </div>
            <p className="text-2xl font-bold">{approvalRate}%</p>
          </div>

          {/* Avg Time to Merge */}
          <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-3">
              <Clock className="h-4 w-4 text-white/60" />
              <div>
                <p className="text-xs text-white/60">Avg Time to Merge</p>
                <p className="text-sm font-semibold mt-0.5">Hours to completion</p>
              </div>
            </div>
            <p className="text-2xl font-bold">{avgTimeToMerge}h</p>
          </div>
        </div>

        {/* AI Insight */}
        {approvalRate >= 80 && avgTimeToMerge < 24 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">✓ Excellent Code Quality</p>
            <p className="text-white/70 mt-1">
              Your PRs get approved quickly with minimal changes. Great work!
            </p>
          </div>
        )}
        {avgTimeToMerge > 48 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">ℹ Longer Review Cycles</p>
            <p className="text-white/70 mt-1">
              Your PRs take {Math.round(avgTimeToMerge)}h to merge. Consider smaller, focused PRs for faster reviews.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
