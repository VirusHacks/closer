import React from 'react'
import Link from 'next/link'
import { ArrowUpRight, CalendarCheck, DollarSign, ListChecks, Target } from 'lucide-react'
import type { StoredNetworkEvent } from '@/lib/network/events'
import { classifyRiskBand, type NetworkRiskBand, RISK_BAND_LABEL } from '@/lib/network/constants'
import { isForecastTuned, p85DateLabel } from '@/lib/evidence/tuning'
import {
  daysBetween,
  formatDay,
  formatMoney,
  formatPercent,
} from '../../project-manager/delivery-engine/_components/forecast/format'
import { cn } from '@/lib/utils'

/**
 * The executive's numbers, read from the same stored events as the one-line status above:
 * the delivery forecast, the cost assessment and the promises. Nothing is recomputed here,
 * so these tiles always agree with the status line, the PM's forecast and the finance page.
 */

type Props = {
  projectId: string
  status: StoredNetworkEvent<'STATUS_PUBLISHED'> | null
  forecast: StoredNetworkEvent<'FORECAST_UPDATED'> | null
  commitment: StoredNetworkEvent<'COMMITMENT_ASSESSED'> | null
  history: StoredNetworkEvent<'FORECAST_UPDATED'>[]
  pendingDecisions: number
}

const BAND: Record<NetworkRiskBand | 'unknown', { label: string; text: string; bar: string }> = {
  safe: { label: RISK_BAND_LABEL.safe, text: 'text-emerald-300', bar: 'bg-emerald-400' },
  watch: { label: RISK_BAND_LABEL.watch, text: 'text-[#7ab8ff]', bar: 'bg-[#338ced]' },
  at_risk: { label: RISK_BAND_LABEL.at_risk, text: 'text-amber-300', bar: 'bg-amber-400' },
  unknown: { label: 'Not enough data', text: 'text-neutral-300', bar: 'bg-neutral-500' },
} as const

function Tile({ icon: Icon, label, value, valueClass, note }: { icon: typeof Target; label: string; value: string; valueClass?: string; note: string }) {
  return (
    <div className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
      <div className="flex items-center justify-between text-sm text-neutral-400">
        <span>{label}</span>
        <Icon className="h-4 w-4" aria-hidden />
      </div>
      <p className={cn('mt-2 text-3xl font-semibold tabular-nums', valueClass)}>{value}</p>
      <p className="mt-1 text-xs text-neutral-400">{note}</p>
    </div>
  )
}

