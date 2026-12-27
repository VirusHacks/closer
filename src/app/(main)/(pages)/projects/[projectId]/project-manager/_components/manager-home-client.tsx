'use client'

import React, { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, CheckCircle2, Circle, History, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AttentionList, CheckedLine, ProjectHeadline, type HeadlineState } from '@/components/project'
import type { Evidence } from '@/lib/evidence/types'
import type {
  AttentionResult,
  CheckedSummary,
  ForecastStaleness,
  JiraSyncStaleness,
  SinceLastCheckSummary,
} from '@/lib/attention'
import { runNetworkCheckAction } from '../_actions/network-actions'

export interface ManagerHomeViewProps {
  projectId: string
  headlineState: HeadlineState
  targetDate: string | null
  targetChance: Evidence
  dateSafe: Evidence
  dateEven: Evidence
  workLeft: Evidence
  finishedTickets: number
  tuned: boolean
  staleness: ForecastStaleness
  jiraSync: JiraSyncStaleness
  attention: AttentionResult
  checkedSummary: CheckedSummary
  sinceLastCheck: SinceLastCheckSummary | null
  setupFlags: {
    hasTickets: boolean
    hasTargetDate: boolean
    hasBudget: boolean
    hasHourlyRates: boolean
    hasCompletedCheck: boolean
  }
  canManage: boolean
  /** Preview-only initial error state so /dev/project-pages-preview can show check-failed state. */
  initialCheckError?: string | null
  /** Optional override for preview mode (avoids server calls in dev fixtures). */
  previewMode?: boolean
}

