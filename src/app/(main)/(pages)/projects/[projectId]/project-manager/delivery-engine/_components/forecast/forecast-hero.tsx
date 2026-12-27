'use client'

import { Info } from 'lucide-react'
import type { ForecastDTO } from '@/lib/forecast/service'
import { classifyRiskBand } from '@/lib/network/constants'
import { isForecastTuned, p85DateLabel, p85DateWording, tuningChipLabel } from '@/lib/evidence/tuning'
import { StatusChip } from '@/components/project/StatusChip'
import { ProbabilityCurve } from './probability-curve'
import { daysBetween, formatDay, formatPercent } from './format'

export function RiskTag({ probability }: { probability: number | null }) {
  return <StatusChip band={classifyRiskBand(probability)} />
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
  const tuned = isForecastTuned(forecast.calibration?.applied)

  return (
    <section className="rounded-xl border border-border bg-card p-6" aria-labelledby="forecast-headline">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl">
          <div className="mb-2 inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs text-neutral-300">
            {tuningChipLabel(tuned)}
          </div>
          <h2 id="forecast-headline" className="text-3xl font-semibold tracking-tight tabular-nums md:text-4xl">
            {p85DateWording(forecast.dates.p85, tuned)}
          </h2>
          <p className="mt-3 text-base text-muted-foreground">
            Half of the simulated futures finish by {formatDay(forecast.dates.p50)}; 95% by{' '}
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
                ? `The ${p85DateLabel(tuned).toLowerCase()} is ${promisedGap} ${promisedGap === 1 ? 'day' : 'days'} after the promise. About ${target.itemsLikelyDoneByTarget} of ${forecast.remainingItems} tickets are projected done by then.`
                : `The promise sits at or after the ${p85DateLabel(tuned).toLowerCase()}.`}
            </p>
          </div>
        )}
      </div>

      <div className="mt-6">
        <ProbabilityCurve forecast={forecast} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4 md:grid-cols-4">
        <Fact label="Tickets left" value={`${forecast.remainingItems}`} />
        <Fact
          label="Finished per week"
          value={`${forecast.history.meanPerWeek.toFixed(1)}/wk`}
          hint={`Last ${forecast.history.weeks} weeks: ${forecast.history.weeklyThroughput.join(', ')}`}
        />
        <Fact label={p85DateLabel(tuned)} value={formatDay(forecast.recommendedCommitDate, { year: true })} />
        <Fact
          label="Tuned to this team"
          value={tuned ? `Yes, ${forecast.calibration!.observations} past checkpoints` : 'Not yet'}
          hint={
            tuned
              ? `This team typically takes ${forecast.calibration!.typicalStretch.toFixed(2)}x as long as its steady pace suggests.`
              : 'Finish 2 or more sprints and forecasts start tuning themselves.'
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
