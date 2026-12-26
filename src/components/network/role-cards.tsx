import React from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  DollarSign,
  GitBranch,
  Network,
  Sparkles,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { StoredNetworkEvent } from '@/lib/network/events'
import {
  formatDay,
  formatMoney,
  formatPercent,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'

/**
 * Developer page card: "Changes to your work"
 * Renders WORK_CHANGED payload without recomputing any numbers client-side.
 */
export function DeveloperWorkChangedCard({
  projectId,
  event,
  currentUserId,
}: {
  projectId: string
  event: StoredNetworkEvent<'WORK_CHANGED'> | null
  currentUserId: string
}) {
  const payload = event?.payload ?? null
  const myGroup = payload?.byDeveloper.find((g) => g.userId === currentUserId) ?? null
  const otherGroups = payload
    ? payload.byDeveloper.filter((g) => g.userId !== currentUserId)
    : []

  return (
    <section className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[#338ced]" />
          <h2 className="text-base font-semibold">Changes to your work</h2>
        </div>
        <Link
          href={
            event
              ? `/projects/${projectId}/project-manager/network?chain=${event.chainId}`
              : `/projects/${projectId}/project-manager/network`
          }
          className="inline-flex items-center gap-1 text-xs text-[#7ab8ff] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
        >
          View in Agent network
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!payload ? (
        <p className="mt-3 text-sm text-neutral-400">
          No scope or allocation changes have been applied yet. When the PM approves a change, moved or reassigned tickets appear here automatically.
        </p>
      ) : (
        <div className="mt-3 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0A0A0A] px-3.5 py-2.5">
            <div>
              <p className="text-sm font-medium text-white">{payload.summary}</p>
              <p className="text-xs text-neutral-400">
                {payload.totalAffectedIssues} ticket{payload.totalAffectedIssues === 1 ? '' : 's'} affected ·{' '}
                {new Date(event!.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
            <Badge variant="outline" className="border-[#338ced]/40 bg-[#338ced]/10 text-xs text-[#7ab8ff]">
              {payload.action.replace(/_/g, ' ')}
            </Badge>
          </div>

          {myGroup && myGroup.issues.length > 0 ? (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-300">
                Assigned to you ({myGroup.issues.length})
              </h3>
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {myGroup.issues.map((iss) => (
                  <li key={iss.id}>
                    <Link
                      href={`/projects/${projectId}/project-manager/issues/${iss.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0A0A0A] px-3 py-2 text-xs transition-colors hover:border-[#338ced]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
                    >
                      <span className="truncate text-neutral-100">
                        <span className="font-mono text-neutral-400">#{iss.number}</span> {iss.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-neutral-400">
                        {iss.previousSprintName ?? 'Backlog'} → {iss.newSprintName ?? 'Backlog'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-neutral-400">
              None of the tickets in the latest change were directly assigned to your account.
            </p>
          )}

          {otherGroups.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Team breakdown
              </h3>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {otherGroups.map((group) => (
                  <div
                    key={group.userName}
                    className="rounded-lg border border-white/10 bg-[#0A0A0A] p-3"
                  >
                    <div className="flex items-center justify-between text-xs font-medium text-neutral-200">
                      <span>{group.userName}</span>
                      <span className="text-neutral-400">{group.issues.length} ticket(s)</span>
                    </div>
                    <ul className="mt-1.5 space-y-1">
                      {group.issues.slice(0, 4).map((iss) => (
                        <li key={iss.id} className="truncate text-[11px] text-neutral-400">
                          <Link
                            href={`/projects/${projectId}/project-manager/issues/${iss.id}`}
                            className="hover:text-white hover:underline"
                          >
                            #{iss.number} {iss.title}
                          </Link>{' '}
                          <span className="text-neutral-500">
                            → {iss.newSprintName ?? 'Backlog'}
                          </span>
                        </li>
                      ))}
                      {group.issues.length > 4 && (
                        <li className="text-[11px] text-neutral-500">
                          +{group.issues.length - 4} more
                        </li>
                      )}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * Finance page card: "Cost of open decisions"
 * Renders COST_ASSESSED payload directly.
 */
export function FinanceCostCard({
  projectId,
  event,
}: {
  projectId: string
  event: StoredNetworkEvent<'COST_ASSESSED'> | null
}) {
  const p = event?.payload ?? null

  return (
    <section className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <DollarSign className="h-4 w-4 text-[#338ced]" />
          <h2 className="text-base font-semibold">Cost of open decisions</h2>
        </div>
        <Link
          href={
            event
              ? `/projects/${projectId}/project-manager/network?chain=${event.chainId}`
              : `/projects/${projectId}/project-manager/network`
          }
          className="inline-flex items-center gap-1 text-xs text-[#7ab8ff] hover:underline"
        >
          View in Agent network
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!p ? (
        <p className="mt-3 text-sm text-neutral-400">
          Run a network check to see budget overrun probability and the cost impact of each open PM option.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricBox label="Budget" value={p.budget ? formatMoney(p.budget) : 'Not set'} />
            <MetricBox
              label="Over-budget chance"
              value={p.overBudgetProbability !== null ? formatPercent(p.overBudgetProbability) : '—'}
              highlight={p.overBudgetProbability !== null && p.overBudgetProbability >= 0.25 ? 'warning' : 'good'}
            />
            <MetricBox label="P85 total cost" value={formatMoney(p.totalCostP85, { compact: true })} />
            <MetricBox label="Weekly burn" value={`${formatMoney(p.weeklyRunRate)}/wk`} />
          </div>

          {p.alerts.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <div className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-3.5 w-3.5" />
                Budget alerts
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {p.alerts.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          )}

          {p.options.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Cost impact per proposed option
              </h3>
              <ul className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0A0A0A]">
                {p.options.map((opt) => (
                  <li
                    key={opt.optionId}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium text-neutral-100">{opt.name}</span>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="text-neutral-400">
                        P85 {formatMoney(opt.totalCostP85, { compact: true })}
                      </span>
                      <span
                        className={`font-semibold ${
                          opt.costDelta > 0
                            ? 'text-emerald-400'
                            : opt.costDelta < 0
                              ? 'text-amber-300'
                              : 'text-neutral-400'
                        }`}
                      >
                        {opt.marginDelta !== null
                          ? `${formatMoney(opt.marginDelta, { signed: true, compact: true })} margin`
                          : opt.costDelta > 0
                            ? `saves ${formatMoney(opt.costDelta, { compact: true })}`
                            : opt.costDelta < 0
                              ? `costs ${formatMoney(-opt.costDelta, { compact: true })} more`
                              : 'no cost change'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * Sales page card: "Delivery promises"
 * Driven exclusively by COMMITMENT_ASSESSED (never depends on CSV uploads).
 */
export function SalesPromisesCard({
  projectId,
  event,
}: {
  projectId: string
  event: StoredNetworkEvent<'COMMITMENT_ASSESSED'> | null
}) {
  const p = event?.payload ?? null

  return (
    <section className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <CalendarCheck className="h-4 w-4 text-[#338ced]" />
          <h2 className="text-base font-semibold">Delivery promises</h2>
        </div>
        <Link
          href={
            event
              ? `/projects/${projectId}/project-manager/network?chain=${event.chainId}`
              : `/projects/${projectId}/project-manager/network`
          }
          className="inline-flex items-center gap-1 text-xs text-[#7ab8ff] hover:underline"
        >
          View in Agent network
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!p ? (
        <p className="mt-3 text-sm text-neutral-400">
          Run a network check to see the safe date to promise customers and the odds on active delivery commitments.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <MetricBox
              label="Safe date to promise (85%)"
              value={formatDay(p.safeDate, { year: true })}
              highlight="good"
            />
            <MetricBox
              label="Current target date"
              value={
                p.targetDate
                  ? `${formatDay(p.targetDate, { year: true })}${
                      p.targetOnTimeProbability !== null
                        ? ` · ${formatPercent(p.targetOnTimeProbability)}`
                        : ''
                    }`
                  : 'Not set'
              }
              highlight={p.targetAtRisk ? 'warning' : 'good'}
            />
            <MetricBox
              label="Likely date (50%)"
              value={formatDay(p.likelyDate, { year: true })}
            />
          </div>

          <p className="text-xs text-neutral-300">{event!.title}</p>

          {p.commitments.length > 0 ? (
            <ul className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0A0A0A]">
              {p.commitments.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-medium text-white">{c.title}</span>
                    <span className="ml-2 text-neutral-400">
                      for {c.committedTo} · {formatDay(c.committedDate, { year: true })}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-semibold text-white">
                      {formatPercent(c.onTimeProbability)} on time
                    </span>
                    <Badge
                      variant="outline"
                      className={
                        c.atRisk
                          ? 'border-amber-500/40 bg-amber-500/10 text-[10px] text-amber-300'
                          : 'border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-300'
                      }
                    >
                      {c.atRisk ? 'At risk' : 'On track'}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-neutral-400">
              No individual customer commitments recorded yet; tracking the project target date above.
            </p>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * Executives page card: "One-line status"
 * Renders STATUS_PUBLISHED payload directly.
 */
export function ExecutiveStatusCard({
  projectId,
  event,
}: {
  projectId: string
  event: StoredNetworkEvent<'STATUS_PUBLISHED'> | null
}) {
  const p = event?.payload ?? null

  return (
    <section className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#338ced]" />
          <h2 className="text-base font-semibold">One-line status</h2>
          {p && (() => {
            const isOnTrack =
              p.riskBand === 'safe' ||
              (p.onTimeProbability !== null && p.onTimeProbability >= 0.8)
            const isAtRisk = p.riskBand === 'at_risk'
            return (
              <Badge
                variant="outline"
                className={
                  isOnTrack
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-[11px] text-emerald-300'
                    : isAtRisk
                      ? 'border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-300'
                      : 'border-[#338ced]/40 bg-[#338ced]/10 text-[11px] text-[#7ab8ff]'
                }
              >
                {isOnTrack ? 'On track' : isAtRisk ? 'At risk' : 'Watch'}
              </Badge>
            )
          })()}
        </div>
        <Link
          href={
            event
              ? `/projects/${projectId}/project-manager/network?chain=${event.chainId}`
              : `/projects/${projectId}/project-manager/network`
          }
          className="inline-flex items-center gap-1 text-xs text-[#7ab8ff] hover:underline"
        >
          Inspect chain
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {!p ? (
        <p className="mt-3 text-sm text-neutral-400">
          No status published yet. Run a check in Agent network to generate an executive summary backed by the delivery and cost engines.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-lg font-semibold leading-snug text-white">{p.headline}</p>
          <ul className="space-y-1.5 text-sm text-neutral-300">
            {p.facts.map((fact) => (
              <li key={fact} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#338ced]" />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-neutral-500">
            Updated {new Date(event!.createdAt).toLocaleString()} ·{' '}
            {p.phrasedByLlm
              ? `phrased by ${p.llmProvider} (numbers verified against engine)`
              : 'deterministic engine template'}
          </p>
        </div>
      )}
    </section>
  )
}

/**
 * Compact Project page widget: latest status + pending decision count.
 */
export function ProjectNetworkWidget({
  projectId,
  latestStatus,
  pendingCount,
}: {
  projectId: string
  latestStatus: StoredNetworkEvent<'STATUS_PUBLISHED'> | null
  pendingCount: number
}) {
  return (
    <div className="rounded-xl border border-[#222222] bg-[#111111] px-4 py-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#338ced]/15 text-[#7ab8ff]">
            <Network className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Network status
              </span>
              {pendingCount > 0 && (
                <Badge className="bg-[#338ced]/20 text-[11px] font-medium text-[#7ab8ff] hover:bg-[#338ced]/20">
                  {pendingCount} waiting on you
                </Badge>
              )}
            </div>
            <p className="truncate text-sm text-neutral-100">
              {latestStatus
                ? latestStatus.payload.headline
                : 'No check run yet — open Agent network to run your first check.'}
            </p>
          </div>
        </div>
        <Link
          href={`/projects/${projectId}/project-manager/network`}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 bg-[#0A0A0A] px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
        >
          Open network
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  )
}

function MetricBox({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: 'good' | 'warning'
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-[#0A0A0A] px-3.5 py-2.5">
      <div className="text-[11px] text-neutral-400">{label}</div>
      <div
        className={`mt-1 text-base font-semibold tabular-nums ${
          highlight === 'warning'
            ? 'text-amber-300'
            : highlight === 'good'
              ? 'text-emerald-400'
              : 'text-white'
        }`}
      >
        {value}
      </div>
    </div>
  )
}
