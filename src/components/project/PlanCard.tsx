'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Check, ChevronDown, ChevronUp, Loader2, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { Evidence } from '@/lib/evidence/types'
import type { Explanation } from '@/lib/network/explain'
import { formatPercent } from '@/lib/network/constants'
import { ConfirmPlanDialog } from './ConfirmPlanDialog'
import { Metric } from './Metric'
import { Unknown } from './Unknown'

export interface PlanObjection {
  role: string
  reason: string
}

export interface PlanTargetIssuePreview {
  id: string
  number: number
  title: string
  priority: string
  assigneeName: string | null
}

export interface PlanCardProps {
  projectId: string
  projectKey: string
  decisionId: string
  title: string
  kind: string
  ticketsCount?: number
  targetSprintName?: string
  onTimeBefore: number | null
  chanceAfter: Evidence
  costChange: Evidence
  supportingCount: number
  objections: PlanObjection[]
  targetIssues: PlanTargetIssuePreview[]
  assumptions: string[]
  jiraWriteBackEnabled: boolean
  jiraDeferVersionName: string
  canManage: boolean
  isStale: boolean
  busy: boolean
  onApprove: () => void
  onReject: (reason?: string) => void
  onRequestExplanation?: () => Promise<Explanation | null>
  /** Link to the comparison below; left out when there is nothing to compare. */
  showOtherPlansHref?: string
}

/**
 * Recommended plan card with full proof (section 4.7).
 * Objections are ALWAYS rendered in full and never collapsed or hidden on small screens.
 */
