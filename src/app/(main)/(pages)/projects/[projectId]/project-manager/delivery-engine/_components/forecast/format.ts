/** Display helpers shared by the forecast screens. */

const DAY_MS = 24 * 60 * 60 * 1000

export function formatDay(iso: string | Date, opts: { year?: boolean } = {}): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(opts.year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  })
}

export function formatMoney(value: number, opts: { signed?: boolean; compact?: boolean } = {}): string {
  const abs = Math.abs(value)
  const body =
    opts.compact && abs >= 10000
      ? `$${(abs / 1000).toLocaleString('en-US', { maximumFractionDigits: abs >= 100000 ? 0 : 1 })}k`
      : `$${Math.round(abs).toLocaleString('en-US')}`
  if (value < 0) return `−${body}`
  return opts.signed && value > 0 ? `+${body}` : body
}

export function formatPercent(p: number): string {
  if (p > 0 && p < 0.01) return '<1%'
  if (p < 1 && p > 0.99) return '>99%'
  return `${Math.round(p * 100)}%`
}

/** "8 days later", "3 days earlier", "same day". Input: signed days (positive = later). */
export function formatDayShift(days: number): string {
  const d = Math.round(days)
  if (d === 0) return 'same date'
  return d > 0 ? `${d} day${d === 1 ? '' : 's'} later` : `${-d} day${d === -1 ? '' : 's'} earlier`
}

export function daysBetween(a: string | Date, b: string | Date): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY_MS)
}

/** Risk level for an on-time probability; always rendered with an icon and a word, never colour alone. */
export type Risk = 'good' | 'warning' | 'serious' | 'critical'
export function riskFor(probability: number): Risk {
  if (probability >= 0.8) return 'good'
  if (probability >= 0.6) return 'warning'
  if (probability >= 0.35) return 'serious'
  return 'critical'
}

export const RISK_LABEL: Record<Risk, string> = {
  good: 'On track',
  warning: 'Some risk',
  serious: 'At risk',
  critical: 'Unlikely',
}

/** Status colours (validated for the dark surface); see dataviz palette. */
export const RISK_COLOR: Record<Risk, string> = {
  good: '#0aac23',
  warning: '#fbb315',
  serious: '#f18a59',
  critical: '#dc3c3d',
}

/** Chart inks for the app's dark surface. */
export const INK = {
  series: '#338ced',
  seriesSoft: 'rgba(51, 140, 237, 0.16)',
  comparison: '#e76624',
  primary: '#efefef',
  secondary: '#9c9c9c',
  grid: '#303030',
  axis: '#474747',
} as const
