'use client'

import React, { useState, useTransition } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Textarea } from '@/components/ui/textarea'
import {
  Lightbulb,
  Check,
  X,
  ArrowRightLeft,
  Clock,
  Split,
  UserPlus,
  TrendingUp,
  DollarSign,
  Flame,
  Loader2,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { handleRecommendationDecision } from '../_actions/resource-actions'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'

type RecommendationItem = {
  id: string
  type: string
  status: string
  title: string
  description: string
  reason: string
  actionPayload: any
  deliveryProbabilityChange: number
  costImpactPercent: number
  burnoutRiskChange: number
  impactScore: number
  createdAt: string
  decidedBy: string | null
  decidedAt: string | null
}

type Props = {
  recommendations: RecommendationItem[]
  projectId: string
  compact?: boolean
}

const typeConfig: Record<string, { icon: any; label: string; emoji: string }> = {
  REASSIGN_TASK: { icon: ArrowRightLeft, label: 'Reassign', emoji: '🔄' },
  DELAY_TASK: { icon: Clock, label: 'Delay', emoji: '⏰' },
  SPLIT_TASK: { icon: Split, label: 'Split', emoji: '✂️' },
  ADD_REVIEWER: { icon: UserPlus, label: 'Add Reviewer', emoji: '👥' },
  SUGGEST_EXTERNAL: { icon: UserPlus, label: 'External', emoji: '🌐' },
  REBALANCE_WORKLOAD: { icon: ArrowRightLeft, label: 'Rebalance', emoji: '⚖️' },
}

const RecommendationsPanel = ({ recommendations, projectId, compact = false }: Props) => {
  const [showDecided, setShowDecided] = useState(false)
  const pending = recommendations.filter(r => r.status === 'PENDING')
  const decided = recommendations.filter(r => r.status !== 'PENDING')

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-card border border-white/10 flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">AI Recommendations</h3>
              <p className="text-xs text-muted-foreground">Review and act on system suggestions</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Badge className="bg-white/10 text-white hover:bg-white/15 border border-white/30 text-[10px] font-semibold">
              {pending.length} pending
            </Badge>
            <Badge variant="outline" className="text-[10px]">
              {decided.length} decided
            </Badge>
          </div>
        </div>
      )}

      {pending.length === 0 && decided.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <Lightbulb className="h-12 w-12 text-muted-foreground/20 mx-auto mb-3" />
            <p className="text-sm font-medium text-muted-foreground">No recommendations yet</p>
            <p className="text-xs text-muted-foreground mt-1">Run a planning cycle to generate AI recommendations</p>
          </CardContent>
        </Card>
      )}

      {/* Pending */}
      <div className="space-y-3">
        {pending.map(rec => (
          <RecommendationCard key={rec.id} rec={rec} projectId={projectId} />
        ))}
      </div>

      {/* Decided (collapsible) */}
      {!compact && decided.length > 0 && (
        <div className="pt-2">
          <button
            onClick={() => setShowDecided(!showDecided)}
            className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors mb-3"
          >
            {showDecided ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {showDecided ? 'Hide' : 'Show'} {decided.length} decided recommendation{decided.length !== 1 ? 's' : ''}
          </button>
          {showDecided && (
            <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
              {decided.map(rec => {
                const cfg = typeConfig[rec.type] || typeConfig.REASSIGN_TASK
                const statusEmoji = rec.status === 'ACCEPTED' ? '✅' : rec.status === 'REJECTED' ? '❌' : '⚠️'
                const statusWeight = rec.status === 'ACCEPTED' ? 'font-bold' : rec.status === 'REJECTED' ? 'font-light' : 'font-medium'
                return (
                  <div key={rec.id} className="flex items-center gap-3 p-3 rounded-lg border bg-muted/20">
                    <Badge className={cn('text-[10px] border-0 shrink-0 bg-white/10 text-white', statusWeight)}>
                      {statusEmoji} {rec.status}
                    </Badge>
                    <span className="text-xs truncate flex-1">{rec.title}</span>
                    <span className="text-[10px] text-muted-foreground shrink-0 tabular-nums">
                      {rec.decidedAt && new Date(rec.decidedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function RecommendationCard({ rec, projectId }: { rec: RecommendationItem; projectId: string }) {
  const [isPending, startTransition] = useTransition()
  const [rejectionReason, setRejectionReason] = useState('')
  const router = useRouter()
  const cfg = typeConfig[rec.type] || typeConfig.REASSIGN_TASK
  const TypeIcon = cfg.icon

  const handleDecision = (decision: 'ACCEPTED' | 'REJECTED' | 'MODIFIED') => {
    startTransition(async () => {
      const result = await handleRecommendationDecision(
        rec.id,
        decision,
        decision === 'REJECTED' ? rejectionReason : undefined
      )
      if (result.success) {
        toast.success(`Recommendation ${decision.toLowerCase()}`)
        router.refresh()
      } else {
        toast.error(result.error || 'Action failed')
      }
    })
  }

  return (
    <Card className="overflow-hidden transition-shadow hover:shadow-md border-l-[3px] border-l-white/30">
      <CardContent className="p-4 space-y-3">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="h-8 w-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
            <TypeIcon className="h-4 w-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <Badge variant="outline" className="text-[10px] py-0 h-4 border-0 bg-white/10 text-white">
                {cfg.emoji} {cfg.label}
              </Badge>
              <span className="text-[10px] text-muted-foreground tabular-nums">
                Score {rec.impactScore.toFixed(1)}
              </span>
            </div>
            <h4 className="text-sm font-semibold leading-snug">{rec.title}</h4>
          </div>
        </div>

        {/* Description */}
        <div className="pl-11 space-y-1">
          <p className="text-xs text-muted-foreground leading-relaxed">{rec.description}</p>
          <p className="text-[11px] text-muted-foreground/80 italic">💡 {rec.reason}</p>
        </div>

        {/* Impact metrics */}
        <div className="pl-11 flex items-center gap-2">
          <ImpactPill
            icon={<TrendingUp className="h-3 w-3" />}
            label="Delivery"
            value={rec.deliveryProbabilityChange}
            positive={rec.deliveryProbabilityChange >= 0}
            suffix="%"
          />
          <ImpactPill
            icon={<DollarSign className="h-3 w-3" />}
            label="Cost"
            value={rec.costImpactPercent}
            positive={rec.costImpactPercent <= 0}
            suffix="%"
            invert
          />
          <ImpactPill
            icon={<Flame className="h-3 w-3" />}
            label="Burnout"
            value={rec.burnoutRiskChange}
            positive={rec.burnoutRiskChange <= 0}
            suffix="%"
            invert
          />
        </div>

        {/* Action buttons */}
        <div className="pl-11 flex items-center gap-2 pt-1">
          <Button
            size="sm"
            onClick={() => handleDecision('ACCEPTED')}
            disabled={isPending}
            className="h-7 text-xs gap-1 bg-white/10 hover:bg-white/15 border-2 border-white/30 font-bold text-white"
          >
            {isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
            Accept
          </Button>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                className="h-7 text-xs gap-1 bg-white/5 hover:bg-white/10 border border-white/20"
              >
                <X className="h-3 w-3" />
                Reject
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reject Recommendation</AlertDialogTitle>
                <AlertDialogDescription>
                  Provide a reason to help the AI learn from your decision.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <Textarea
                placeholder="Why isn't this recommendation suitable? (optional)"
                value={rejectionReason}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setRejectionReason(e.target.value)}
                className="min-h-[80px]"
              />
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => handleDecision('REJECTED')}
                  className="bg-white/10 hover:bg-white/15 border-2 border-white/30 text-white"
                >
                  Confirm Reject
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  )
}

function ImpactPill({
  icon,
  label,
  value,
  positive,
  suffix = '',
  invert = false,
}: {
  icon: React.ReactNode
  label: string
  value: number
  positive: boolean
  suffix?: string
  invert?: boolean
}) {
  const display = invert
    ? (value <= 0 ? `${value}${suffix}` : `+${value}${suffix}`)
    : (value >= 0 ? `+${value}${suffix}` : `${value}${suffix}`)

  const arrow = positive ? '↑' : '↓'
  const weight = positive ? 'font-bold' : 'font-light'
  const opacity = positive ? 'text-white' : 'text-white/60'

  return (
    <div className={cn('flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] bg-white/10', weight, opacity)}>
      {icon}
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{arrow} {display}</span>
    </div>
  )
}

export default RecommendationsPanel
