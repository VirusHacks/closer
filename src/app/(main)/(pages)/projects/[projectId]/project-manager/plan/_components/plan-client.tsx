'use client'

import React, { useEffect, useMemo, useState, useTransition } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, ChevronDown, ChevronUp, Loader2, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  ConfirmPlanDialog,
  Metric,
  PlanCard,
  ProjectHeadline,
  type PlanObjection,
  type PlanTargetIssuePreview,
} from '@/components/project'
import {
  buildPlanChanceAfter,
  buildPlanCostChange,
  formatPlanCostDelta,
  p85DateLabel,
  PUBLIC_BACKTEST,
  type Evidence,
  type EvidenceContext,
} from '@/lib/evidence'
import type { ForecastDTO, OptionDTO } from '@/lib/forecast/service'
import type { TeamTrackRecord } from '@/lib/forecast/track-record'
import type { NetworkDecisionSummary, NetworkSnapshot } from '@/lib/network/runner'
import type { NetworkPayloadMap, StoredNetworkEvent } from '@/lib/network/events'
import { formatDay, formatPercent } from '@/lib/network/constants'
import type { ProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import { ProbabilityCurve, curvePoints } from '../../delivery-engine/_components/forecast/probability-curve'
import {
  approveDecisionAction,
  explainRecommendationAction,
  rejectDecisionAction,
  runNetworkCheckAction,
  undoDecisionAction,
} from '../../_actions/network-actions'
import { tryCustomDeliveryOption } from '../../_actions/delivery-engine-actions'

const NetworkGraph = dynamic(
  () => import('../../network/_components/network-graph').then((m) => m.NetworkGraph),
  {
    ssr: false,
    loading: () => <p className="py-6 text-sm text-neutral-400">Loading check graph...</p>,
  },
)

const ChainTimeline = dynamic(
  () => import('../../network/_components/chain-timeline').then((m) => m.ChainTimeline),
  { ssr: false },
)

type Props = {
  projectId: string
  projectKey: string
  bundle: ProjectEvidenceBundle
  snapshot: NetworkSnapshot
  curveForecast: ForecastDTO | null
  trackRecord: TeamTrackRecord
  jiraWriteBackEnabled: boolean
  jiraDeferVersionName: string
  sprints: Array<{
    id: string
    name: string
    status: string
    openItems: number
  }>
  userNames: Record<string, string>
  canManage: boolean
  initialChainRequested: boolean
}

function extractNegotiation(decision: NetworkDecisionSummary): {
  supportingCount: number
  objections: PlanObjection[]
} {
  const ap = (decision.actionPayload ?? {}) as Record<string, unknown>
  const neg = ap.negotiation as { stances?: Record<string, { stance?: string; reason?: string }> } | undefined
  let supportingCount = 0
  const objections: PlanObjection[] = []
  if (neg?.stances) {
    for (const [role, info] of Object.entries(neg.stances)) {
      if (info?.stance === 'support') supportingCount++
      else if (info?.stance === 'object' && info.reason) {
        objections.push({
          role: role.charAt(0) + role.slice(1).toLowerCase(),
          reason: info.reason,
        })
      }
    }
  }
  return { supportingCount, objections }
}

function ticketsMovedBy(decision: NetworkDecisionSummary): number {
  const ap = decision.actionPayload as {
    parameters?: { cutItems?: number }
    targetIssueIds?: string[]
  }
  return ap.parameters?.cutItems ?? ap.targetIssueIds?.length ?? 0
}

function findOptionPayload(
  events: StoredNetworkEvent[],
  optionId: string,
): NetworkPayloadMap['OPTION_PROPOSED'] | null {
  for (const ev of events) {
    if (ev.type === 'OPTION_PROPOSED' || ev.type === 'COUNTER_PROPOSED') {
      const p = ev.payload as NetworkPayloadMap['OPTION_PROPOSED']
      if (p.optionId === optionId) return p
    }
  }
  return null
}

export function PlanClient({
  projectId,
  projectKey,
  bundle,
  snapshot: initialSnapshot,
  curveForecast,
  trackRecord,
  jiraWriteBackEnabled,
  jiraDeferVersionName,
  sprints,
  userNames,
  canManage,
  initialChainRequested,
}: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [snapshot, setSnapshot] = useState(initialSnapshot)
  const [detailOpen, setDetailOpen] = useState(initialChainRequested)
  const [selectedGraphNode, setSelectedGraphNode] = useState<string | null>(null)
  const [showCurveTable, setShowCurveTable] = useState(false)
  const [liveStatus, setLiveStatus] = useState('')
  const [checkError, setCheckError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<NetworkDecisionSummary | null>(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [afterApproval, setAfterApproval] = useState<{
    decisionId: string
    title: string
    beforeProb: number | null
    afterProb: number | null
    workSummary: string | null
    writeBackFailed: boolean
  } | null>(null)

  // Custom "Try your own" controls
  const [customScope, setCustomScope] = useState<string>('PROJECT')
  const [cutItems, setCutItems] = useState<number>(10)
  const [addPeople, setAddPeople] = useState<number>(0)
  const [overtimePct, setOvertimePct] = useState<number>(0)
  const [overtimeWeeks, setOvertimeWeeks] = useState<number>(2)
  const [customResult, setCustomResult] = useState<{
    scopeName: string
    baseline: OptionDTO
    option: OptionDTO
  } | null>(null)
  const [customBusy, setCustomBusy] = useState(false)
  const [customError, setCustomError] = useState<string | null>(null)

  // The server sends a new snapshot after a refresh or when another check is opened with ?chain=
  useEffect(() => setSnapshot(initialSnapshot), [initialSnapshot])
  useEffect(() => {
    if (initialChainRequested) setDetailOpen(true)
  }, [initialChainRequested])

  const evidenceContext: EvidenceContext = useMemo(
    () => ({
      projectId,
      forecastEvent: bundle.events.latestForecast,
      costEvent: bundle.events.latestCost,
      commitmentEvent: bundle.events.latestCommitment,
    }),
    [projectId, bundle.events],
  )

  const allEvents = useMemo(
    () => [...snapshot.negotiationEvents, ...snapshot.events],
    [snapshot.events, snapshot.negotiationEvents],
  )

  // Only what the arbiter picked is "recommended". After it is rejected there is none until the next check.
  const recommendedDecision = useMemo(
    () => snapshot.pendingDecisions.find((d) => d.recommended) ?? null,
    [snapshot.pendingDecisions],
  )

  const otherPendingDecisions = useMemo(() => {
    return snapshot.pendingDecisions.filter((d) => d.id !== recommendedDecision?.id)
  }, [snapshot.pendingDecisions, recommendedDecision])

  const riskChecks = useMemo(() => {
    const seen = new Set<string>()
    const out: NetworkPayloadMap['OPTION_PROPOSED'][] = []
    for (const ev of allEvents) {
      if (ev.type === 'OPTION_PROPOSED') {
        const p = ev.payload as NetworkPayloadMap['OPTION_PROPOSED']
        if (p.isRiskCheck && !seen.has(p.optionId)) {
          seen.add(p.optionId)
          out.push(p)
        }
      }
    }
    return out
  }, [allEvents])

  /** Runs a server action and reports a thrown error (e.g. lost connection) like a refused one. */
  const run = (
    start: string,
    failure: string,
    setError: (message: string | null) => void,
    work: () => Promise<string | null>,
  ) => {
    setCheckError(null)
    setActionError(null)
    setLiveStatus(start)
    startTransition(async () => {
      let error: string | null
      try {
        error = await work()
      } catch {
        error = 'Closer could not be reached. Check your connection and try again.'
      }
      if (error) {
        setError(error)
        setLiveStatus(`${failure}: ${error}`)
        return
      }
      router.refresh()
    })
  }

  const handleRunCheck = () =>
    run('Running delivery check...', 'Check failed', setCheckError, async () => {
      const res = await runNetworkCheckAction(projectId, {
        bypassDebounce: true,
      })
      if (!res.success) return res.error
      setSnapshot(res.snapshot)
      setAfterApproval(null)
      setLiveStatus('Check completed. Updated numbers are ready.')
      return null
    })

  const handleApprove = (decision: NetworkDecisionSummary) => {
    const beforeProb =
      bundle.events.latestForecast?.payload.onTimeProbability ?? decision.impactEstimate.onTimeBefore
    run(`Applying plan: ${decision.title}`, 'Could not approve plan', setActionError, async () => {
      const res = await approveDecisionAction(projectId, decision.id)
      if (!res.success) return res.error
      setSnapshot(res.snapshot)
      setAfterApproval({
        decisionId: decision.id,
        title: decision.title,
        beforeProb,
        afterProb: res.onTimeAfter,
        workSummary: res.workSummary,
        writeBackFailed: Boolean(
          res.workSummary && /jira write-back failed|could not update jira/i.test(res.workSummary),
        ),
      })
      setLiveStatus('Plan applied and forecast updated.')
      return null
    })
  }

  const handleReject = (decision: NetworkDecisionSummary, reason?: string) =>
    run(`Recording rejection for: ${decision.title}`, 'Could not reject plan', setActionError, async () => {
      const res = await rejectDecisionAction(projectId, decision.id, reason)
      if (!res.success) return res.error
      setSnapshot(res.snapshot)
      setLiveStatus('Plan rejected. Check again to get a new recommendation.')
      return null
    })

  const handleUndo = (decisionId: string) =>
    run('Undoing applied plan...', 'Undo failed', setActionError, async () => {
      const res = await undoDecisionAction(projectId, decisionId)
      if (!res.success) return res.error
      setSnapshot(res.snapshot)
      setAfterApproval(null)
      setLiveStatus('Plan undone and forecast restored.')
      return null
    })

  const handleTryCustom = async (e: React.FormEvent) => {
    e.preventDefault()
    setCustomBusy(true)
    setCustomError(null)
    try {
      const scope =
        customScope === 'PROJECT'
          ? ({ type: 'PROJECT' } as const)
          : ({ type: 'SPRINT', sprintId: customScope } as const)
      const res = await tryCustomDeliveryOption(projectId, scope, {
        cutItems: cutItems > 0 ? cutItems : undefined,
        addPeople: addPeople > 0 ? addPeople : undefined,
        overtimeShare: overtimePct > 0 ? overtimePct / 100 : undefined,
        overtimeWeeks: overtimePct > 0 ? overtimeWeeks : undefined,
      })
      if (!res.success) {
        setCustomError(res.error)
        return
      }
      const scopeName =
        customScope === 'PROJECT'
          ? 'Whole project'
          : sprints.find((s) => s.id === customScope)?.name || 'Selected sprint'
      const opt = res.comparison.options[0]
      if (opt) {
        setCustomResult({
          scopeName,
          baseline: res.comparison.baseline,
          option: opt,
        })
      }
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Could not run custom simulation.')
    } finally {
      setCustomBusy(false)
    }
  }

  const recOptPayload = recommendedDecision
    ? findOptionPayload(allEvents, recommendedDecision.optionId)
    : null
  const recNegotiation = recommendedDecision ? extractNegotiation(recommendedDecision) : null
  const recActionPayload = (recommendedDecision?.actionPayload ?? {}) as {
    parameters?: { cutItems?: number }
    targetIssuesPreview?: PlanTargetIssuePreview[]
  }
  const recTargetIssues: PlanTargetIssuePreview[] =
    recOptPayload?.targetIssuesPreview ?? recActionPayload.targetIssuesPreview ?? []

  const syntheticRecOpt: NetworkPayloadMap['OPTION_PROPOSED'] | null =
    recOptPayload ??
    (recommendedDecision
      ? {
          optionId: recommendedDecision.optionId,
          name: recommendedDecision.title,
          summary: recommendedDecision.description,
          kind: recommendedDecision.kind,
          recommended: recommendedDecision.recommended,
          isRiskCheck: false,
          onTimeBefore: recommendedDecision.impactEstimate.onTimeBefore,
          onTimeAfter: recommendedDecision.impactEstimate.onTimeAfter,
          onTimeDelta: recommendedDecision.impactEstimate.onTimeDelta,
          safeDateBefore: recommendedDecision.impactEstimate.safeDateBefore ?? '',
          safeDateAfter: recommendedDecision.impactEstimate.safeDateAfter ?? '',
          p85DaysDelta: recommendedDecision.impactEstimate.p85DaysDelta ?? 0,
          costDelta: recommendedDecision.impactEstimate.costDelta ?? 0, // shown as unknown below when missing
          marginDelta: recommendedDecision.impactEstimate.marginDelta ?? null,
          totalCostP85: bundle.events.latestForecast?.payload.totalCostP85 ?? 0,
          overBudgetProbability: bundle.events.latestForecast?.payload.overBudgetProbability ?? null,
          parameters: recActionPayload.parameters ?? {},
          assumptions: [],
        }
      : null)

  const recCostChange: Evidence | null =
    recommendedDecision && syntheticRecOpt
      ? recOptPayload || recommendedDecision.impactEstimate.costDelta !== null
        ? buildPlanCostChange(evidenceContext, syntheticRecOpt, recommendedDecision.createdAt)
        : {
            id: 'plan.costChange',
            label: 'Cost change',
            meaning: 'Difference in cost compared with keeping the current plan.',
            known: false,
            reason: 'This check did not store a cost for the plan.',
          }
      : null

  // The curve is worked out when the page opens; the headline comes from the stored check.
  // Draw it only while both say the same thing, so the page never contradicts itself.
  const storedForecast = bundle.events.latestForecast?.payload
  const curveMatchesCheck = Boolean(
    curveForecast &&
      storedForecast &&
      !bundle.staleness.inputsChanged &&
      formatDay(curveForecast.dates.p85) === formatDay(storedForecast.p85Date) &&
      formatDay(curveForecast.dates.p50) === formatDay(storedForecast.p50Date) &&
      (curveForecast.target ? formatPercent(curveForecast.target.onTimeProbability) : null) ===
        (storedForecast.onTimeProbability !== null ? formatPercent(storedForecast.onTimeProbability) : null),
  )

  const curveData = useMemo(
    () =>
      curveForecast && curveForecast.status === 'OK' && curveForecast.remainingItems > 0
        ? curvePoints(curveForecast)
        : [],
    [curveForecast],
  )

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-10">
      {/* 1. Where we stand */}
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
        canManage={canManage}
        onRunCheck={handleRunCheck}
        runningCheck={isPending}
        checkError={checkError}
      />

      {actionError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </p>
      )}

      {/* Post-approval confirmation banner with Undo */}
      {afterApproval && (
        <section
          aria-label="Plan applied"
          className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-5 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-base font-semibold text-white">Plan applied: {afterApproval.title}</p>
              {afterApproval.beforeProb !== null && afterApproval.afterProb !== null && (
                <p className="text-sm text-emerald-100">
                  Chance moved from {formatPercent(afterApproval.beforeProb)} to{' '}
                  <strong>{formatPercent(afterApproval.afterProb)}</strong>.
                </p>
              )}
              {afterApproval.workSummary && (
                <p className="text-sm text-neutral-200">{afterApproval.workSummary}</p>
              )}
              {afterApproval.writeBackFailed && (
                <p className="flex items-center gap-1.5 text-sm text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Jira write-back failed. The change is still saved in Closer.</span>
                </p>
              )}
            </div>
            {canManage && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => handleUndo(afterApproval.decisionId)}
                className="border-white/30 text-white hover:bg-white/10"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Undo
              </Button>
            )}
          </div>
        </section>
      )}

      {/* 2. Recommended plan */}
      {recommendedDecision && syntheticRecOpt && recNegotiation && recCostChange ? (
        <PlanCard
          projectId={projectId}
          projectKey={projectKey}
          decisionId={recommendedDecision.id}
          title={recommendedDecision.title}
          kind={recommendedDecision.kind}
          ticketsCount={ticketsMovedBy(recommendedDecision)}
          targetSprintName="Next release"
          onTimeBefore={syntheticRecOpt.onTimeBefore}
          chanceAfter={buildPlanChanceAfter(evidenceContext, syntheticRecOpt, recommendedDecision.createdAt)}
          costChange={recCostChange}
          supportingCount={recNegotiation.supportingCount}
          objections={recNegotiation.objections}
          targetIssues={recTargetIssues}
          assumptions={syntheticRecOpt.assumptions}
          jiraWriteBackEnabled={jiraWriteBackEnabled}
          jiraDeferVersionName={jiraDeferVersionName}
          canManage={canManage}
          isStale={bundle.staleness.inputsChanged}
          busy={isPending}
          onApprove={() => handleApprove(recommendedDecision)}
          onReject={(reason) => handleReject(recommendedDecision, reason)}
          onRequestExplanation={async () => {
            const res = await explainRecommendationAction(projectId)
            return res.success ? res.explanation : null
          }}
          showOtherPlansHref={otherPendingDecisions.length > 0 ? '#other-plans' : undefined}
        />
      ) : (
        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Recommended plan
          </h2>
          <p className="text-base text-neutral-300">
            {otherPendingDecisions.length > 0
              ? `No plan is recommended right now. ${bundle.staleness.inputsChanged ? 'Check again to get a new recommendation.' : 'You can still compare the plans below.'}`
              : bundle.setupFlags.hasCompletedCheck
                ? 'No plan is waiting for approval right now.'
                : 'Plans appear here after the first check.'}
          </p>
        </section>
      )}

      {/* The proof behind the headline: probability curve with text summary & accessible table alternative */}
      {curveForecast && curveData.length >= 2 && curveMatchesCheck && (
        <section aria-labelledby="curve-heading" className="border-t border-white/10 pt-6 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="curve-heading" className="text-lg font-semibold text-white">
              Chance of finishing over time
            </h2>
            <button
              type="button"
              aria-expanded={showCurveTable}
              onClick={() => setShowCurveTable((prev) => !prev)}
              className="inline-flex min-h-[24px] items-center text-xs text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {showCurveTable ? 'Hide table' : 'View as table'}
            </button>
          </div>
          <p className="text-sm text-neutral-400">
            50/50 date {formatDay(curveForecast.dates.p50)}, {p85DateLabel(bundle.tuned).toLowerCase()}{' '}
            {formatDay(curveForecast.dates.p85)}
            {curveForecast.target
              ? `, promised ${formatDay(curveForecast.target.date)} (${formatPercent(curveForecast.target.onTimeProbability)} chance)`
              : ''}
            .
          </p>
          <div className="rounded-lg border border-white/10 bg-[#111111] p-4">
            <ProbabilityCurve forecast={curveForecast} height={240} />
          </div>
          {showCurveTable && (
            <div className="overflow-x-auto rounded-lg border border-white/10">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Chance of finishing by date</caption>
                <thead className="border-b border-white/10 bg-[#111111] text-xs uppercase text-neutral-400">
                  <tr>
                    <th scope="col" className="px-4 py-2.5">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-right">
                      Chance of finishing
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {curveData.map((pt) => (
                    <tr key={pt.t}>
                      <td className="px-4 py-2 text-neutral-200">
                        {formatDay(new Date(pt.t), { year: true })}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-white">{Math.round(pt.p)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 3. Other plans + separate "What could go wrong" */}
      <section
        id="other-plans"
        aria-labelledby="other-plans-heading"
        className="border-t border-white/10 pt-6 space-y-6"
      >
        <div className="space-y-1">
          <h2 id="other-plans-heading" className="text-lg font-semibold text-white">
            Other plans tested
          </h2>
          <p className="text-sm text-neutral-400">
            Every plan is tested on the same 10,000 simulated futures, so the comparison is fair.
          </p>
        </div>

        {otherPendingDecisions.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-white/15">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/10 bg-[#111111] text-xs uppercase text-neutral-400">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Plan
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Chance
                  </th>
                  <th scope="col" className="px-4 py-3">
                    {p85DateLabel(bundle.tuned)}
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Cost change
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Objections
                  </th>
                  {canManage && (
                    <th scope="col" className="px-4 py-3 text-right">
                      Action
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {otherPendingDecisions.map((dec) => {
                  const neg = extractNegotiation(dec)
                  const opt = findOptionPayload(allEvents, dec.optionId)
                  const chanceText =
                    dec.impactEstimate.onTimeAfter !== null
                      ? formatPercent(dec.impactEstimate.onTimeAfter)
                      : 'Not known'
                  const costText = !bundle.setupFlags.hasHourlyRates
                    ? 'Not known: no hourly rates set'
                    : dec.impactEstimate.costDelta === null
                      ? 'Not known'
                      : formatPlanCostDelta(dec.impactEstimate.costDelta)
                  return (
                    <tr key={dec.id} className="align-top">
                      <td className="px-4 py-3 font-medium text-white">
                        <div>{dec.title}</div>
                        {opt && opt.assumptions.length > 0 && (
                          <div className="mt-1 text-xs font-normal text-neutral-400">
                            {opt.assumptions[0]}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-white">{chanceText}</td>
                      <td className="px-4 py-3 tabular-nums text-neutral-200">
                        {dec.impactEstimate.safeDateAfter
                          ? formatDay(dec.impactEstimate.safeDateAfter)
                          : 'Not known'}
                      </td>
                      <td className="px-4 py-3 text-neutral-200">{costText}</td>
                      <td className="px-4 py-3 text-neutral-300">
                        {neg.objections.length > 0 ? (
                          <ul className="space-y-1">
                            {neg.objections.map((o, idx) => (
                              <li key={idx} className="text-xs text-amber-200">
                                <strong>{o.role}:</strong> {o.reason}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-xs text-neutral-400">None</span>
                        )}
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isPending || bundle.staleness.inputsChanged}
                            aria-label={`Approve: ${dec.title}`}
                            onClick={() => setConfirming(dec)}
                            className="border-white/20 text-white hover:bg-white/10"
                          >
                            Approve
                          </Button>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-neutral-400">No other plans are waiting.</p>
        )}

        {confirming && (
          <ConfirmPlanDialog
            open
            onOpenChange={(open) => !open && setConfirming(null)}
            title={confirming.title}
            kind={confirming.kind}
            ticketsCount={ticketsMovedBy(confirming)}
            targetSprintName="Next release"
            objections={extractNegotiation(confirming).objections}
            jiraWriteBackEnabled={jiraWriteBackEnabled}
            jiraDeferVersionName={jiraDeferVersionName}
            onConfirm={() => handleApprove(confirming)}
          />
        )}

        {/* Risk checks sit separately under "What could go wrong", NEVER among choices */}
        {riskChecks.length > 0 && (
          <div className="space-y-3 pt-2">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-neutral-400">
              What could go wrong
            </h3>
            <ul className="space-y-2">
              {riskChecks.map((rc) => (
                <li
                  key={rc.optionId}
                  className="rounded-lg border border-white/10 bg-[#111111] px-4 py-3 text-sm text-neutral-200 flex flex-wrap items-baseline justify-between gap-2"
                >
                  <div>
                    <p className="font-medium text-white">{rc.name}</p>
                    <p className="text-xs text-neutral-400">{rc.assumptions.join(' · ')}</p>
                  </div>
                  <div className="tabular-nums text-neutral-300">
                    {rc.onTimeAfter !== null ? `${formatPercent(rc.onTimeAfter)} chance` : ''} ·{' '}
                    {p85DateLabel(bundle.tuned).toLowerCase()} {formatDay(rc.safeDateAfter)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 4. Try your own (with scope picker inside) */}
      <section aria-labelledby="try-your-own-heading" className="border-t border-white/10 pt-6 space-y-4">
        <button
          type="button"
          aria-expanded={customOpen}
          onClick={() => setCustomOpen((prev) => !prev)}
          className="flex w-full min-h-[36px] items-center justify-between gap-3 text-left text-white hover:text-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <SlidersHorizontal className="h-4 w-4 text-neutral-400" aria-hidden="true" />
            <span id="try-your-own-heading" className="text-lg font-semibold">
              Try your own
            </span>
            <span className="text-sm text-neutral-400">Test a change without applying it</span>
          </span>
          {customOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
        </button>

        {customOpen && (
          <form
            onSubmit={handleTryCustom}
            className="rounded-xl border border-white/15 bg-[#111111] p-5 space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="custom-scope" className="text-xs text-neutral-400">
                  Scope
                </Label>
                <select
                  id="custom-scope"
                  value={customScope}
                  onChange={(e) => setCustomScope(e.target.value)}
                  className="h-9 w-full rounded-md border border-white/15 bg-[#0A0A0A] px-2.5 text-sm text-white"
                >
                  <option value="PROJECT">Whole project</option>
                  {sprints.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.openItems} open)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custom-cut" className="text-xs text-neutral-400">
                  Move tickets out
                </Label>
                <Input
                  id="custom-cut"
                  type="number"
                  min={0}
                  max={500}
                  value={cutItems}
                  onChange={(e) => setCutItems(Math.max(0, Number(e.target.value) || 0))}
                  className="h-9 border-white/15 bg-[#0A0A0A] text-white"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custom-add-people" className="text-xs text-neutral-400">
                  Add developers
                </Label>
                <Input
                  id="custom-add-people"
                  type="number"
                  min={0}
                  max={10}
                  value={addPeople}
                  onChange={(e) => setAddPeople(Math.max(0, Number(e.target.value) || 0))}
                  className="h-9 border-white/15 bg-[#0A0A0A] text-white"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custom-overtime" className="text-xs text-neutral-400">
                  Extra hours % ({overtimeWeeks}w)
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="custom-overtime"
                    type="number"
                    min={0}
                    max={50}
                    value={overtimePct}
                    onChange={(e) => setOvertimePct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
                    className="h-9 border-white/15 bg-[#0A0A0A] text-white"
                  />
                  <Input
                    aria-label="Overtime weeks"
                    type="number"
                    min={1}
                    max={8}
                    value={overtimeWeeks}
                    onChange={(e) => setOvertimeWeeks(Math.max(1, Math.min(8, Number(e.target.value) || 2)))}
                    className="h-9 w-16 border-white/15 bg-[#0A0A0A] text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="submit"
                variant="outline"
                disabled={customBusy}
                className="border-white/25 text-white hover:bg-white/10"
              >
                {customBusy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
                Test this plan
              </Button>
              {customScope !== 'PROJECT' && (
                <p className="text-xs text-neutral-400">
                  Testing sprint scope only. The headline at the top always reflects the whole project.
                </p>
              )}
            </div>

            {customError && <p className="text-sm text-amber-200">{customError}</p>}

            {customResult && (
              <div className="rounded-lg border border-white/10 bg-[#0A0A0A] p-4 space-y-2 text-sm">
                <p className="font-medium text-white">
                  Result
                  {customResult.scopeName !== 'Whole project' ? ` (Scope: ${customResult.scopeName})` : ''}:{' '}
                  {customResult.option.name}
                </p>
                <p className="text-neutral-200 tabular-nums">
                  {customResult.option.onTimeProbability !== null
                    ? `Chance: ${formatPercent(customResult.option.onTimeProbability)}`
                    : 'No promised date set'}{' '}
                  · {p85DateLabel(bundle.tuned)}: {formatDay(customResult.option.dates.p85)} ·{' '}
                  {bundle.setupFlags.hasHourlyRates && customResult.option.vsBaseline
                    ? formatPlanCostDelta(customResult.option.vsBaseline.p85CostDelta)
                    : 'Cost not known: no hourly rates set'}
                </p>
                {customResult.option.assumptions.length > 0 && (
                  <p className="text-xs text-neutral-400">
                    Assumptions: {customResult.option.assumptions.join(' · ')}
                  </p>
                )}
              </div>
            )}
          </form>
        )}
      </section>

      {/* 5. Why you can trust this */}
      <section aria-labelledby="trust-heading" className="border-t border-white/10 pt-6 space-y-4">
        <h2 id="trust-heading" className="text-lg font-semibold text-white">
          Why you can trust this
        </h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-white">This team&rsquo;s track record</h3>
            <p className="text-sm text-neutral-200">{trackRecord.summarySentence}</p>
            <p className="text-xs text-neutral-400">{trackRecord.overlapNote}</p>
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-white">Public backtest</h3>
            <p className="text-sm text-neutral-200">
              Across {PUBLIC_BACKTEST.checkpoints} checkpoints in {PUBLIC_BACKTEST.repositories} public
              repositories ({PUBLIC_BACKTEST.milestones} milestones), untuned 85% dates were met{' '}
              <strong>{PUBLIC_BACKTEST.untunedP85HitPct}%</strong> of the time; forecasts tuned to each
              team&rsquo;s own finished milestones were met <strong>{PUBLIC_BACKTEST.tunedP85HitPct}%</strong>{' '}
              of the time.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-white/10 pt-4 sm:grid-cols-4">
          <Metric
            evidence={bundle.evidence.workLeft}
            projectId={projectId}
            showLabel
            valueClassName="text-lg font-semibold text-white"
          />
          <Metric
            evidence={bundle.evidence.workPace}
            projectId={projectId}
            showLabel
            valueClassName="text-lg font-semibold text-white"
          />
          <Metric
            evidence={bundle.evidence.costP85}
            projectId={projectId}
            showLabel
            valueClassName="text-lg font-semibold text-white"
          />
          <Metric
            evidence={bundle.evidence.costOverChance}
            projectId={projectId}
            showLabel
            valueClassName="text-lg font-semibold text-white"
          />
        </div>
      </section>

      {/* 6. Decision history */}
      <section aria-labelledby="decision-history-heading" className="border-t border-white/10 pt-6 space-y-4">
        <h2 id="decision-history-heading" className="text-lg font-semibold text-white">
          Decision history
        </h2>

        {snapshot.recentDecisions.length > 0 ? (
          <ul className="divide-y divide-white/10 border-y border-white/10">
            {snapshot.recentDecisions.map((dec) => {
              const statusLabel =
                dec.status === 'APPROVED_BY_HUMAN'
                  ? 'Approved'
                  : dec.status === 'REJECTED_BY_HUMAN'
                    ? 'Rejected'
                    : dec.status === 'EXPIRED'
                      ? 'Superseded'
                      : dec.status
              return (
                <li key={dec.id} className="flex flex-wrap items-start justify-between gap-4 py-3 text-sm">
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-medium text-white">{dec.title}</p>
                    <p className="text-xs text-neutral-400">
                      {statusLabel}
                      {dec.reviewedAt ? ` · ${formatDay(dec.reviewedAt, { year: true })}` : ''}
                      {dec.reviewNote ? ` · Note: ${dec.reviewNote}` : ''}
                    </p>
                  </div>
                  {dec.canUndo && canManage && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleUndo(dec.id)}
                      className="border-white/20 text-white hover:bg-white/10"
                    >
                      <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Undo
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-neutral-400">
            No decisions have been approved, rejected, or undone yet.
          </p>
        )}
      </section>

      {/* 7. Full check detail (collapsed by default; loads only when opened) */}
      <section
        id="full-check"
        aria-labelledby="full-detail-heading"
        className="scroll-mt-28 border-t border-white/10 pt-6 space-y-4"
      >
        <button
          type="button"
          id="full-detail-heading"
          aria-expanded={detailOpen}
          onClick={() => setDetailOpen((prev) => !prev)}
          className="flex w-full min-h-[36px] items-center justify-between text-left text-base font-semibold text-white hover:text-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span>Full check detail</span>
          {detailOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {detailOpen && (
          <div className="space-y-6 pt-2">
            {/* Check selector */}
            {snapshot.chains.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-neutral-400">History:</span>
                {snapshot.chains.slice(0, 8).map((ch) => (
                  <Link
                    key={ch.chainId}
                    href={`/projects/${projectId}/project-manager/plan?chain=${encodeURIComponent(ch.chainId)}#full-check`}
                    className={
                      ch.chainId === snapshot.selectedChainId
                        ? 'rounded-md bg-white px-2.5 py-1 font-medium text-black'
                        : 'rounded-md border border-white/15 px-2.5 py-1 text-neutral-300 hover:bg-white/10'
                    }
                  >
                    {formatDay(ch.createdAt)} ·{' '}
                    {ch.onTimeProbability !== null ? formatPercent(ch.onTimeProbability) : '—'}
                  </Link>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-white/10 bg-[#111111] p-4">
              <NetworkGraph
                events={snapshot.events}
                selectedNode={selectedGraphNode as any}
                onSelectNode={(key) => setSelectedGraphNode((prev) => (prev === key ? null : key))}
              />
            </div>

            <ChainTimeline
              chains={snapshot.chains}
              selectedChainId={snapshot.selectedChainId}
              events={snapshot.events}
              onSelectChain={(cid) =>
                router.push(
                  `/projects/${projectId}/project-manager/plan?chain=${encodeURIComponent(cid)}#full-check`,
                )
              }
              onSelectNode={(key) => setSelectedGraphNode((prev) => (prev === key ? null : key))}
            />

            {Object.keys(userNames).length > 0 && (
              <p className="text-xs text-neutral-500">
                Check ID: <span className="font-mono">{snapshot.selectedChainId ?? 'none'}</span>
              </p>
            )}
          </div>
        )}
      </section>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveStatus}
      </div>
    </main>
  )
}