export function ManagerHomeClient({
  projectId,
  headlineState,
  targetDate,
  targetChance,
  dateSafe,
  dateEven,
  workLeft,
  finishedTickets,
  tuned,
  staleness,
  jiraSync,
  attention,
  checkedSummary,
  sinceLastCheck,
  setupFlags,
  canManage,
  initialCheckError = null,
  previewMode = false,
}: ManagerHomeViewProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [checkError, setCheckError] = useState<string | null>(initialCheckError)
  const [liveStatus, setLiveStatus] = useState<string>('')

  const handleRunCheck = () => {
    if (previewMode) {
      setLiveStatus('Preview mode: check triggered.')
      return
    }
    setCheckError(null)
    setLiveStatus('Running delivery check...')
    startTransition(async () => {
      try {
        const res = await runNetworkCheckAction(projectId, {
          bypassDebounce: true,
        })
        if (!res.success) {
          setCheckError(res.error || 'Could not complete the check.')
          setLiveStatus(`Check failed: ${res.error || 'Unknown error'}`)
          return
        }
        setLiveStatus('Check finished. Refreshing numbers.')
        router.refresh()
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Check failed.'
        setCheckError(msg)
        setLiveStatus(`Check failed: ${msg}`)
      }
    })
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-8">
      {/* 1. Answer first: shared headline component */}
      <ProjectHeadline
        projectId={projectId}
        state={headlineState}
        targetDate={targetDate}
        targetChance={targetChance}
        dateSafe={dateSafe}
        dateEven={dateEven}
        workLeft={workLeft}
        finishedCount={finishedTickets}
        tuned={tuned}
        staleness={staleness}
        jiraSync={jiraSync}
        canManage={canManage}
        onRunCheck={handleRunCheck}
        hideSetupActions={!setupFlags.hasCompletedCheck}
        runningCheck={isPending}
        checkError={checkError}
      />

      {/* 2. First visit 3-step checklist (section 7.10) — disappears after first check */}
      {!setupFlags.hasCompletedCheck ? (
        <section aria-labelledby="first-visit-heading" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="first-visit-heading"
              className="text-xs font-semibold uppercase tracking-wider text-neutral-400"
            >
              Get started
            </h2>
            <Link
              href="/projects/import-jira"
              className="inline-flex min-h-[24px] items-center gap-1.5 text-sm text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Explore with a past release</span>
            </Link>
          </div>

          <ol className="space-y-3">
            <li className="rounded-lg border border-white/15 bg-[#111111] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                {setupFlags.hasTickets ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-label="Completed" />
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 shrink-0 text-neutral-500" aria-label="Not done yet" />
                )}
                <div>
                  <p className="text-base font-semibold text-white">1. Bring in your work</p>
                  <p className="text-sm text-neutral-400">
                    {setupFlags.hasTickets ? 'Tickets are in place.' : 'From Jira, or by hand.'}
                  </p>
                </div>
              </div>
              {!setupFlags.hasTickets && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/projects/import-jira"
                    className="inline-flex min-h-[36px] items-center rounded-md bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-neutral-200"
                  >
                    Import from Jira
                  </Link>
                  <Link
                    href={`/projects/${projectId}/project-manager/issues/new`}
                    className="inline-flex min-h-[36px] items-center rounded-md border border-white/20 px-3 py-1.5 text-sm text-white hover:bg-white/10"
                  >
                    Add a ticket
                  </Link>
                </div>
              )}
            </li>

            <li className="rounded-lg border border-white/15 bg-[#111111] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                {setupFlags.hasTargetDate ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" aria-label="Completed" />
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 shrink-0 text-neutral-500" aria-label="Not done yet" />
                )}
                <div>
                  <p className="text-base font-semibold text-white">2. Add a promised date</p>
                  <p className="text-sm text-neutral-400">
                    {setupFlags.hasTargetDate
                      ? 'Promised date is set.'
                      : 'So Closer can tell you the chance of making it. You can add a budget there too.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {!setupFlags.hasTargetDate && (
                  <Link
                    href={`/projects/${projectId}/project-manager/settings/contract`}
                    className="inline-flex min-h-[36px] items-center rounded-md border border-white/20 px-3 py-1.5 text-sm text-white hover:bg-white/10"
                  >
                    Add a date
                  </Link>
                )}
              </div>
            </li>

            <li className="rounded-lg border border-white/15 bg-[#111111] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <Circle className="mt-0.5 h-5 w-5 shrink-0 text-neutral-500" aria-label="Not done yet" />
                <div>
                  <p className="text-base font-semibold text-white">3. Run your first check</p>
                  <p className="text-sm text-neutral-400">
                    See your chance of finishing on time, and what could improve it.
                  </p>
                </div>
              </div>
              {canManage && setupFlags.hasTickets && (
                <Button
                  type="button"
                  onClick={handleRunCheck}
                  disabled={isPending}
                  className="bg-white text-black hover:bg-neutral-200"
                >
                  <RefreshCw
                    className={`mr-1.5 h-4 w-4 ${isPending ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {isPending ? 'Checking...' : 'Check now'}
                </Button>
              )}
            </li>
          </ol>
        </section>
      ) : (
        <>
          {/* 2. Needs you + Also checked */}
          <div className="space-y-4">
            <AttentionList
              attention={attention}
              projectId={projectId}
              onRunCheck={canManage ? handleRunCheck : undefined}
              runningCheck={isPending}
            />
            <CheckedLine
              summary={
                headlineState === 'no_target_date'
                  ? // The headline already asks for the date
                    {
                      ...checkedSummary,
                      notChecked: checkedSummary.notChecked.filter((n) => n.label !== 'promised date'),
                    }
                  : checkedSummary
              }
            />
          </div>

          {/* 3. Since last check (hidden if only one check or nothing changed) */}
          {sinceLastCheck && (
            <section
              aria-labelledby="since-last-check-heading"
              className="border-t border-white/10 pt-6 space-y-2"
            >
              <h2
                id="since-last-check-heading"
                className="text-xs font-semibold uppercase tracking-wider text-neutral-400"
              >
                Since last check
              </h2>
              <p className="text-base text-neutral-200">{sinceLastCheck.sentences.join(' ')}</p>
            </section>
          )}

          {/* 4. Path to the full maths on Plan */}
          <div className="border-t border-white/10 pt-6">
            <Link
              href={`/projects/${projectId}/project-manager/plan`}
              className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-medium text-neutral-200 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span>See the full forecast</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </>
      )}

      {/* Polite live region for check progress & results (section 10) */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveStatus}
      </div>
    </main>
  )
}
