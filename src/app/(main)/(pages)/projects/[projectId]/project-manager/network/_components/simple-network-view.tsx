'use client'

import React, { useLayoutEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Loader2, Minus, RotateCcw, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { NetworkSnapshot } from '@/lib/network/runner'
import type { StoredNetworkEvent } from '@/lib/network/events'
import type { Explanation } from '@/lib/network/explain'
import { classifyRiskBand } from '@/lib/network/constants'
import { isForecastTuned, p85DateLabel } from '@/lib/evidence/tuning'
import { formatDay, formatMoney, formatPercent } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'
import { explainRecommendationAction } from '../../_actions/network-actions'

type Stance = 'support' | 'neutral' | 'object'
type Critique = { planId: string; planName: string; round: 1 | 2; stance: Stance; score: number; reason: string; veto: boolean }
type Plan = { id: string; name: string; onTimeAfter: number | null; costDelta: number; safeDateAfter: string; proposedBy: string | null }

const AGENTS: Array<{ role: 'QUALITY' | 'CAPACITY' | 'COST' | 'COMMITMENT'; name: string; job: string }> = [
  { role: 'QUALITY', name: 'Quality', job: 'protects bugs and important work' },
  { role: 'CAPACITY', name: 'Capacity', job: 'protects the people' },
  { role: 'COST', name: 'Cost', job: 'protects the budget' },
  { role: 'COMMITMENT', name: 'Commitment', job: 'protects what was promised' },
]

/** Short, everyday names for plans. */
export function plainPlanName(name: string): string {
  return name
    .replace(/^Move (\d+) lowest-priority items to a later phase$/, 'Move $1 low-priority tickets')
    .replace(/^Move (\d+) lower-priority items, keep bugs and high-priority work$/, 'Move $1 tickets, keep the bugs')
    .replace(/^Move (\d+) lower-priority items.*$/, 'Move $1 low-priority tickets')
    .replace(/^Add one developer$/, 'Add a developer')
    .replace(/^Short push: \+(\d+)% hours for (\d+) weeks$/, 'Overtime for $2 weeks')
}

const money = (d: number) => (d > 0 ? `saves ${formatMoney(d, { compact: true })}` : d < 0 ? `costs ${formatMoney(-d, { compact: true })} more` : 'same cost')

function StanceChip({ stance }: { stance: Stance | null }) {
  if (!stance) return null
  const style =
    stance === 'support'
      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
      : stance === 'object'
        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
        : 'border-white/15 bg-white/5 text-neutral-400'
  const Icon = stance === 'support' ? Check : stance === 'object' ? X : Minus
  const label = stance === 'support' ? 'Backs the pick' : stance === 'object' ? 'Objects to the pick' : 'Neutral on the pick'
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${style}`}>
      <Icon className="h-3 w-3" aria-hidden />
      {label}
    </span>
  )
}

type Edge = { d: string; tone: 'flow' | 'support' | 'object' | 'neutral' }

/**
 * Lays the agent cards out as a left-to-right graph and draws the links between them:
 * Delivery -> plans -> each agent -> arbiter. Agent-to-arbiter links take the agent's stance colour.
 */
function AgentGraph({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState<Edge[]>([])
  const [size, setSize] = useState({ w: 0, h: 0 })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const box = el.getBoundingClientRect()
      const r = (key: string) => {
        const n = el.querySelector(`[data-agent="${key}"]`)
        if (!n) return null
        const b = n.getBoundingClientRect()
        return { l: b.left - box.left, r: b.right - box.left, t: b.top - box.top, b: b.bottom - box.top, cx: b.left - box.left + b.width / 2, cy: b.top - box.top + b.height / 2 }
      }
      const curve = (x1: number, y1: number, x2: number, y2: number) => {
        const dx = Math.max(24, (x2 - x1) * 0.5)
        return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
      }
      const out: Edge[] = []
      const del = r('DELIVERY')
      const opt = r('OPTIONS')
      const arb = r('ARBITER')
      if (del && opt) out.push({ d: `M ${del.cx} ${del.b} L ${opt.cx} ${opt.t}`, tone: 'flow' })
      for (const role of AGENTS.map((a) => a.role)) {
        const ag = r(role)
        if (!ag) continue
        if (opt) out.push({ d: curve(opt.r, opt.cy, ag.l, ag.cy), tone: 'flow' })
        const stance = el.querySelector(`[data-agent="${role}"]`)?.getAttribute('data-stance') || 'neutral'
        if (arb) out.push({ d: curve(ag.r, ag.cy, arb.l, arb.cy), tone: (stance as Edge['tone']) || 'neutral' })
      }
      setEdges(out)
      setSize({ w: box.width, h: box.height })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [children])

  const stroke = { flow: '#4b5563', support: '#34d399', object: '#fbbf24', neutral: '#6b7280' }
  return (
    <div ref={ref} className="relative mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.55fr)_minmax(0,0.95fr)] lg:gap-x-16">
      <svg className="pointer-events-none absolute inset-0 hidden lg:block" width={size.w} height={size.h} aria-hidden>
        <defs>
          {Object.entries(stroke).map(([k, c]) => (
            <marker key={k} id={`arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={c} />
            </marker>
          ))}
        </defs>
        {edges.map((e, i) => (
          <path key={i} d={e.d} fill="none" stroke={stroke[e.tone]} strokeWidth={e.tone === 'flow' ? 1.75 : 2.25} strokeDasharray="6 6" className="agent-edge" markerEnd={`url(#arrow-${e.tone})`} />
        ))}
      </svg>
      {children}
      <style>{`.agent-edge { animation: agent-edge-flow 1.2s linear infinite; } @keyframes agent-edge-flow { to { stroke-dashoffset: -24; } } @media (prefers-reduced-motion: reduce) { .agent-edge { animation: none; } }`}</style>
    </div>
  )
}

