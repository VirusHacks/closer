'use client'

import { Bar, BarChart, CartesianGrid, LabelList, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import evidence from '@/lib/forecast/calibration-evidence.json'
import { INK } from './format'

type Row = { level: string; target: number; tuned: number; steady: number }

const rows: Row[] = [
  { level: '50% dates', target: 50, tuned: evidence.selfCalibrated.p50 * 100, steady: evidence.steadyPace.p50 * 100 },
  { level: '85% dates', target: 85, tuned: evidence.selfCalibrated.p85 * 100, steady: evidence.steadyPace.p85 * 100 },
  { level: '95% dates', target: 95, tuned: evidence.selfCalibrated.p95 * 100, steady: evidence.steadyPace.p95 * 100 },
]

function AccuracyTooltip({ active, payload }: { active?: boolean; payload?: { payload: Row }[] }) {
  if (!active || !payload?.length) return null
  const r = payload[0].payload
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm shadow-md">
      <div className="font-medium">{r.level}: should be met {r.target}% of the time</div>
      <div className="text-muted-foreground">Tuned to each team: met {Math.round(r.tuned)}%</div>
      <div className="text-muted-foreground">Steady pace only: met {Math.round(r.steady)}%</div>
    </div>
  )
}

export function AccuracyCard() {
  return (
    <section className="rounded-xl border border-border bg-card p-6" aria-labelledby="accuracy-heading">
      <h3 id="accuracy-heading" className="text-lg font-semibold">
        How often these forecasts come true
      </h3>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">
        We replayed {evidence.checkpoints} moments from {evidence.milestones} finished milestones in {evidence.repositories} public
        open-source projects, forecasting with only what was known at the time. An honest 85% date should be met about 85% of the
        time.
      </p>
      <div className="mt-4">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={rows} margin={{ top: 20, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid stroke={INK.grid} vertical={false} />
            <XAxis dataKey="level" stroke={INK.axis} tick={{ fill: INK.secondary, fontSize: 12 }} tickLine={false} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 85, 100]} tickFormatter={(v: number) => `${v}%`} stroke={INK.axis} tick={{ fill: INK.secondary, fontSize: 12 }} tickLine={false} axisLine={false} width={44} />
            <Tooltip content={<AccuracyTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            <Legend
              verticalAlign="top"
              align="left"
              height={28}
              iconType="square"
              formatter={(value: string) => <span style={{ color: INK.secondary, fontSize: 12 }}>{value}</span>}
            />
            <ReferenceLine y={85} stroke={INK.secondary} strokeDasharray="4 4" />
            <Bar dataKey="steady" name="Steady pace only (most tools)" fill={INK.comparison} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey="steady" position="top" formatter={(v: number) => `${Math.round(v)}%`} fill={INK.secondary} fontSize={12} />
            </Bar>
            <Bar dataKey="tuned" name="Tuned to each team (Commando)" fill={INK.series} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              <LabelList dataKey="tuned" position="top" formatter={(v: number) => `${Math.round(v)}%`} fill={INK.primary} fontSize={12} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Odds are reliable; exact dates are not: the typical miss on the 50% date was{' '}
        {Math.round(evidence.medianP50Error.selfCalibrated * 100)}% of the remaining time on these bursty release cycles. Full report:
        docs/forecast-calibration.md.
      </p>
    </section>
  )
}
