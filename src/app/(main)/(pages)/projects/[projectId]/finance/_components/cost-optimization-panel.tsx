'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Lightbulb, TrendingDown } from 'lucide-react'
import { cn } from '@/lib/utils'

type Suggestion = {
  type: 'REBALANCE' | 'OPTIMIZE'
  title: string
  description: string
  potentialSaving: number
  confidence: number
}

type OptimizationData = {
  suggestions: Suggestion[]
  totalPotentialSaving: number
}

type Props = {
  data: OptimizationData | null
  isLoading?: boolean
}

export default function CostOptimizationPanel({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5" />
            Cost Optimization
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Analyzing optimization opportunities...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.suggestions.length === 0) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5" />
            Cost Optimization
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            <p>✓ No optimization opportunities detected.</p>
            <p className="text-xs mt-2">Resource allocation is well-balanced.</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const { suggestions, totalPotentialSaving } = data

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const getConfidenceLabel = (confidence: number) => {
    if (confidence >= 80) return 'High'
    if (confidence >= 50) return 'Medium'
    return 'Low'
  }

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lightbulb className="h-5 w-5" />
          Cost Optimization
        </CardTitle>
        <CardDescription>{suggestions.length} opportunities identified</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Total Potential Savings */}
        <div className="rounded-lg border-2 border-white/20 bg-white/10 p-6 text-center">
          <p className="text-xs font-semibold text-white/60 mb-2">POTENTIAL SAVINGS</p>
          <div className="flex items-center justify-center gap-2 mb-2">
            <TrendingDown className="h-6 w-6" />
            <p className="text-4xl font-bold">{formatCurrency(totalPotentialSaving)}</p>
          </div>
          <p className="text-sm text-white/60">per period with recommended optimizations</p>
        </div>

        {/* Suggestions List */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-white/80">RECOMMENDATIONS</p>
          <div className="max-h-[400px] space-y-3 overflow-y-auto pr-2">
            {suggestions.map((suggestion, idx) => (
              <div
                key={idx}
                className={cn(
                  'rounded-lg border p-4',
                  suggestion.confidence >= 70
                    ? 'border-white/20 bg-white/10'
                    : 'border-white/10 bg-white/5'
                )}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge className="border-white/20 bg-white/10 text-white text-xs">
                        {suggestion.type}
                      </Badge>
                      <Badge
                        className={cn(
                          'border-white/20 text-xs',
                          suggestion.confidence >= 80 && 'bg-white/10',
                          suggestion.confidence >= 50 &&
                            suggestion.confidence < 80 &&
                            'bg-white/5',
                          suggestion.confidence < 50 && 'bg-transparent opacity-70'
                        )}
                      >
                        {getConfidenceLabel(suggestion.confidence)} Confidence
                      </Badge>
                    </div>
                    <h3 className="text-sm font-semibold">{suggestion.title}</h3>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-lg font-bold text-white">
                      {formatCurrency(suggestion.potentialSaving)}
                    </p>
                    <p className="text-xs text-white/60">savings</p>
                  </div>
                </div>

                {/* Description */}
                <p className="text-sm text-white/70 mb-3">{suggestion.description}</p>

                {/* Confidence Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-white/60">
                    <span>Confidence</span>
                    <span>{suggestion.confidence}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        suggestion.confidence >= 80 && 'bg-white/100',
                        suggestion.confidence >= 50 &&
                          suggestion.confidence < 80 &&
                          'bg-white/60',
                        suggestion.confidence < 50 && 'bg-white/30'
                      )}
                      style={{ width: `${suggestion.confidence}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action Guidance */}
        {suggestions.filter((s) => s.confidence >= 70).length > 0 && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4">
            <p className="text-xs font-semibold mb-2">ℹ HIGH-CONFIDENCE ACTIONS</p>
            <p className="text-sm text-white/70">
              {suggestions.filter((s) => s.confidence >= 70).length} high-confidence optimizations
              identified. Review allocation in Resource Planning to implement changes.
            </p>
          </div>
        )}

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <p className="text-xl font-bold">
              {suggestions.filter((s) => s.type === 'REBALANCE').length}
            </p>
            <p className="text-xs text-white/60">Rebalance</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <p className="text-xl font-bold">
              {suggestions.filter((s) => s.type === 'OPTIMIZE').length}
            </p>
            <p className="text-xs text-white/60">Optimize</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <p className="text-xl font-bold">
              {suggestions.filter((s) => s.confidence >= 70).length}
            </p>
            <p className="text-xs text-white/60">High Confidence</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
