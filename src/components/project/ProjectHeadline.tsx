'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { Evidence } from '@/lib/evidence/types'
import { p85DateLabel, tuningChipLabel } from '@/lib/evidence/tuning'
import { classifyRiskBand, daysBetween, formatDay } from '@/lib/network/constants'
import type { ForecastStaleness, JiraSyncStaleness } from '@/lib/attention/staleness'
import { StatusChip } from './StatusChip'
import { Metric } from './Metric'
import { EvidencePanel } from './EvidencePanel'

export type HeadlineState =
  | 'ok'
  | 'no_target_date'
  | 'no_tickets'
  | 'no_check'
  | 'insufficient_history'
  | 'all_done'

export interface ProjectHeadlineProps {
  projectId: string
  state: HeadlineState
  targetDate: string | null
  targetChance: Evidence
  dateSafe: Evidence
  dateEven: Evidence
  workLeft: Evidence
  finishedCount?: number
  tuned: boolean
  staleness: ForecastStaleness
  jiraSync?: JiraSyncStaleness
  canManage?: boolean
  onRunCheck?: () => void
  /** Set when the page lists the setup steps itself, so the same buttons don't appear twice. */
  hideSetupActions?: boolean
  runningCheck?: boolean
  checkError?: string | null
}

/**
 * Shared top headline rendered identically on Manager Home, Plan, and Executive.
 * Headline 28-32px, body 16px, supporting 14px. Every number opens its receipt.
 */