export function PlanCard({
  projectId,
  projectKey,
  title,
  kind,
  ticketsCount,
  targetSprintName = 'Next release',
  onTimeBefore,
  chanceAfter,
  costChange,
  supportingCount,
  objections,
  targetIssues,
  assumptions,
  jiraWriteBackEnabled,
  jiraDeferVersionName,
  canManage,
  isStale,
  busy,
  onApprove,
  onReject,
  onRequestExplanation,
  showOtherPlansHref,
}: PlanCardProps) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [showTickets, setShowTickets] = useState(false)
  const [showAssumptions, setShowAssumptions] = useState(false)
  const [explanation, setExplanation] = useState<Explanation | null>(null)
  const [explaining, setExplaining] = useState(false)
  const [explainError, setExplainError] = useState<string | null>(null)

  const handleExplain = async () => {
    if (!onRequestExplanation) return
    setExplaining(true)
    setExplainError(null)
    try {
      const res = await onRequestExplanation()
      if (res) setExplanation(res)
      else setExplainError('Could not load explanation.')
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'Could not load explanation.')
    } finally {
      setExplaining(false)
    }
  }

  return (
    <section
      aria-labelledby="recommended-plan-heading"
      className="rounded-xl border border-white/20 bg-[#111111] p-5 sm:p-6 space-y-5"
    >
      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Recommended</p>
        <h2 id="recommended-plan-heading" className="text-xl sm:text-2xl font-semibold text-white">
          {title}
        </h2>
      </div>

      {/* Key numbers: chance before -> after, cost change */}
      <div className="grid grid-cols-1 gap-4 border-y border-white/10 py-4 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-xs uppercase tracking-wider text-neutral-400">Chance</p>
          <div className="flex items-baseline gap-2 text-lg font-semibold text-white tabular-nums">
            {onTimeBefore !== null && (
              <>
                <span className="text-neutral-400">{formatPercent(onTimeBefore)}</span>
                <ArrowRight className="h-4 w-4 text-neutral-500" aria-hidden="true" />
              </>
            )}
            <Metric
              evidence={chanceAfter}
              projectId={projectId}
              inline
              valueClassName="text-lg font-semibold text-white"
            />
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs uppercase tracking-wider text-neutral-400">Cost impact</p>
          <div className="text-lg font-semibold text-white">
            {costChange.known ? (
              <Metric
                evidence={costChange}
                projectId={projectId}
                inline
                valueClassName="text-lg font-semibold text-white"
              />
            ) : (
              <Unknown evidence={costChange} inline />
            )}
          </div>
        </div>
      </div>

      {/* Support count AND every objection in full (NEVER collapsed or hidden) */}
      <div className="space-y-3">
        <p className="text-sm text-neutral-300">
          <Check className="mr-1.5 inline h-4 w-4 text-emerald-300" aria-hidden="true" />
          {supportingCount} check{supportingCount === 1 ? '' : 's'} support this plan.
        </p>

        {objections.length > 0 && (
          <div className="space-y-2" role="region" aria-label="Objections to this plan">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-200">
              Objections ({objections.length})
            </p>
            <ul className="space-y-2">
              {objections.map((obj, idx) => (
                <li
                  key={`${obj.role}-${idx}`}
                  className="flex items-start gap-2.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">{obj.role} objects:</strong> {obj.reason}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Explicit human-in-the-loop guarantee */}
      <p className="text-sm text-neutral-400">
        Nothing changes until you approve, and any applied change can be undone.
      </p>

      {/* Stale warning if project changed since plan was made */}
      {isStale && (
        <div
          role="alert"
          className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100"
        >
          The project changed since this plan was made. Check again to get an up-to-date plan before
          approving.
        </div>
      )}

      {/* Actions: one filled primary button */}
      <div className="flex flex-wrap items-center gap-3">
        {canManage ? (
          <>
            <Button
              type="button"
              disabled={busy || isStale}
              onClick={() => setConfirmOpen(true)}
              className="bg-white text-black hover:bg-neutral-200 disabled:opacity-50"
            >
              {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
              Approve
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setRejecting((prev) => !prev)}
              className="border-white/20 text-white hover:bg-white/10"
            >
              Not this one
            </Button>
          </>
        ) : (
          <p className="text-sm text-neutral-400">Waiting for the project manager to decide.</p>
        )}

        {showOtherPlansHref && (
          <a
            href={showOtherPlansHref}
            className="inline-flex min-h-[36px] items-center px-2 text-sm text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            See other plans
          </a>
        )}
      </div>

      {/* Optional reject reason box */}
      {rejecting && (
        <div className="space-y-3 rounded-lg border border-white/15 bg-[#0A0A0A] p-4">
          <label htmlFor="reject-plan-reason" className="block text-sm font-medium text-neutral-200">
            Why not this plan? (optional)
          </label>
          <Textarea
            id="reject-plan-reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Customer needs these tickets in this release"
            rows={2}
            className="border-white/15 bg-[#111111] text-white"
          />
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                onReject(rejectReason.trim() || undefined)
                setRejecting(false)
              }}
              className="border-white/25 text-white hover:bg-white/10"
            >
              Confirm rejection
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setRejecting(false)}
              className="text-neutral-400 hover:text-white"
            >
              <X className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* One click away: exact tickets, assumptions, explanation */}
      <div className="flex flex-wrap items-center gap-4 border-t border-white/10 pt-4 text-sm">
        {targetIssues.length > 0 && (
          <button
            type="button"
            aria-expanded={showTickets}
            onClick={() => setShowTickets((prev) => !prev)}
            className="inline-flex min-h-[28px] items-center gap-1 text-neutral-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {showTickets ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Exact tickets ({targetIssues.length})</span>
          </button>
        )}

        {assumptions.length > 0 && (
          <button
            type="button"
            aria-expanded={showAssumptions}
            onClick={() => setShowAssumptions((prev) => !prev)}
            className="inline-flex min-h-[28px] items-center gap-1 text-neutral-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {showAssumptions ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Assumptions ({assumptions.length})</span>
          </button>
        )}

        {onRequestExplanation && (
          <button
            type="button"
            onClick={handleExplain}
            disabled={explaining}
            className="inline-flex min-h-[28px] items-center gap-1.5 text-neutral-300 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {explaining ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Why this plan?</span>
          </button>
        )}
      </div>

      {showTickets && targetIssues.length > 0 && (
        <ul className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0A0A0A] max-h-64 overflow-y-auto">
          {targetIssues.map((issue) => (
            <li key={issue.id} className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm">
              <Link
                href={`/projects/${projectId}/project-manager/issues/${issue.id}`}
                className="min-w-0 truncate text-neutral-200 hover:text-white hover:underline"
              >
                <span className="mr-2 font-mono text-xs text-neutral-400">
                  {projectKey}-{issue.number}
                </span>
                <span>{issue.title}</span>
              </Link>
              <span className="shrink-0 text-xs text-neutral-400">
                {issue.priority}
                {issue.assigneeName ? ` · ${issue.assigneeName}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}

      {showAssumptions && assumptions.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-neutral-300">
          {assumptions.map((a, idx) => (
            <li key={idx}>{a}</li>
          ))}
        </ul>
      )}

      {explainError && <p className="text-sm text-amber-200">{explainError}</p>}

      {explanation && (
        <div className="space-y-2 rounded-lg border border-white/10 bg-[#0A0A0A] p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="font-medium text-white">Explanation</p>
            <span className="rounded-full border border-white/15 px-2 py-0.5 text-xs text-neutral-300">
              {explanation.provider
                ? `AI-written (${explanation.provider})`
                : 'Written from a template, no AI'}
            </span>
          </div>
          <p className="text-neutral-200 leading-relaxed">{explanation.text}</p>
        </div>
      )}

      <ConfirmPlanDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={title}
        kind={kind}
        ticketsCount={ticketsCount}
        targetSprintName={targetSprintName}
        objections={objections}
        jiraWriteBackEnabled={jiraWriteBackEnabled}
        jiraDeferVersionName={jiraDeferVersionName}
        onConfirm={onApprove}
      />
    </section>
  )
}
