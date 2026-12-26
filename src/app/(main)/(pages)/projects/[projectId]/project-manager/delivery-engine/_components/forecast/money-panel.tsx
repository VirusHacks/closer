'use client'

import Link from 'next/link'
import type { ForecastDTO } from '@/lib/forecast/service'
import { RiskTag } from './forecast-hero'
import { formatMoney, formatPercent, INK } from './format'

/** Horizontal bullet: spent so far, projected range to finish, budget marker. */
function BudgetBullet({ money }: { money: ForecastDTO['money'] }) {
  const max = Math.max(money.budget ?? 0, money.totalCost.p95, 1) * 1.08
  const x = (v: number) => `${(Math.min(v, max) / max) * 100}%`
  const spent = money.costToDate
  return (
    <div className="space-y-2">
      <div className="relative h-7 w-full rounded-md bg-muted" role="img" aria-label="Spent so far, projected total cost range, and budget">
        <div
          className="absolute inset-y-0 left-0 rounded-l-md"
          style={{ width: x(spent), background: INK.series }}
          title={`Spent so far: ${formatMoney(spent)}`}
        />
        <div
          className="absolute inset-y-1.5 rounded-sm"
          style={{
            left: x(money.totalCost.p50),
            width: `calc(${x(money.totalCost.p85)} - ${x(money.totalCost.p50)})`,
            minWidth: 3,
            background: INK.seriesSoft,
            outline: `1.5px solid ${INK.series}`,
          }}
          title={`Likely total ${formatMoney(money.totalCost.p50)} to ${formatMoney(money.totalCost.p85)}`}
        />
        {money.budget != null && (
          <div
            className="absolute -inset-y-1.5 w-0.5"
            style={{ left: x(money.budget), background: INK.primary }}
            title={`Budget: ${formatMoney(money.budget)}`}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: INK.series }} /> Spent so far {formatMoney(spent)}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: INK.seriesSoft, outline: `1.5px solid ${INK.series}` }} />
          Likely total {formatMoney(money.totalCost.p50)}–{formatMoney(money.totalCost.p85)}
        </span>
        {money.budget != null && (
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-0.5" style={{ background: INK.primary }} /> Budget {formatMoney(money.budget)}
          </span>
        )}
      </div>
    </div>
  )
}

export function MoneyPanel({ forecast, projectId, onEditContract }: { forecast: ForecastDTO; projectId: string; onEditContract: () => void }) {
  const money = forecast.money
  const noRates = forecast.sources.weeklyTeamCost === 'none'

  return (
    <section className="rounded-xl border border-border bg-card p-6" aria-labelledby="money-heading">
      <h3 id="money-heading" className="text-lg font-semibold">
        What it will cost
      </h3>

      {noRates ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Add hourly rates for the team in{' '}
          <Link href={`/projects/${projectId}/project-manager/resource-planning`} className="text-foreground underline underline-offset-4">
            Resource planning
          </Link>{' '}
          to see cost, budget risk and margin next to every date.
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-muted-foreground">Likely total cost</div>
              <div className="text-2xl font-semibold tabular-nums">{formatMoney(money.totalCost.p50)}</div>
              <div className="text-sm text-muted-foreground">85% sure it stays under {formatMoney(money.totalCost.p85)}</div>
            </div>
            {money.overBudgetProbability != null ? (
              <div>
                <div className="text-sm text-muted-foreground">Chance of going over budget</div>
                <div className="text-2xl font-semibold tabular-nums">{formatPercent(money.overBudgetProbability)}</div>
                <RiskTag probability={1 - money.overBudgetProbability} />
              </div>
            ) : (
              <div>
                <div className="text-sm text-muted-foreground">Team cost per week</div>
                <div className="text-2xl font-semibold tabular-nums">{formatMoney(money.weeklyRunRate)}</div>
                <button type="button" onClick={onEditContract} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
                  Set a budget to see overrun risk
                </button>
              </div>
            )}
          </div>

          <BudgetBullet money={money} />

          {money.margin ? (
            <div className="grid grid-cols-2 gap-4 border-t border-border pt-4">
              <div>
                <div className="text-sm text-muted-foreground">Margin if it lands on the likely date</div>
                <div className="text-xl font-semibold tabular-nums">
                  {formatMoney(money.margin.p50)} <span className="text-base font-normal text-muted-foreground">({formatPercent(money.margin.p50Percent)})</span>
                </div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Margin at the safe date</div>
                <div className="text-xl font-semibold tabular-nums">
                  {formatMoney(money.margin.p85)} <span className="text-base font-normal text-muted-foreground">({formatPercent(money.margin.p85Percent)})</span>
                </div>
              </div>
            </div>
          ) : (
            <p className="border-t border-border pt-4 text-sm text-muted-foreground">
              Fixed-price project?{' '}
              <button type="button" onClick={onEditContract} className="text-foreground underline underline-offset-4">
                Add the contract value
              </button>{' '}
              to see your margin.
            </p>
          )}

          <p className="text-xs text-muted-foreground">
            Spend so far is {forecast.sources.costToDate}.
          </p>
        </div>
      )}
    </section>
  )
}
