'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Metric, ProjectHeadline, StatusChip } from '@/components/project'
import type { ProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import {
  classifyRiskBand,
  formatDay,
  formatPercent,
  OVER_BUDGET_ALERT_THRESHOLD,
} from '@/lib/network/constants'
import { cn } from '@/lib/utils'

export interface LastDecisionRecord {
  title: string
  status: string
  reviewedAt: string | null
  summary: string | null
}

type Props = {
  projectId: string
  bundle: ProjectEvidenceBundle
  lastDecision: LastDecisionRecord | null
}

const BAR_COLORS = {
  safe: 'bg-emerald-400',
  watch: 'bg-sky-400',
  at_risk: 'bg-amber-400',
  unknown: 'bg-neutral-500',
} as const

export function ExecutiveView({ projectId, bundle, lastDecision }: Props) {
  const [showTrendTable, setShowTrendTable] = useState(false)

  const commitments = bundle.events.latestCommitment?.payload.commitments ?? []
  const atRiskPromises = commitments.filter(
    (c) => classifyRiskBand(c.onTimeProbability) === 'at_risk',
  ).length

  const watchPromises = commitments.filter(
    (c) => classifyRiskBand(c.onTimeProbability) === 'watch',
  ).length

  const budgetProb =
    bundle.evidence.costOverChance.known && typeof bundle.evidence.costOverChance.value === 'number'
      ? bundle.evidence.costOverChance.value
      : null
  const budgetBand =
    budgetProb === null
      ? null
      : budgetProb < OVER_BUDGET_ALERT_THRESHOLD
        ? 'safe'
        : 'at_risk'

  // Chronological trend points with promised-date change markers (section 7.9)
  const rawPoints = [...bundle.events.forecastHistory]
    .reverse()
    .filter((ev) => ev.payload.onTimeProbability !== null)

  const trendPoints = rawPoints.map((ev, idx) => {
    const prev = idx > 0 ? rawPoints[idx - 1] : null
    const dateChanged = Boolean(prev && prev.payload.targetDate !== ev.payload.targetDate)
    return {
      id: ev.id,
      checkedAt: ev.createdAt,
      probability: ev.payload.onTimeProbability as number,
      targetDate: ev.payload.targetDate,
      dateChanged,
    }
  })

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-10">
      {/* 1. Headline: exact same component as Manager Home and Plan */}
      <ProjectHeadline
        projectId={projectId}
        state={bundle.headlineState}
        targetDate={bundle.events.latestForecast?.payload.targetDate ?? bundle.project.targetDate}
        targetChance={bundle.evidence.targetChance}
        dateSafe={bundle.evidence.dateSafe}
        dateEven={bundle.evidence.dateEven}
        workLeft={bundle.evidence.workLeft}
        finishedCount={bundle.counts.finishedTickets}
        tuned={bundle.tuned}
        staleness={bundle.staleness}
        jiraSync={bundle.jiraSync}
        hideSetupActions
      />

      {/* 2. Two facts the headline doesn't cover: Budget, Promises */}
      <section aria-labelledby="exec-facts-heading" className="space-y-3">
        <h2 id="exec-facts-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Key facts
        </h2>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {/* Budget */}
          <div className="space-y-1.5 border-l-2 border-white/15 pl-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs uppercase tracking-wider text-neutral-400">Budget</p>
              <StatusChip
                band={budgetBand}
                label={budgetBand === 'safe' ? 'On track' : budgetBand === 'at_risk' ? 'At risk' : 'Not known'}
              />
            </div>
            <div className="text-2xl font-semibold text-white">
              <Metric evidence={bundle.evidence.costOverChance} projectId={projectId} inline valueClassName="text-2xl font-semibold text-white" />
            </div>
            <p className="text-sm text-neutral-400">
              {bundle.evidence.costOverChance.known && 'chance of going over budget. '}
              {bundle.evidence.costP85.known && (
                <>
                  Plan for{' '}
              <Metric evidence={bundle.evidence.costP85} projectId={projectId} inline valueClassName="text-neutral-200" />
                </>
              )}
            </p>
          </div>

          {/* Promises */}
          <div className="space-y-1.5 border-l-2 border-white/15 pl-4">
            <p className="text-xs uppercase tracking-wider text-neutral-400">Promises</p>
            {commitments.length > 0 ? (
              <>
                <p className="text-2xl font-semibold text-white tabular-nums">
                  {atRiskPromises > 0
                    ? `${atRiskPromises} of ${commitments.length} at risk`
                    : watchPromises > 0
                      ? `${watchPromises} of ${commitments.length} to watch`
                      : `All ${commitments.length} on track`}
                </p>
                <p className="text-sm text-neutral-400">
                  <Link
                    href={`/projects/${projectId}/sales`}
                    className="underline underline-offset-4 hover:text-white"
                  >
                    View promises
                  </Link>
                </p>
              </>
            ) : (
              <p className="text-sm text-neutral-400 pt-1">
                {bundle.project.targetDate
                  ? `Release date ${formatDay(bundle.project.targetDate)} is the only promise recorded.`
                  : 'No promises recorded yet.'}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 3. Decision */}
      <section aria-labelledby="exec-decision-heading" className="border-t border-white/10 pt-6 space-y-2">
        <h2 id="exec-decision-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Decision
        </h2>
        {bundle.pendingDecisionsCount > 0 ? (
          <p className="text-base text-white">
            {bundle.pendingDecisionsCount === 1
              ? '1 decision is waiting for the project manager.'
              : `${bundle.pendingDecisionsCount} decisions are waiting for the project manager.`}{' '}
            <Link
              href={`/projects/${projectId}/project-manager/plan`}
              className="text-neutral-300 underline underline-offset-4 hover:text-white"
            >
              View plan
            </Link>
          </p>
        ) : lastDecision ? (
          <div className="space-y-1">
            <p className="text-base text-white">
              Last decision ({lastDecision.status.toLowerCase()}): {lastDecision.title}
            </p>
            {(lastDecision.summary || lastDecision.reviewedAt) && (
              <p className="text-sm text-neutral-400">
                {lastDecision.summary ?? ''}
                {lastDecision.reviewedAt ? ` · ${formatDay(lastDecision.reviewedAt, { year: true })}` : ''}
              </p>
            )}
          </div>
        ) : (
          <p className="text-base text-neutral-300">No decisions waiting or applied yet.</p>
        )}
      </section>

      {/* 4. Trend: chance at each check, with date axis labels & promised-date change markers */}
      <section aria-labelledby="exec-trend-heading" className="border-t border-white/10 pt-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="exec-trend-heading" className="text-base font-semibold text-white">
              Chance at each check
            </h2>
            <p className="text-sm text-neutral-400">
              Changes to the promised date are marked, because odds before and after a date change are not directly comparable.
            </p>
          </div>
          {trendPoints.length >= 2 && (
            <button
              type="button"
              aria-expanded={showTrendTable}
              onClick={() => setShowTrendTable((prev) => !prev)}
              className="inline-flex min-h-[24px] items-center text-xs text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {showTrendTable ? 'Hide table' : 'View as table'}
            </button>
          )}
        </div>

        {trendPoints.length < 2 ? (
          <p className="text-sm text-neutral-400">
            The trend appears after a second check is recorded.
          </p>
        ) : (
          <>
            <ol
              className="flex h-44 items-end gap-2 overflow-x-auto pb-2"
              aria-label="Chance of the promised date at each check"
            >
              {trendPoints.map((pt) => {
                const band = classifyRiskBand(pt.probability) ?? 'unknown'
                return (
                  <li
                    key={pt.id}
                    className="flex h-full min-w-[48px] max-w-[72px] flex-1 flex-col items-center justify-end gap-1"
                  >
                    {pt.dateChanged && (
                      <span
                        title={`Promised date changed to ${pt.targetDate ? formatDay(pt.targetDate) : 'unset'}`}
                        className="rounded border border-white/30 bg-white/10 px-1 text-[11px] font-medium text-white whitespace-nowrap"
                      >
                        New date
                      </span>
                    )}
                    <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-end gap-1">
                      <span className="shrink-0 text-xs tabular-nums text-neutral-300">
                        {formatPercent(pt.probability)}
                      </span>
                      <span
                        className={cn(
                          'w-full rounded-t',
                          BAR_COLORS[band],
                          pt.dateChanged && 'ring-1 ring-white',
                        )}
                        style={{ height: `${Math.max(6, Math.round(pt.probability * 100))}%` }}
                      />
                    </div>
                    <span className="text-xs text-neutral-400 whitespace-nowrap">
                      {formatDay(pt.checkedAt)}
                    </span>
                  </li>
                )
              })}
            </ol>

            {showTrendTable && (
              <div className="overflow-x-auto rounded-lg border border-white/10">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Chance of the promised date at each check</caption>
                  <thead className="border-b border-white/10 bg-[#111111] text-xs uppercase text-neutral-400">
                    <tr>
                      <th scope="col" className="px-4 py-2">Checked</th>
                      <th scope="col" className="px-4 py-2">Promised date</th>
                      <th scope="col" className="px-4 py-2 text-right">Chance</th>
                      <th scope="col" className="px-4 py-2">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {trendPoints.map((pt) => (
                      <tr key={pt.id}>
                        <td className="px-4 py-2 text-neutral-200">{formatDay(pt.checkedAt, { year: true })}</td>
                        <td className="px-4 py-2 text-neutral-300">
                          {pt.targetDate ? formatDay(pt.targetDate, { year: true }) : 'Not set'}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-white">
                          {formatPercent(pt.probability)}
                        </td>
                        <td className="px-4 py-2 text-xs text-neutral-400">
                          {pt.dateChanged ? 'Promised date changed' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      {/* No feed by default; link to full history on Plan */}
      <footer className="border-t border-white/10 pt-4">
        <Link
          href={`/projects/${projectId}/project-manager/plan`}
          className="inline-flex min-h-[28px] items-center gap-1 text-sm text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span>See the history</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </footer>
    </main>
  )
}
