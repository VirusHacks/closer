'use client'

import { AlertTriangle, CheckCircle2, CircleAlert, Info, XCircle } from 'lucide-react'
import type { ForecastDTO } from '@/lib/forecast/service'
import { ProbabilityCurve } from './probability-curve'
import { daysBetween, formatDay, formatPercent, RISK_COLOR, RISK_LABEL, riskFor, type Risk } from './format'

const RISK_ICON: Record<Risk, typeof CheckCircle2> = {
  good: CheckCircle2,
  warning: CircleAlert,
  serious: AlertTriangle,
  critical: XCircle,
}

export function RiskTag({ probability }: { probability: number }) {
  const risk = riskFor(probability)
  const Icon = RISK_ICON[risk]
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: RISK_COLOR[risk] }}>
      <Icon className="h-4 w-4" aria-hidden />
      {RISK_LABEL[risk]}
    </span>
  )
}

function Fact({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-base font-medium tabular-nums text-foreground" title={hint}>
        {value}
      </dd>
    </div>
  )
}

export function ForecastHero({ forecast }: { forecast: ForecastDTO }) {
  if (forecast.status === 'INSUFFICIENT_DATA') {
    return (
      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="text-2xl font-semibold">Not enough finished work to forecast yet</h2>
        <p className="mt-2 max-w-prose text-muted-foreground">
          Forecasts are built from how much your team actually finishes each week. Move tasks to Done as work completes;
          after a few weeks of history, dates and odds appear here.
        </p>
      </section>
    )
  }

  if (forecast.remainingItems === 0) {
    return (
      <section className="rounded-xl border border-border bg-card p-6">
        <h2 className="text-2xl font-semibold">Everything in {forecast.scope.label.toLowerCase()} is done</h2>
        <p className="mt-2 text-muted-foreground">There is no open work left to forecast.</p>
      </section>
    )
  }

  const target = forecast.target
  const promisedGap = target ? daysBetween(target.date, forecast.dates.p85) : 0
  const calibrated = forecast.calibration?.applied

  return (
    <section className="rounded-xl border border-border bg-card p-6" aria-labelledby="forecast-headline">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <h2 id="forecast-headline" className="text-4xl font-semibold tracking-tight tabular-nums md:text-5xl">
            85% likely by {formatDay(forecast.dates.p85)}
          </h2>
          <p className="mt-3 text-lg text-muted-foreground">
            Half of the simulated futures finish by {formatDay(forecast.dates.p50)}; almost all by{' '}
            {formatDay(forecast.dates.p95)}.
          </p>
        </div>

        {target && (
          <div className="shrink-0 rounded-lg border border-border px-5 py-4 lg:min-w-[260px]">
            <div className="text-sm text-muted-foreground">You promised {formatDay(target.date, { year: true })}</div>
            <div className="mt-1 text-3xl font-semibold tabular-nums">{formatPercent(target.onTimeProbability)} chance</div>
            <div className="mt-2">
              <RiskTag probability={target.onTimeProbability} />
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {promisedGap > 0
                ? `The safe date is ${promisedGap} ${promisedGap === 1 ? 'day' : 'days'} after the promise. About ${target.itemsLikelyDoneByTarget} of ${forecast.remainingItems} items will be done by then.`
                : 'The promise sits at or after the safe date.'}
            </p>
          </div>
        )}
      </div>

      <div className="mt-6">
        <ProbabilityCurve forecast={forecast} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4 md:grid-cols-4">
        <Fact label="Work left" value={`${forecast.remainingItems} items`} />
        <Fact
          label="Recent pace"
          value={`${forecast.history.meanPerWeek.toFixed(1)} items a week`}
          hint={`Last ${forecast.history.weeks} weeks: ${forecast.history.weeklyThroughput.join(', ')}`}
        />
        <Fact label="Date to promise" value={formatDay(forecast.recommendedCommitDate, { year: true })} />
        <Fact
          label="Tuned to this team"
          value={calibrated ? `Yes, ${forecast.calibration!.observations} past checkpoints` : 'Not yet'}
          hint={
            calibrated
              ? `This team typically takes ${forecast.calibration!.typicalStretch.toFixed(2)}x as long as its steady pace suggests.`
              : 'Calibration starts after two completed sprints.'
          }
        />
      </dl>

      {forecast.warnings.length > 0 && (
        <ul className="mt-4 space-y-1.5">
          {forecast.warnings.map((w) => (
            <li key={w} className="flex gap-2 text-sm text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
