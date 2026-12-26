'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CheckCircle2, XCircle, TestTube, TrendingUp, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type BuildData = {
  lastBuildStatus: 'success' | 'failure' | 'pending'
  testPassRate: number
  flakyTestCount: number
  coverageTrend: number[]
}

type Props = {
  data: BuildData | null
  isLoading?: boolean
}

export default function TestBuildStatusCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TestTube className="h-5 w-5" />
            Tests & Builds
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Checking build status...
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
            <TestTube className="h-5 w-5" />
            Tests & Builds
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No build data available
          </div>
        </CardContent>
      </Card>
    )
  }

  const { lastBuildStatus, testPassRate, flakyTestCount, coverageTrend } = data

  const statusConfig = {
    success: {
      icon: CheckCircle2,
      label: 'Passing',
      bgClass: 'bg-white/20',
      borderClass: 'border-white/30',
    },
    failure: {
      icon: XCircle,
      label: 'Failing',
      bgClass: 'bg-white/30',
      borderClass: 'border-white/40',
    },
    pending: {
      icon: Loader2,
      label: 'Running',
      bgClass: 'bg-white/10',
      borderClass: 'border-white/20',
    },
  }

  const status = statusConfig[lastBuildStatus]
  const StatusIcon = status.icon

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TestTube className="h-5 w-5" />
          Tests & Builds
        </CardTitle>
        <CardDescription>Build and test health</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Build Status */}
        <div className={cn(
          'rounded-lg border-2 p-6 text-center',
          status.borderClass,
          status.bgClass
        )}>
          <StatusIcon className={cn(
            'h-8 w-8 mx-auto mb-2',
            lastBuildStatus === 'pending' && 'animate-spin'
          )} />
          <p className="text-xl font-bold">{status.label}</p>
          <p className="text-xs text-white/60 mt-1">Last Build</p>
        </div>

        {/* Test Metrics */}
        <div className="grid grid-cols-2 gap-4">
          {/* Test Pass Rate */}
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-white/60">Pass Rate</span>
              <TestTube className="h-4 w-4 text-white/60" />
            </div>
            <p className="text-2xl font-bold">{testPassRate}%</p>
          </div>

          {/* Flaky Tests */}
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-white/60">Flaky Tests</span>
              <XCircle className="h-4 w-4 text-white/60" />
            </div>
            <p className="text-2xl font-bold">{flakyTestCount}</p>
          </div>
        </div>

        {/* Coverage Trend */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold">Coverage Trend</h4>
            <span className="text-xs text-white/60">Last 4 builds</span>
          </div>
          <div className="flex items-end justify-between h-24 gap-2">
            {coverageTrend.map((coverage, index) => {
              const height = (coverage / 100) * 100
              const isLast = index === coverageTrend.length - 1
              
              return (
                <div key={index} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-xs text-white/60">{coverage}%</span>
                  <div
                    className={cn(
                      'w-full rounded-t transition-all',
                      isLast ? 'bg-white' : 'bg-white/40'
                    )}
                    style={{ height: `${height}%` }}
                  />
                </div>
              )
            })}
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-white/60">
            <TrendingUp className="h-3.5 w-3.5" />
            <span>Improving coverage</span>
          </div>
        </div>

        {/* Alerts */}
        {lastBuildStatus === 'failure' && (
          <div className="rounded-lg border-2 border-white/40 bg-white/20 p-4 text-sm">
            <p className="font-bold">✗ Build Failing</p>
            <p className="text-white/70 mt-1">
              The latest build has failed. Check logs and fix critical issues.
            </p>
          </div>
        )}
        {flakyTestCount > 0 && lastBuildStatus !== 'failure' && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">⚠ Flaky Tests Detected</p>
            <p className="text-white/70 mt-1">
              {flakyTestCount} test{flakyTestCount !== 1 ? 's are' : ' is'} intermittently failing. Consider stabilizing.
            </p>
          </div>
        )}
        {testPassRate === 100 && flakyTestCount === 0 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">✓ All Tests Passing</p>
            <p className="text-white/70 mt-1">
              Perfect test health! All tests are passing consistently.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
