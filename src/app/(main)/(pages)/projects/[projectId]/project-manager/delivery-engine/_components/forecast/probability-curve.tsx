'use client'

import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ForecastDTO } from '@/lib/forecast/service'
import { formatDay, INK } from './format'

type Point = { t: number; p: number }

/** Weekly curve points plus the exact percentile dates, monotone, as chart data. */
export function curvePoints(forecast: Pick<ForecastDTO, 'curve' | 'dates' | 'target'>): Point[] {
  const pts: Point[] = [
    // The promised date as an exact point, so hovering the promise line reads its real odds.
    ...(forecast.target ? [{ t: new Date(forecast.target.date).getTime(), p: forecast.target.onTimeProbability * 100 }] : []),
    ...forecast.curve.map((c) => ({ t: new Date(c.date).getTime(), p: c.probabilityDone * 100 })),
    ...(['p10', 'p50', 'p70', 'p85', 'p90', 'p95'] as const).map((k) => ({
      t: new Date(forecast.dates[k]).getTime(),
      p: Number(k.slice(1)),
    })),
  ].sort((a, b) => a.t - b.t || a.p - b.p)
  const out: Point[] = []
  for (const pt of pts) {
    const prev = out[out.length - 1]
    const p = prev ? Math.max(prev.p, pt.p) : pt.p
    if (prev && prev.t === pt.t) prev.p = p
    else out.push({ t: pt.t, p })
  }
  return out
}

function CurveTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null
  const { t, p } = payload[0].payload
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm shadow-md">
      <div className="font-medium text-foreground">By {formatDay(new Date(t), { year: true })}</div>
      <div className="text-muted-foreground">{Math.round(p)}% chance of being done</div>
    </div>
  )
}

export function ProbabilityCurve({ forecast, height = 260 }: { forecast: ForecastDTO; height?: number }) {
  const data = curvePoints(forecast)
  if (data.length < 2) return null
  const target = forecast.target ? new Date(forecast.target.date).getTime() : null
  const p85 = new Date(forecast.dates.p85).getTime()
  const minT = data[0].t
  const maxT = Math.max(data[data.length - 1].t, target ?? 0)

  return (
    <figure aria-label={`Chance of finishing over time. 85% of simulations finish by ${formatDay(forecast.dates.p85, { year: true })}.`}>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={{ top: 28, right: 24, bottom: 4, left: 0 }}>
          <defs>
            <linearGradient id="forecast-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={INK.series} stopOpacity={0.28} />
              <stop offset="100%" stopColor={INK.series} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={INK.grid} strokeWidth={1} vertical={false} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={[minT, maxT]}
            tickFormatter={(t: number) => formatDay(new Date(t))}
            stroke={INK.axis}
            tick={{ fill: INK.secondary, fontSize: 12 }}
            tickLine={false}
            minTickGap={48}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 50, 85, 100]}
            tickFormatter={(v: number) => `${v}%`}
            stroke={INK.axis}
            tick={{ fill: INK.secondary, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={44}
          />
          <Tooltip content={<CurveTooltip />} cursor={{ stroke: INK.secondary, strokeWidth: 1 }} />
          {target != null && (
            <ReferenceLine
              x={target}
              stroke={INK.primary}
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{ value: `Promised ${formatDay(new Date(target))}`, position: 'top', fill: INK.primary, fontSize: 12 }}
            />
          )}
          <ReferenceLine
            x={p85}
            stroke={INK.series}
            strokeWidth={1.5}
            label={{
              value: `85% by ${formatDay(new Date(p85))}`,
              position: target != null && Math.abs(target - p85) < (maxT - minT) * 0.12 ? 'insideTopRight' : 'top',
              fill: INK.series,
              fontSize: 12,
            }}
          />
          <Area
            type="monotone"
            dataKey="p"
            stroke={INK.series}
            strokeWidth={2}
            fill="url(#forecast-fill)"
            isAnimationActive={false}
            activeDot={{ r: 5, stroke: 'hsl(var(--card))', strokeWidth: 2, fill: INK.series }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </figure>
  )
}