export function ProjectHeadline({
  projectId,
  state,
  targetDate,
  targetChance,
  dateSafe,
  dateEven,
  workLeft,
  finishedCount,
  tuned,
  staleness,
  jiraSync,
  canManage = false,
  onRunCheck,
  hideSetupActions = false,
  runningCheck = false,
  checkError = null,
}: ProjectHeadlineProps) {
  const [receiptOpen, setReceiptOpen] = useState(false)

  const primaryEvidence =
    state === 'ok' && targetChance.known
      ? targetChance
      : dateSafe.known
        ? dateSafe
        : dateEven.known
          ? dateEven
          : workLeft

  const band =
    state === 'ok' && targetChance.known && typeof targetChance.value === 'number'
      ? classifyRiskBand(targetChance.value)
      : null

  const p85Iso = dateSafe.known && typeof dateSafe.value === 'string' ? dateSafe.value : null
  const gapDays = targetDate && p85Iso ? daysBetween(targetDate, p85Iso) : null

  return (
    <header className="space-y-4 border-b border-white/10 pb-6">
      {checkError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Last check failed: {checkError}</span>
          </span>
          {canManage && onRunCheck && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRunCheck}
              disabled={runningCheck}
              className="border-amber-300/40 text-amber-100 hover:bg-amber-500/20"
            >
              <RefreshCw
                className={`mr-1.5 h-3.5 w-3.5 ${runningCheck ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Try again
            </Button>
          )}
        </div>
      )}

      {state === 'no_tickets' && (
        <div className="space-y-3">
          <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
            Bring in your work to get a forecast.
          </h1>
          <p className="text-base text-neutral-300">
            Import a Jira project or add tickets so Closer can measure your team&rsquo;s weekly pace.
          </p>
          {!hideSetupActions && (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/projects/import-jira"
                className="inline-flex min-h-[40px] items-center rounded-md bg-white px-4 py-2 text-sm font-medium text-black hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Import from Jira
              </Link>
              <Link
                href={`/projects/${projectId}/project-manager/issues/new`}
                className="inline-flex min-h-[40px] items-center rounded-md border border-white/20 px-4 py-2 text-sm font-medium text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Add a ticket
              </Link>
            </div>
          )}
        </div>
      )}

      {state === 'no_check' && (
        <div className="space-y-3">
          <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
            Ready for your first check.
          </h1>
          <p className="text-base text-neutral-300">
            <Metric
              evidence={workLeft}
              projectId={projectId}
              inline
              valueClassName="font-semibold text-white"
            />{' '}
            tickets are open. Run a check to see your odds and options.
          </p>
          {!hideSetupActions && canManage && onRunCheck && (
            <div className="pt-1">
              <Button
                type="button"
                onClick={onRunCheck}
                disabled={runningCheck}
                className="bg-white text-black hover:bg-neutral-200"
              >
                {runningCheck ? 'Checking...' : 'Check now'}
              </Button>
            </div>
          )}
        </div>
      )}

      {state === 'insufficient_history' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white max-w-2xl">
              We need a few finished tickets over 2 or more weeks before we can forecast.
            </h1>
            <StatusChip band={null} />
          </div>
          <p className="text-base text-neutral-300">
            <Metric
              evidence={workLeft}
              projectId={projectId}
              inline
              valueClassName="font-semibold text-white"
            />{' '}
            tickets left
            {typeof finishedCount === 'number' ? ` · ${finishedCount} finished so far` : ''}.
          </p>
        </div>
      )}

      {state === 'all_done' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
              All tickets in this release are done.
            </h1>
            <StatusChip band="safe" label="Done" />
          </div>
          <p className="text-base text-neutral-300">
            There are no open tickets left to forecast in the current release.
          </p>
        </div>
      )}

      {state === 'no_target_date' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
              50/50 date:{' '}
              <Metric
                evidence={dateEven}
                projectId={projectId}
                inline
                valueClassName="font-semibold text-white"
              />
              .
            </h1>
            <StatusChip band={null} label="No promised date" />
          </div>
          {p85Iso && (
            <p className="text-base text-neutral-300">
              {p85DateLabel(tuned)}:{' '}
              <Metric
                evidence={dateSafe}
                projectId={projectId}
                inline
                valueClassName="font-medium text-white"
              />
              .{' '}
              <Link
                href={`/projects/${projectId}/project-manager/settings/contract`}
                className="text-white underline underline-offset-4 hover:text-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Add a promised date
              </Link>{' '}
              to see your odds of hitting it.
            </p>
          )}
        </div>
      )}

      {state === 'ok' && targetDate && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
              <Metric
                evidence={targetChance}
                projectId={projectId}
                inline
                valueClassName="font-semibold text-white"
              />{' '}
              chance of finishing by {formatDay(targetDate)}.
            </h1>
            <StatusChip band={band} />
          </div>

          {p85Iso && (
            <p className="text-base text-neutral-300">
              {tuned ? '85% likely by ' : '85% of simulations finish by '}
              <Metric
                evidence={dateSafe}
                projectId={projectId}
                inline
                valueClassName="font-medium text-white"
              />
              {gapDays !== null && gapDays > 0
                ? `, ${gapDays} day${gapDays === 1 ? '' : 's'} after your promise.`
                : gapDays !== null && gapDays < 0
                  ? `, ${-gapDays} day${gapDays === -1 ? '' : 's'} before your promise.`
                  : gapDays === 0
                    ? ', the same day as your promise.'
                    : '.'}
            </p>
          )}
        </div>
      )}

      {/* Meta strip: tuning chip, age with exact UTC on hover/focus, staleness, Jira sync, How we know */}
      {(state === 'ok' ||
        state === 'no_target_date' ||
        state === 'insufficient_history' ||
        state === 'all_done') && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-neutral-400">
          {(state === 'ok' || state === 'no_target_date') && (
            // Neutral on purpose: amber is kept for things that need someone to act.
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs font-medium text-neutral-200">
              {tuningChipLabel(tuned)}
            </span>
          )}

          {staleness.ageLabel !== 'Not checked yet' && (
            <>
              <span aria-hidden="true">·</span>
              <span
                tabIndex={0}
                title={staleness.exactTimeUtc}
                aria-label={`${staleness.ageLabel} (${staleness.exactTimeUtc})`}
                className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {staleness.ageLabel}
              </span>
            </>
          )}

          {staleness.isStale && staleness.reason && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-amber-200">{staleness.reason}</span>
            </>
          )}

          {canManage && onRunCheck && !checkError && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onRunCheck}
                disabled={runningCheck}
                className="inline-flex min-h-[24px] items-center gap-1.5 text-sm font-medium text-neutral-200 underline underline-offset-4 hover:text-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${runningCheck ? 'animate-spin motion-reduce:animate-none' : ''}`}
                  aria-hidden="true"
                />
                {runningCheck ? 'Checking...' : 'Check again'}
              </button>
            </>
          )}

          {/* Replay is already marked once, in the project bar */}
          {jiraSync && jiraSync.label && !jiraSync.isReplay && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={jiraSync.status === 'failed' ? 'font-medium text-amber-200' : 'text-neutral-300'}
              >
                {jiraSync.label}
              </span>
            </>
          )}

          {(state === 'ok' || state === 'no_target_date') && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setReceiptOpen(true)}
                className="inline-flex min-h-[24px] items-center text-sm font-medium text-neutral-200 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                How we know
              </button>
            </>
          )}
        </div>
      )}

      <EvidencePanel
        evidence={primaryEvidence}
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        projectId={projectId}
      />
    </header>
  )
}