export function SimpleNetworkView({
  projectId,
  snapshot,
  canAct,
  busyDecisionId,
  onApprove,
  onUndo,
  onShowDetails,
}: {
  projectId: string
  snapshot: NetworkSnapshot
  canAct: boolean
  busyDecisionId: string | null
  onApprove: (id: string) => void
  onUndo: (id: string) => void
  onShowDetails: () => void
}) {
  const [explaining, setExplaining] = useState(false)
  const [explanation, setExplanation] = useState<Explanation | null>(null)
  const [explainError, setExplainError] = useState<string | null>(null)

  const f = snapshot.latestForecast?.payload ?? null
  const neg = snapshot.negotiationEvents
  const arb = neg.find((e): e is StoredNetworkEvent<'ARBITRATED'> => e.type === 'ARBITRATED')?.payload ?? null
  const critiques = new Map<string, Critique[]>()
  for (const e of neg) if (e.type === 'CRITIQUE_POSTED') {
    const p = (e as StoredNetworkEvent<'CRITIQUE_POSTED'>).payload
    critiques.set(p.role, p.critiques as Critique[])
  }
  const plans: Plan[] = []
  for (const e of neg) {
    if (e.type !== 'OPTION_PROPOSED' && e.type !== 'COUNTER_PROPOSED') continue
    const p = (e as StoredNetworkEvent<'COUNTER_PROPOSED'>).payload
    if (p.isRiskCheck) continue
    plans.push({ id: p.optionId, name: p.name, onTimeAfter: p.onTimeAfter, costDelta: p.costDelta, safeDateAfter: p.safeDateAfter, proposedBy: e.type === 'COUNTER_PROPOSED' ? p.proposedBy : null })
  }
  const winner = plans.find((p) => p.id === arb?.winnerPlanId) ?? null
  const pick = winner ? snapshot.pendingDecisions.find((d) => d.optionId === winner.id) ?? null : null
  const applied = snapshot.appliedDecisions[0] ?? null
  const negForecast = neg.find((e): e is StoredNetworkEvent<'FORECAST_UPDATED'> => e.type === 'FORECAST_UPDATED')?.payload ?? null

  const headline = (role: string): { plan: string; reason: string; stance: Stance | null } | null => {
    const list = critiques.get(role)
    if (!list) return null
    const onPick = winner ? list.find((c) => c.planId === winner.id) ?? null : null
    const worst = list.filter((c) => c.round === 1 && c.stance === 'object').sort((a, b) => a.score - b.score)[0]
    const c = onPick?.stance === 'object' ? onPick : worst ?? onPick
    if (!c) return null
    return { plan: plainPlanName(c.planName), reason: c.reason, stance: onPick?.stance ?? null }
  }

  const explain = async () => {
    setExplaining(true)
    setExplainError(null)
    const res = await explainRecommendationAction(projectId)
    if (res.success) setExplanation(res.explanation)
    else setExplainError(res.error)
    setExplaining(false)
  }

  const onTimeTone = (p: number | null) => {
    const band = classifyRiskBand(p)
    if (band === 'safe') return 'text-emerald-400'
    if (band === 'watch') return 'text-sky-300'
    if (band === 'at_risk') return 'text-amber-400'
    return 'text-white'
  }
  const tuned = isForecastTuned(f?.calibrationApplied)
  const p85Title = p85DateLabel(tuned)
  const runsText = f?.runs ? ` · ${f.runs.toLocaleString('en-US')} possible futures from this team\u2019s real pace` : ''

  return (
    <div className="space-y-5">
      {/* 1. What's happening */}
      <section aria-labelledby="whats-happening" className="rounded-2xl border border-[#222222] bg-[#111111] p-6">
        <h2 id="whats-happening" className="text-sm text-neutral-400">What’s happening</h2>
        {f ? (
          <>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-white">
              {f.targetDate && f.onTimeProbability !== null ? (
                <>
                  {formatDay(f.targetDate)} has a <span className={onTimeTone(f.onTimeProbability)}>{formatPercent(f.onTimeProbability)}</span> chance.
                </>
              ) : (
                <>50/50 date {formatDay(f.p50Date)}.</>
              )}{' '}
              <span className="text-neutral-300">{p85Title}: {formatDay(f.p85Date)}.</span>
            </p>
            <p className="mt-2 text-base text-neutral-400">
              {f.remainingItems} tickets left · about {Math.round(f.weeklyMean)} finished a week{runsText}
            </p>
          </>
        ) : (
          <p className="mt-1 text-lg text-neutral-300">No forecast yet. Run a check.</p>
        )}
      </section>

      {/* 2. How the agents worked it out */}
      {arb && winner && (
        <section aria-labelledby="agents-flow" className="rounded-2xl border border-[#222222] bg-[#111111] p-6">
          <h2 id="agents-flow" className="text-lg font-semibold text-white">How the agents worked it out</h2>
          <p className="mt-0.5 text-sm text-neutral-400">Each agent guards one thing. Every number comes from the forecast, not from AI.</p>
          <AgentGraph>
            <div className="flex min-w-0 flex-col gap-10">
              <div>
                <div className="mb-2 text-sm text-neutral-400">Forecast</div>
                <div data-agent="DELIVERY" className="rounded-xl border border-white/10 bg-[#0c0c0c] p-4">
                  <div className="text-base font-semibold text-white">Delivery</div>
                  <div className="text-sm text-neutral-400">watches the date</div>
                  {negForecast?.targetDate && negForecast.onTimeProbability !== null && (
                    <p className="mt-2 text-[15px] leading-snug text-neutral-100">
                      “{formatDay(negForecast.targetDate)} is at {formatPercent(negForecast.onTimeProbability)}. We need options.”
                    </p>
                  )}
                </div>
              </div>
              <div data-agent="OPTIONS" className="rounded-xl border border-white/10 bg-[#0c0c0c] p-4">
                <div className="text-base font-semibold text-white">{plans.length} plans tested</div>
                <div className="text-sm text-neutral-400">
                  {f?.runs ? `each on the same ${f.runs.toLocaleString('en-US')} futures` : 'each on the same seeded futures'}
                </div>
                <ul className="mt-3 space-y-1.5 text-[14px]">
                  {plans.map((p) => (
                    <li key={p.id} className="flex items-baseline justify-between gap-2">
                      <span className={`truncate ${p.id === winner.id ? 'font-semibold text-emerald-300' : 'text-neutral-200'}`}>
                        {plainPlanName(p.name)}
                        {p.proposedBy && <span className="ml-1 text-xs font-normal text-neutral-500">· by {p.proposedBy.charAt(0) + p.proposedBy.slice(1).toLowerCase()}</span>}
                      </span>
                      <span className="shrink-0 tabular-nums text-neutral-400">{p.onTimeAfter !== null ? formatPercent(p.onTimeAfter) : ''}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex min-w-0 flex-col">
              <div className="mb-2 text-sm text-neutral-400">Agents check every plan</div>
              <div className="flex flex-1 flex-col justify-between gap-3">
                {AGENTS.map((a) => {
                  const h = headline(a.role)
                  return (
                    <div key={a.role} data-agent={a.role} data-stance={h?.stance ?? ''} className="rounded-xl border border-white/10 bg-[#0c0c0c] px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-base font-semibold text-white">{a.name}</span>
                          <span className="ml-2 text-xs text-neutral-500">{a.job}</span>
                        </div>
                        <StanceChip stance={h?.stance ?? null} />
                      </div>
                      {h ? (
                        <p className="mt-1 text-[15px] leading-snug text-neutral-100">
                          <span className="text-neutral-500">On “{h.plan}”: </span>
                          {h.reason}
                        </p>
                      ) : (
                        <p className="mt-1 text-[14px] text-neutral-500">Not needed this time.</p>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="flex min-w-0 flex-col">
              <div className="mb-2 text-sm text-neutral-400">Arbiter picks</div>
              <div className="flex flex-1 items-center">
                <div data-agent="ARBITER" className="w-full rounded-xl border border-emerald-500/40 bg-emerald-500/[0.06] p-4">
                  <div className="text-sm text-emerald-300">Recommends</div>
                  <div className="mt-0.5 text-lg font-semibold leading-snug text-white">{plainPlanName(winner.name)}</div>
                  <div className="mt-2 text-[15px] text-neutral-200">
                    {winner.onTimeAfter !== null && <span className="font-semibold text-emerald-300">{formatPercent(winner.onTimeAfter)}</span>} for {negForecast?.targetDate ? formatDay(negForecast.targetDate) : 'the date'} · {money(winner.costDelta)}
                  </div>
                  {(() => {
                    const r = arb.ranking.find((x) => x.planId === winner.id)
                    if (!r) return null
                    return (
                      <div className="mt-2 text-sm text-neutral-400">
                        {r.supports.length} agree{r.objections.length ? ` · ${r.objections.length} object${r.objections.length === 1 ? 's' : ''}` : ' · no objections'}
                      </div>
                    )
                  })()}
                  <div className="mt-2 text-xs text-neutral-500">Learns from which advice you take.</div>
                </div>
              </div>
            </div>
          </AgentGraph>
        </section>
      )}

      {/* 3. Your call */}
      <section aria-labelledby="your-call" className="rounded-2xl border border-[#222222] bg-[#111111] p-6">
        <h2 id="your-call" className="text-sm text-neutral-400">Your call</h2>
        {pick && winner ? (
          <>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xl font-semibold text-white">{plainPlanName(winner.name)}</div>
                <div className="mt-1 text-base text-neutral-300">
                  {pick.impactEstimate.onTimeBefore !== null && pick.impactEstimate.onTimeAfter !== null && (
                    <>
                      {negForecast?.targetDate ? formatDay(negForecast.targetDate) : 'Date'}: {formatPercent(pick.impactEstimate.onTimeBefore)} → <span className="font-semibold text-emerald-300">{formatPercent(pick.impactEstimate.onTimeAfter)}</span> ·{' '}
                    </>
                  )}
                  {money(winner.costDelta)} · safe date {formatDay(winner.safeDateAfter)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={explain} disabled={explaining} className="border-white/15 bg-transparent text-neutral-100 hover:bg-white/5">
                  {explaining ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Sparkles className="mr-1.5 h-4 w-4" />}
                  Why this plan?
                </Button>
                <Button variant="outline" onClick={onShowDetails} className="border-white/15 bg-transparent text-neutral-100 hover:bg-white/5">
                  See all {plans.length} plans
                </Button>
                <Button
                  onClick={() => onApprove(pick.id)}
                  disabled={!canAct || busyDecisionId !== null}
                  className="bg-white text-black hover:bg-white/90"
                >
                  {busyDecisionId === pick.id ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />}
                  Approve
                </Button>
              </div>
            </div>
            {explainError && <p role="alert" className="mt-3 text-sm text-amber-300">{explainError}</p>}
            {explanation && (
              <div className="mt-4 rounded-xl border border-violet-400/30 bg-violet-500/[0.07] p-4" aria-live="polite">
                <p className="text-[16px] leading-relaxed text-neutral-100">{explanation.text}</p>
                <p className="mt-2 flex items-center gap-1.5 text-xs text-violet-200/80">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  {explanation.provider
                    ? `Written by AI (${explanation.provider}) · every number checked against the forecast`
                    : 'Written by Commando from the agents’ reasons (AI not used this time)'}
                </p>
              </div>
            )}
          </>
        ) : applied ? (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xl font-semibold text-white">Approved: {plainPlanName(applied.title)}</div>
              <div className="mt-1 text-base text-neutral-300">The forecast re-ran and every role’s view is updated.</div>
            </div>
            <Button variant="outline" onClick={() => onUndo(applied.id)} disabled={!canAct || busyDecisionId !== null} className="border-white/15 bg-transparent text-neutral-100 hover:bg-white/5">
              {busyDecisionId === applied.id ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-1.5 h-4 w-4" />}
              Undo
            </Button>
          </div>
        ) : (
          <p className="mt-1 text-lg text-neutral-300">Nothing needs your decision right now.</p>
        )}
      </section>

      <button
        type="button"
        onClick={onShowDetails}
        className="inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
      >
        <ChevronDown className="h-4 w-4" aria-hidden />
        Show details: the full graph, every message, and the scores
      </button>
    </div>
  )
}
