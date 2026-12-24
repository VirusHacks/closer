'use client'

import React, { useState } from 'react'
import { Check, ChevronDown, Loader2, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import type { NetworkDecisionSummary } from '@/lib/network/runner'
import {
  formatDay,
  formatDayShift,
  formatMoney,
  formatPercent,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'
import { RiskTag } from '../../delivery-engine/_components/forecast/forecast-hero'

export function DecisionsPanel({
  pendingDecisions,
  appliedDecisions,
  canAct,
  busyDecisionId,
  onApprove,
  onReject,
  onUndo,
}: {
  pendingDecisions: NetworkDecisionSummary[]
  appliedDecisions: NetworkDecisionSummary[]
  canAct: boolean
  busyDecisionId: string | null
  onApprove: (decisionId: string) => void
  onReject: (decisionId: string, note?: string) => void
  onUndo: (decisionId: string) => void
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectNote, setRejectNote] = useState('')

  return (
    <section className="rounded-xl border border-[#222222] bg-[#111111] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div>
          <h2 className="text-base font-semibold text-white">Waiting on you</h2>
          <p className="text-xs text-neutral-400">
            Approving applies the change for real, updates every role feed, and re-forecasts. Every change can be undone.
          </p>
        </div>
        <Badge variant="outline" className="border-white/15 bg-white/5 text-xs text-neutral-200">
          {pendingDecisions.length} pending
        </Badge>
      </div>

      {pendingDecisions.length === 0 ? (
        <p className="py-5 text-sm text-neutral-400">
          No pending proposals right now.
        </p>
      ) : (
        <ul className="divide-y divide-white/10">
          {[...pendingDecisions].sort((a, b) => Number(b.recommended) - Number(a.recommended)).map((d) => {
            const busy = busyDecisionId === d.id
            const anyBusy = busyDecisionId !== null
            const preview = (d.actionPayload.targetIssuesPreview ?? []) as Array<{
              id: string
              number: number
              title: string
              priority: string
              assigneeName: string | null
            }>
            const neg = (d.actionPayload as { negotiation?: { stances?: Record<string, 'support' | 'neutral' | 'object'>; proposedBy?: string } }).negotiation
            const stances = EXPERT_ORDER.filter((r) => neg?.stances?.[r]).map((r) => [r, neg!.stances![r]] as const)
            const isExpanded = expandedId === d.id
            const isRejecting = rejectingId === d.id
            const imp = d.impactEstimate

            return (
              <li key={d.id} className="py-4">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_auto] lg:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-white">{d.title}</span>
                      {d.recommended && (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-black">
                          {neg ? "Arbiter's pick" : 'Recommended'}
                        </span>
                      )}
                      {neg?.proposedBy && neg.proposedBy !== 'OPTIONS' && (
                        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-neutral-300">
                          Counter-plan from {EXPERT_LABEL[neg.proposedBy] ?? neg.proposedBy}
                        </span>
                      )}
                    </div>
                    {stances.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1" aria-label="Expert stances">
                        {stances.map(([role, stance]) => (
                          <span
                            key={role}
                            className={`rounded border px-1.5 py-px text-[10px] ${
                              stance === 'support'
                                ? 'border-emerald-500/40 text-emerald-300'
                                : stance === 'object'
                                  ? 'border-amber-500/40 text-amber-300'
                                  : 'border-white/10 text-neutral-500'
                            }`}
                          >
                            {EXPERT_LABEL[role] ?? role} {stance === 'support' ? '✓' : stance === 'object' ? '✕' : '–'}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="mt-0.5 text-xs text-neutral-400">
                      {imp.safeDateAfter && imp.p85DaysDelta !== null
                        ? `Safe date ${formatDay(imp.safeDateAfter)} (${formatDayShift(imp.p85DaysDelta)})`
                        : d.description}
                    </p>
                    {(preview.length > 0 || d.reasoning) && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : d.id)}
                        aria-expanded={isExpanded}
                        className="mt-1 inline-flex items-center gap-1 text-xs text-neutral-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
                      >
                        {preview.length > 0
                          ? `Inspect ${preview.length} affected tickets & assumptions`
                          : 'Assumptions'}
                        <ChevronDown
                          className={`h-3 w-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                        />
                      </button>
                    )}
                  </div>

                  {/* Odds before -> after */}
                  <div className="text-sm tabular-nums">
                    {imp.onTimeBefore !== null && imp.onTimeAfter !== null ? (
                      <div>
                        <div className="font-medium text-white">
                          {formatPercent(imp.onTimeBefore)} → {formatPercent(imp.onTimeAfter)}{' '}
                          <span className="text-xs text-neutral-400">on time</span>
                        </div>
                        <RiskTag probability={imp.onTimeAfter} />
                      </div>
                    ) : (
                      <span className="text-xs text-neutral-400">No promised date</span>
                    )}
                  </div>

                  {/* Cost / Margin impact */}
                  <div className="text-sm tabular-nums text-neutral-200">
                    {imp.marginDelta !== null ? (
                      <span>{formatMoney(imp.marginDelta, { signed: true, compact: true })} margin</span>
                    ) : imp.costDelta !== null && Math.abs(imp.costDelta) >= 1 ? (
                      <span>
                        {imp.costDelta > 0
                          ? `saves ${formatMoney(imp.costDelta, { compact: true })}`
                          : `costs ${formatMoney(-imp.costDelta, { compact: true })} more`}
                      </span>
                    ) : (
                      <span className="text-neutral-400">no cost change</span>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      disabled={!canAct || anyBusy}
                      onClick={() => onApprove(d.id)}
                      className="bg-white text-black hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-[#338ced]"
                    >
                      {busy ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canAct || anyBusy}
                      onClick={() => {
                        if (isRejecting) {
                          setRejectingId(null)
                          setRejectNote('')
                        } else {
                          setRejectingId(d.id)
                        }
                      }}
                      className="border-white/15 bg-transparent text-neutral-200 hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-[#338ced]"
                    >
                      <X className="mr-1 h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>

                {isRejecting && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0A0A0A] p-3">
                    <Input
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      placeholder="Optional note (why rejected)…"
                      className="h-8 max-w-md border-white/15 bg-transparent text-xs text-white"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={anyBusy}
                      onClick={() => {
                        onReject(d.id, rejectNote.trim() || undefined)
                        setRejectingId(null)
                        setRejectNote('')
                      }}
                    >
                      Confirm reject
                    </Button>
                  </div>
                )}

                {isExpanded && (
                  <div className="mt-3 space-y-2 rounded-lg border border-white/10 bg-[#0A0A0A] p-3 text-xs text-neutral-300">
                    {d.reasoning && <p className="text-neutral-400">{d.reasoning}</p>}
                    {preview.length > 0 && (
                      <div>
                        <p className="mb-1.5 font-medium text-neutral-200">
                          Tickets that will move to &ldquo;Next release&rdquo; ({preview.length}):
                        </p>
                        <ul className="grid max-h-40 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
                          {preview.map((iss) => (
                            <li
                              key={iss.id}
                              className="truncate rounded border border-white/10 bg-white/[0.02] px-2 py-1 text-[11px] text-neutral-300"
                            >
                              <span className="font-mono text-neutral-400">#{iss.number}</span>{' '}
                              {iss.title}{' '}
                              <span className="text-neutral-500">
                                ({iss.priority}
                                {iss.assigneeName ? ` · ${iss.assigneeName}` : ''})
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {/* Recently applied decisions with Undo */}
      {appliedDecisions.length > 0 && (
        <div className="mt-5 border-t border-white/10 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Applied changes (reversible)
          </h3>
          <ul className="mt-2.5 space-y-2">
            {appliedDecisions.map((d) => {
              const busy = busyDecisionId === d.id
              const anyBusy = busyDecisionId !== null
              return (
                <li
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge className="bg-emerald-500/20 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/20">
                        Applied
                      </Badge>
                      <span className="text-sm font-medium text-white">{d.title}</span>
                    </div>
                    {d.executedAt && (
                      <p className="mt-0.5 text-xs text-neutral-400">
                        Applied at {new Date(d.executedAt).toLocaleTimeString()} · forecast updated across all role views
                      </p>
                    )}
                  </div>
                  {d.canUndo && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!canAct || anyBusy}
                      onClick={() => onUndo(d.id)}
                      className="border-white/20 bg-[#111111] text-xs text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#338ced]"
                    >
                      {busy ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Undo
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}

const EXPERT_LABEL: Record<string, string> = {
  DELIVERY: 'Delivery',
  COST: 'Cost',
  CAPACITY: 'Capacity',
  QUALITY: 'Quality',
  COMMITMENT: 'Commitment',
}
const EXPERT_ORDER = ['DELIVERY', 'COST', 'CAPACITY', 'QUALITY', 'COMMITMENT']