export function ExecutiveSummary({ projectId, status, forecast, commitment, history, pendingDecisions }: Props) {
  const s = status?.payload ?? null
  const f = forecast?.payload ?? null
  const networkHref = `/projects/${projectId}/project-manager/network`

  if (!s && !f) {
    return (
      <div className="px-6 pb-6">
        <div className="rounded-xl border border-dashed border-[#333333] p-6 text-sm text-neutral-400">
          No forecast yet. The project manager runs a check in{' '}
          <Link href={networkHref} className="text-[#7ab8ff] hover:underline">Agent network</Link>, and these numbers fill in.
        </div>
      </div>
    )
  }

  const target = s?.targetDate ?? f?.targetDate ?? null
  const onTime = s?.onTimeProbability ?? f?.onTimeProbability ?? null
  const safeDate = s?.safeDate ?? f?.p85Date ?? null
  const remaining = s?.remainingItems ?? f?.remainingItems ?? null
  const overBudget = s?.overBudgetProbability ?? f?.overBudgetProbability ?? null
  const resolvedBand = classifyRiskBand(onTime)
  const band = BAND[resolvedBand ?? 'unknown']
  const tuned = isForecastTuned(f?.calibrationApplied)
  const p85Title = p85DateLabel(tuned)
  const gap = target && safeDate ? daysBetween(target, safeDate) : null

  const points = [...history].reverse().filter((e) => e.payload.onTimeProbability !== null)

  return (
    <div className="space-y-4 px-6 pb-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile
          icon={Target}
          label={target ? `Chance of ${formatDay(target)}` : 'Promised date'}
          value={onTime !== null ? formatPercent(onTime) : '—'}
          valueClass={onTime !== null ? band.text : undefined}
          note={target ? `${band.label} · the date that was promised` : 'No promised date set for this release'}
        />
        <Tile
          icon={CalendarCheck}
          label={p85Title}
          value={safeDate ? formatDay(safeDate) : 'Not known'}
          note={
            gap === null
              ? '85% of simulated futures finish by then'
              : gap > 0
                ? `${gap} day${gap === 1 ? '' : 's'} after the promise`
                : gap < 0
                  ? `${-gap} day${gap === -1 ? '' : 's'} before the promise`
                  : 'Same day as the promise'
          }
        />
        <Tile
          icon={ListChecks}
          label="Work left"
          value={remaining !== null ? `${remaining}` : '—'}
          note={f ? `tickets · about ${f.weeklyMean.toFixed(1)} finished a week` : 'tickets left in this release'}
        />
        <Tile
          icon={DollarSign}
          label="Chance of going over budget"
          value={overBudget !== null ? formatPercent(overBudget) : '—'}
          valueClass={overBudget === null ? undefined : overBudget >= 0.25 ? 'text-amber-300' : 'text-emerald-300'}
          note={
            f?.budget
              ? `Budget ${formatMoney(f.budget, { compact: true })} · likely cost up to ${formatMoney(f.totalCostP85, { compact: true })}`
              : 'No budget set for this project'
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
          <h2 className="text-base font-semibold">{target ? `Chance of ${formatDay(target)}, check by check` : 'Odds, check by check'}</h2>
          {points.length < 2 ? (
            <p className="mt-3 text-sm text-neutral-400">The trend appears after the second check.</p>
          ) : (
            <ol className="mt-4 flex h-36 items-end gap-1.5" aria-label="Chance of the promised date at each check">
              {points.map((e) => {
                const p = e.payload.onTimeProbability as number
                return (
                  <li key={e.id} className="flex h-full max-w-12 flex-1 flex-col items-center justify-end gap-1" title={`${new Date(e.createdAt).toLocaleString()}: ${formatPercent(p)}`}>
                    <span className="text-[10px] tabular-nums text-neutral-400">{formatPercent(p)}</span>
                    <span className={cn('w-full rounded-t', BAND[classifyRiskBand(p) ?? 'unknown'].bar)} style={{ height: `${Math.max(4, p * 100)}%` }} />
                  </li>
                )
              })}
            </ol>
          )}
        </section>

        <section className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
          <h2 className="text-base font-semibold">Promises</h2>
          {commitment && commitment.payload.commitments.length > 0 ? (
            <ul className="mt-3 divide-y divide-white/10">
              {commitment.payload.commitments.slice(0, 5).map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate text-white">{c.title}</span>
                    <span className="text-xs text-neutral-400">To {c.committedTo} · {formatDay(c.committedDate)}</span>
                  </span>
                  <span className={cn('shrink-0 font-semibold tabular-nums', BAND[classifyRiskBand(c.onTimeProbability) ?? 'unknown'].text)}>
                    {formatPercent(c.onTimeProbability)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-neutral-400">
              {target ? `The release date, ${formatDay(target)}, is the only promise recorded.` : 'No promises recorded yet.'}
            </p>
          )}
          <Link
            href={networkHref}
            className="mt-4 inline-flex items-center gap-1 text-sm text-[#7ab8ff] hover:underline"
          >
            {pendingDecisions > 0
              ? `${pendingDecisions} plan${pendingDecisions === 1 ? '' : 's'} waiting for the project manager`
              : 'No plans waiting for a decision'}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </section>
      </div>
    </div>
  )
}
