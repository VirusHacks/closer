'use client'

import { useState, type FormEvent } from 'react'
import { ChevronDown, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { ForecastScope } from '@/lib/forecast/project-data'
import type { OptionDTO, OptionsComparisonDTO } from '@/lib/forecast/service'
import { tryCustomDeliveryOption } from '../../../_actions/delivery-engine-actions'
import { RiskTag } from './forecast-hero'
import { formatDay, formatDayShift, formatMoney, formatPercent, INK } from './format'

interface Scale {
  min: number
  max: number
  target: number | null
}

function buildScale(options: OptionDTO[], targetIso: string | null): Scale {
  const ts = options.flatMap((o) => [new Date(o.dates.p50).getTime(), new Date(o.dates.p85).getTime()])
  const target = targetIso ? new Date(targetIso).getTime() : null
  if (target) ts.push(target)
  const min = Math.min(...ts)
  const max = Math.max(...ts)
  const pad = Math.max((max - min) * 0.08, 3 * 24 * 3600 * 1000)
  return { min: min - pad, max: max + pad, target }
}

/** Likely (P50) to safe (P85) date range on the shared timeline. */
function RangeBar({ option, scale, muted }: { option: OptionDTO; scale: Scale; muted?: boolean }) {
  const pos = (t: number) => ((t - scale.min) / (scale.max - scale.min)) * 100
  const a = pos(new Date(option.dates.p50).getTime())
  const b = pos(new Date(option.dates.p85).getTime())
  const color = muted ? INK.secondary : INK.series
  return (
    <div
      className="relative h-8 w-full"
      role="img"
      aria-label={`Likely ${formatDay(option.dates.p50)}, safe ${formatDay(option.dates.p85)}`}
    >
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2" style={{ background: INK.grid }} />
      {scale.target != null && (
        <div className="absolute inset-y-0 w-px" style={{ left: `${pos(scale.target)}%`, borderLeft: `1.5px dashed ${INK.primary}` }} />
      )}
      <div
        className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full"
        style={{ left: `${a}%`, width: `${Math.max(b - a, 1.2)}%`, background: color, opacity: muted ? 0.6 : 1 }}
        title={`Likely ${formatDay(option.dates.p50)}, safe ${formatDay(option.dates.p85)}`}
      />
      <div
        className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
        style={{ left: `${b}%`, background: color, borderColor: 'hsl(var(--card))' }}
      />
    </div>
  )
}

function MoneyDelta({ option }: { option: OptionDTO }) {
  const v = option.vsBaseline
  if (!v) return <span className="text-muted-foreground">—</span>
  if (v.p85MarginDelta != null) {
    return <span className="tabular-nums">{formatMoney(v.p85MarginDelta, { signed: true, compact: true })} margin</span>
  }
  if (Math.abs(v.p85CostDelta) < 1) return <span className="text-muted-foreground">no cost change</span>
  return (
    <span className="tabular-nums">
      {v.p85CostDelta > 0 ? `saves ${formatMoney(v.p85CostDelta, { compact: true })}` : `costs ${formatMoney(-v.p85CostDelta, { compact: true })} more`}
    </span>
  )
}

function OptionRow({ option, scale, best, baseline }: { option: OptionDTO; scale: Scale; best?: boolean; baseline?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <li className="grid grid-cols-1 gap-3 py-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{option.name}</span>
          {best && <span className="rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold text-background">Recommended</span>}
        </div>
        <div className="text-sm text-muted-foreground">
          {baseline ? `Safe date ${formatDay(option.dates.p85, { year: true })}` : `Safe date ${formatDayShift(option.vsBaseline?.p85DaysLater ?? 0)}`}
        </div>
        {option.assumptions.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            aria-expanded={open}
          >
            Assumptions <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
        {open && (
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
            {option.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
      </div>
      <RangeBar option={option} scale={scale} muted={baseline} />
      <div className="text-sm">
        {option.onTimeProbability != null ? (
          <div>
            <div className="font-medium tabular-nums">{formatPercent(option.onTimeProbability)} on time</div>
            <RiskTag probability={option.onTimeProbability} />
          </div>
        ) : (
          <span className="text-muted-foreground">No promised date</span>
        )}
      </div>
      <div className="text-sm">{baseline ? <span className="text-muted-foreground">Current plan</span> : <MoneyDelta option={option} />}</div>
    </li>
  )
}

function NumberField({ id, label, value, onChange, suffix }: { id: string; label: string; value: string; onChange: (v: string) => void; suffix?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-sm font-normal text-muted-foreground">
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <Input id={id} inputMode="decimal" className="w-28" value={value} onChange={(e) => onChange(e.target.value)} />
        {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
      </div>
    </div>
  )
}

type CustomInputs = { cut: string; people: string; overtime: string; weeks: string; revenue: string; items: string }

type CompareFn = typeof tryCustomDeliveryOption

function CustomOption({
  projectId,
  scope,
  onResult,
  initialInputs,
  compare = tryCustomDeliveryOption,
}: {
  projectId: string
  scope: ForecastScope
  onResult: (o: OptionDTO | null) => void
  initialInputs?: Partial<CustomInputs>
  compare?: CompareFn
}) {
  const [f, setF] = useState<CustomInputs>({ cut: '', people: '', overtime: '', weeks: '3', revenue: '', items: '', ...initialInputs })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const num = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(/[^0-9.]/g, '')) || 0)

  const run = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await compare(projectId, scope, {
      cutItems: num(f.cut),
      addPeople: num(f.people),
      overtimeShare: num(f.overtime) / 100,
      overtimeWeeks: num(f.weeks),
      changeOrderRevenue: num(f.revenue),
      changeOrderItems: num(f.items),
    })
    setBusy(false)
    if (!res.success) {
      setError(res.error)
      onResult(null)
    } else onResult(res.comparison.options[0] ?? null)
  }

  return (
    <form onSubmit={run} className="rounded-lg border border-border p-4">
      <div className="font-medium">Try your own combination</div>
      <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        <NumberField id="opt-cut" label="Move items out" value={f.cut} onChange={(v) => setF({ ...f, cut: v })} suffix="items" />
        <NumberField id="opt-people" label="Add people" value={f.people} onChange={(v) => setF({ ...f, people: v })} />
        <NumberField id="opt-ot" label="Extra hours" value={f.overtime} onChange={(v) => setF({ ...f, overtime: v })} suffix="%" />
        <NumberField id="opt-weeks" label="For" value={f.weeks} onChange={(v) => setF({ ...f, weeks: v })} suffix="weeks" />
        <NumberField id="opt-rev" label="Change order ($)" value={f.revenue} onChange={(v) => setF({ ...f, revenue: v })} />
        <NumberField id="opt-items" label="Covering" value={f.items} onChange={(v) => setF({ ...f, items: v })} suffix="new items" />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Button type="submit" variant="secondary" disabled={busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Compare this option
        </Button>
        {error && <span className="text-sm text-muted-foreground">{error}</span>}
      </div>
    </form>
  )
}

export function OptionsPanel({
  comparison,
  targetDate,
  projectId,
  scope,
  initialCustom = null,
  initialCustomInputs,
  compare,
}: {
  comparison: OptionsComparisonDTO
  targetDate: string | null
  projectId: string
  scope: ForecastScope
  /** Pre-computed custom option (used to show a result without re-running it). */
  initialCustom?: OptionDTO | null
  initialCustomInputs?: Partial<CustomInputs>
  /** Override how a custom option is compared (defaults to the server action). */
  compare?: CompareFn
}) {
  const [custom, setCustom] = useState<OptionDTO | null>(initialCustom)
  const actions = comparison.options.filter((o) => !o.id.startsWith('risk-'))
  const risks = comparison.options.filter((o) => o.id.startsWith('risk-'))
  const shown = [comparison.baseline, ...actions, ...(custom ? [custom] : []), ...risks]
  const scale = buildScale(shown, targetDate)

  return (
    <section className="rounded-xl border border-border bg-card p-6" aria-labelledby="options-heading">
      <div className="flex flex-col gap-1">
        <h3 id="options-heading" className="text-lg font-semibold">
          What you can do about it
        </h3>
        <p className="text-sm text-muted-foreground">
          Each option is simulated with the same 10,000 futures, so the differences come from the change itself. Bars run from the
          likely date to the safe date{targetDate ? '; the dashed line is your promise' : ''}.
        </p>
      </div>

      <ul className="mt-2 divide-y divide-border">
        <OptionRow option={comparison.baseline} scale={scale} baseline />
        {actions.map((o) => (
          <OptionRow key={o.id} option={o} scale={scale} best={o.id === comparison.bestOptionId} />
        ))}
        {custom && <OptionRow option={{ ...custom, name: `Your option: ${custom.name}` }} scale={scale} />}
      </ul>

      {risks.length > 0 && (
        <div className="mt-4">
          <div className="text-sm font-medium">If something goes wrong</div>
          <ul className="divide-y divide-border">
            {risks.map((o) => (
              <OptionRow key={o.id} option={o} scale={scale} />
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6">
        <CustomOption projectId={projectId} scope={scope} onResult={setCustom} initialInputs={initialCustomInputs} compare={compare} />
      </div>
    </section>
  )
}
