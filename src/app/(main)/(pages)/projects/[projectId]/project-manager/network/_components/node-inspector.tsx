'use client'

import React from 'react'
import type { StoredNetworkEvent } from '@/lib/network/events'
import { Badge } from '@/components/ui/badge'
import {
  formatDay,
  formatDayShift,
  formatMoney,
  formatPercent,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'
import { nodeKeyToSourceRole, type GraphNodeKey } from './network-graph'

const NODE_DESCRIPTIONS: Record<GraphNodeKey, { title: string; engine: string }> = {
  ROUTER: { title: 'Router', engine: 'Reads risk, budget pressure, open bugs, promises and team load; wakes only the experts with something at stake' },
  QUALITY: { title: 'Quality expert', engine: 'Objective: never ship by cutting bugs or high-priority work (reads ticket types and priorities)' },
  CAPACITY: { title: 'Capacity expert', engine: 'Objective: sustainable load — overtime hours, ramp-up time, in-flight work' },
  ARBITER: { title: 'Arbiter', engine: 'Weighted vote; weights = router weight × Thompson-sampled trust (Beta posterior from your past decisions)' },
  DELIVERY: { title: 'Delivery agent', engine: 'getForecast() — calibrated bootstrap Monte Carlo (10,000 runs)' },
  OPTIONS: { title: 'Options agent', engine: 'compareDeliveryOptions() + Thompson-sampled resource recommendations' },
  COST: { title: 'Cost agent', engine: 'forecastMoney() + option vsBaseline P85 cost & margin deltas' },
  COMMITMENT: { title: 'Commitment agent', engine: 'probabilityFromForecast() against DeliveryCommitment rows & target date' },
  STATUS: { title: 'Status agent', engine: 'Deterministic template (with optional number-guarded LLM phrasing)' },
  ROLE_PM: { title: 'PM view', engine: 'Aggregated forecast, risk alerts, and human-in-the-loop decisions' },
  ROLE_DEVELOPERS: { title: 'Developers feed', engine: 'WORK_CHANGED events from applied or undone decisions' },
  ROLE_FINANCE: { title: 'Finance feed', engine: 'COST_ASSESSED events from the money model' },
  ROLE_SALES: { title: 'Sales / Account feed', engine: 'COMMITMENT_ASSESSED events & safe promise date (P85)' },
  ROLE_LEADERSHIP: { title: 'Leadership feed', engine: 'STATUS_PUBLISHED executive one-liner & 3 facts' },
}

export function NodeInspector({
  nodeKey,
  events,
  latestWorkChanged,
}: {
  nodeKey: GraphNodeKey
  events: StoredNetworkEvent[]
  latestWorkChanged?: StoredNetworkEvent<'WORK_CHANGED'> | null
}) {
  const meta = NODE_DESCRIPTIONS[nodeKey]
  const sourceRole = nodeKeyToSourceRole(nodeKey)
  const matching =
    nodeKey === 'ROLE_DEVELOPERS'
      ? latestWorkChanged
        ? [latestWorkChanged]
        : events.filter((e) => e.type === 'WORK_CHANGED')
      : events.filter((e) => e.source === sourceRole)

  const forecastEv = events.find(
    (e): e is StoredNetworkEvent<'FORECAST_UPDATED'> => e.type === 'FORECAST_UPDATED'
  )

  return (
    <div className="rounded-xl border border-[#222222] bg-[#111111] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{meta.title}</h3>
          <p className="text-xs text-neutral-400">Engine: {meta.engine}</p>
        </div>
        {matching[0] && (
          <Badge variant="outline" className="border-white/15 font-mono text-[10px] text-neutral-400">
            inputs #{matching[0].inputsHash.slice(0, 10)}
          </Badge>
        )}
      </div>

      {matching.length === 0 ? (
        <p className="mt-3 text-xs text-neutral-400">
          No events emitted by this node in the selected chain yet.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {matching.map((ev) => (
            <div key={ev.id} className="rounded-lg border border-white/10 bg-[#0A0A0A] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-white">{ev.title}</span>
                <Badge variant="secondary" className="bg-white/10 font-mono text-[10px] text-neutral-300">
                  {ev.type}
                </Badge>
              </div>

              {ev.type === 'FORECAST_UPDATED' && (
                <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <Stat label="Work left" value={`${(ev as StoredNetworkEvent<'FORECAST_UPDATED'>).payload.remainingItems} items`} />
                  <Stat label="Pace" value={`${(ev as StoredNetworkEvent<'FORECAST_UPDATED'>).payload.weeklyMean}/wk`} />
                  <Stat label="Likely (50%)" value={formatDay((ev as StoredNetworkEvent<'FORECAST_UPDATED'>).payload.p50Date)} />
                  <Stat label="Safe (85%)" value={formatDay((ev as StoredNetworkEvent<'FORECAST_UPDATED'>).payload.p85Date)} />
                </div>
              )}

              {ev.type === 'ROUTED' && (() => {
                const p = (ev as StoredNetworkEvent<'ROUTED'>).payload
                return (
                  <div className="mt-2 space-y-2 text-xs text-neutral-300">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {p.signals.map((sig) => (
                        <span key={sig.key}>
                          {sig.label}: <strong className="text-white">{sig.value}</strong>
                        </span>
                      ))}
                    </div>
                    <ul className="space-y-0.5">
                      {p.experts.map((x) => (
                        <li key={x.role}>
                          <span className="text-emerald-300">Consulted {roleLabel(x.role)}</span>{' '}
                          <span className="tabular-nums text-neutral-500">(weight {x.weight.toFixed(2)})</span> — {x.reason}
                        </li>
                      ))}
                      {p.skipped.map((x) => (
                        <li key={x.role} className="text-neutral-500">
                          Skipped {roleLabel(x.role)} — {x.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })()}

              {ev.type === 'CRITIQUE_POSTED' && (() => {
                const p = (ev as StoredNetworkEvent<'CRITIQUE_POSTED'>).payload
                return (
                  <div className="mt-2 space-y-1.5 text-xs">
                    <p className="text-neutral-400">Objective: {p.objective}</p>
                    <ul className="space-y-1">
                      {p.critiques.map((c) => (
                        <li key={`${c.planId}-${c.round}`} className="flex items-start gap-2">
                          <StanceChip stance={c.stance} veto={c.veto} />
                          <span className="min-w-0">
                            <span className="text-white">{c.planName}</span>
                            {c.round === 2 && <span className="ml-1 text-[10px] text-neutral-500">(counter-plan)</span>}
                            <span className="block text-neutral-400">{c.reason}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })()}

              {ev.type === 'ARBITRATED' && (() => {
                const p = (ev as StoredNetworkEvent<'ARBITRATED'>).payload
                return (
                  <div className="mt-2 space-y-2.5 text-xs text-neutral-300">
                    <p className="text-neutral-200">{p.rationale}</p>
                    <table className="w-full text-left tabular-nums">
                      <thead className="text-[10px] uppercase tracking-wide text-neutral-500">
                        <tr>
                          <th className="py-1 font-medium">Plan</th>
                          <th className="py-1 font-medium">Score</th>
                          <th className="py-1 font-medium">Support</th>
                          <th className="py-1 font-medium">Object</th>
                        </tr>
                      </thead>
                      <tbody>
                        {p.ranking.map((r) => (
                          <tr key={r.planId} className={r.planId === p.winnerPlanId ? 'text-emerald-300' : ''}>
                            <td className="py-0.5 pr-2">
                              {r.planName}
                              {r.proposedBy !== 'OPTIONS' && <span className="ml-1 text-[10px] text-neutral-500">by {roleLabel(r.proposedBy)}</span>}
                              {r.vetoedBy && <span className="ml-1 text-[10px] text-amber-400">vetoed by {roleLabel(r.vetoedBy)}</span>}
                            </td>
                            <td className="py-0.5 pr-2">{r.utility.toFixed(2)}</td>
                            <td className="py-0.5 pr-2">{r.supports.map(roleLabel).join(', ') || '—'}</td>
                            <td className="py-0.5">{r.objections.map(roleLabel).join(', ') || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div>
                      <p className="text-[11px] text-neutral-400">
                        Expert weights (router weight × trust sampled from your {p.decisionsLearnedFrom} past decision{p.decisionsLearnedFrom === 1 ? '' : 's'}):
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {p.weights.map((w) => (
                          <span key={w.role} className="rounded border border-white/10 px-1.5 py-0.5 tabular-nums" title={`agreed ${w.agreed}, overruled ${w.overruled}; trust mean ${w.trustMean}`}>
                            {roleLabel(w.role)} {w.weight.toFixed(2)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )
              })()}

              {(ev.type === 'OPTION_PROPOSED' || ev.type === 'COUNTER_PROPOSED') && (() => {
                const p = (ev as StoredNetworkEvent<'OPTION_PROPOSED'>).payload
                return (
                  <div className="mt-2 space-y-2 text-xs text-neutral-300">
                    <div className="flex flex-wrap gap-3 tabular-nums">
                      {p.onTimeAfter !== null && (
                        <span>
                          On-time: <strong className="text-white">{formatPercent(p.onTimeAfter)}</strong>
                        </span>
                      )}
                      <span>
                        Safe date: <strong className="text-white">{formatDay(p.safeDateAfter)}</strong> ({formatDayShift(p.p85DaysDelta)})
                      </span>
                      <span>
                        Cost:{' '}
                        <strong className="text-white">
                          {p.costDelta > 0
                            ? `saves ${formatMoney(p.costDelta, { compact: true })}`
                            : p.costDelta < 0
                              ? `costs ${formatMoney(-p.costDelta, { compact: true })} more`
                              : 'no change'}
                        </strong>
                      </span>
                    </div>
                    {p.assumptions.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-neutral-400">
                        {p.assumptions.map((a) => (
                          <li key={a}>{a}</li>
                        ))}
                      </ul>
                    )}
                    {p.targetIssuesPreview && p.targetIssuesPreview.length > 0 && (
                      <div className="rounded border border-white/10 bg-white/[0.02] p-2">
                        <p className="mb-1 text-[11px] font-medium text-neutral-300">
                          Selected lowest-priority items ({p.targetIssuesPreview.length}):
                        </p>
                        <ul className="max-h-28 space-y-0.5 overflow-y-auto text-[11px] text-neutral-400">
                          {p.targetIssuesPreview.slice(0, 6).map((iss) => (
                            <li key={iss.id} className="truncate">
                              #{iss.number} {iss.title} ({iss.priority}
                              {iss.assigneeName ? ` · ${iss.assigneeName}` : ''})
                            </li>
                          ))}
                          {p.targetIssuesPreview.length > 6 && (
                            <li className="text-neutral-500">
                              +{p.targetIssuesPreview.length - 6} more items
                            </li>
                          )}
                        </ul>
                      </div>
                    )}
                  </div>
                )
              })()}

              {ev.type === 'COST_ASSESSED' && (() => {
                const p = (ev as StoredNetworkEvent<'COST_ASSESSED'>).payload
                return (
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <Stat label="Budget" value={p.budget ? formatMoney(p.budget) : 'Not set'} />
                    <Stat
                      label="Overrun chance"
                      value={p.overBudgetProbability !== null ? formatPercent(p.overBudgetProbability) : '—'}
                    />
                    <Stat label="P85 total cost" value={formatMoney(p.totalCostP85, { compact: true })} />
                    <Stat label="Weekly burn" value={`${formatMoney(p.weeklyRunRate)}/wk`} />
                  </div>
                )
              })()}

              {ev.type === 'COMMITMENT_ASSESSED' && (() => {
                const p = (ev as StoredNetworkEvent<'COMMITMENT_ASSESSED'>).payload
                return (
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                    <Stat label="Safe to promise" value={formatDay(p.safeDate, { year: true })} />
                    <Stat label="Target date" value={p.targetDate ? formatDay(p.targetDate, { year: true }) : 'None'} />
                    <Stat
                      label="Target odds"
                      value={p.targetOnTimeProbability !== null ? formatPercent(p.targetOnTimeProbability) : '—'}
                    />
                  </div>
                )
              })()}

              {ev.type === 'STATUS_PUBLISHED' && (() => {
                const p = (ev as StoredNetworkEvent<'STATUS_PUBLISHED'>).payload
                return (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-neutral-300">
                    {p.facts.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                )
              })()}

              {ev.type === 'WORK_CHANGED' && (() => {
                const p = (ev as StoredNetworkEvent<'WORK_CHANGED'>).payload
                return (
                  <div className="mt-2 space-y-1.5 text-xs text-neutral-300">
                    {p.byDeveloper.map((group) => (
                      <div key={group.userName} className="flex items-center justify-between text-[11px]">
                        <span className="text-neutral-200">{group.userName}</span>
                        <span className="text-neutral-400">{group.issues.length} ticket(s)</span>
                      </div>
                    ))}
                  </div>
                )
              })()}
            </div>
          ))}

          {forecastEv && (nodeKey === 'DELIVERY' || nodeKey === 'OPTIONS' || nodeKey === 'COST') && (
            <div className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-[11px] text-neutral-400">
              <span className="font-medium text-neutral-300">Engine inputs:</span>{' '}
              {forecastEv.payload.inputsSummary.remainingItems} open items ·{' '}
              {forecastEv.payload.inputsSummary.weeklyThroughput.length} weeks history [
              {forecastEv.payload.inputsSummary.weeklyThroughput.join(', ')}] ·{' '}
              {forecastEv.payload.inputsSummary.teamSize} people ·{' '}
              {formatMoney(forecastEv.payload.inputsSummary.weeklyRunRate)}/wk
              {forecastEv.payload.calibrationObservations
                ? ` · calibrated on ${forecastEv.payload.calibrationObservations} past checkpoints`
                : ''}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function roleLabel(role: string): string {
  return ({ DELIVERY: 'Delivery', COST: 'Cost', CAPACITY: 'Capacity', QUALITY: 'Quality', COMMITMENT: 'Commitment', OPTIONS: 'Options' } as Record<string, string>)[role] ?? role
}

function StanceChip({ stance, veto }: { stance: 'support' | 'neutral' | 'object'; veto: boolean }) {
  const cls =
    stance === 'support'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
      : stance === 'object'
        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
        : 'border-white/15 bg-white/5 text-neutral-400'
  return (
    <span className={`mt-0.5 shrink-0 rounded border px-1.5 py-px text-[10px] font-medium ${cls}`}>
      {veto ? 'veto' : stance === 'support' ? 'supports' : stance === 'object' ? 'objects' : 'neutral'}
    </span>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-white/10 bg-white/[0.02] px-2.5 py-1.5">
      <div className="text-[10px] text-neutral-400">{label}</div>
      <div className="mt-0.5 font-medium tabular-nums text-white">{value}</div>
    </div>
  )
}
