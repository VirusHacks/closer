'use client'

import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ForecastDTO } from '@/lib/forecast/service'
import { formatDay, INK } from './format'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

function mondayOf(d: Date): number {
  const day = d.getUTCDay() || 7
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (day - 1))
}

function PaceTooltip({ active, payload }: { active?: boolean; payload?: { payload: { week: number; done: number } }[] }) {
  if (!active || !payload?.length) return null
  const { week, done } = payload[0].payload
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm shadow-md">
      <div className="font-medium">Week of {formatDay(new Date(week))}</div>
      <div className="text-muted-foreground">
        {done} item{done === 1 ? '' : 's'} finished
      </div>
    </div>
  )
}

export function PaceChart({ forecast }: { forecast: ForecastDTO }) {
  const counts = forecast.history.weeklyThroughput
  const lastFullWeek = mondayOf(new Date(forecast.generatedAt)) - WEEK_MS
  const data = counts.map((done, i) => ({ week: lastFullWeek - (counts.length - 1 - i) * WEEK_MS, done }))
  const mean = forecast.history.meanPerWeek

  return (
    <section className="rounded-xl border border-border bg-card p-6" aria-labelledby="pace-heading">
      <h3 id="pace-heading" className="text-lg font-semibold">
        What the forecast is built on
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Items your team finished each week (average {mean.toFixed(1)}, dashed line). Every simulated future replays weeks like
        these, slow ones included.
      </p>
      <div className="mt-4">
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }} barCategoryGap={2}>
            <CartesianGrid stroke={INK.grid} vertical={false} />
            <XAxis
              dataKey="week"
              tickFormatter={(t: number) => formatDay(new Date(t))}
              stroke={INK.axis}
              tick={{ fill: INK.secondary, fontSize: 12 }}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis allowDecimals={false} stroke={INK.axis} tick={{ fill: INK.secondary, fontSize: 12 }} tickLine={false} axisLine={false} width={32} />
            <Tooltip content={<PaceTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <ReferenceLine
              y={mean}
              stroke={INK.secondary}
              strokeDasharray="4 4"
            />
            <Bar dataKey="done" fill={INK.series} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
