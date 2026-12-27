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

/** A simulated chance. Never 0% or 100%: even when every simulated future agrees, that is not a certainty. */
export function formatPercent(p: number): string {
  if (p < 0.01) return '<1%'
  if (p > 0.99) return '>99%'
  return `${Math.round(p * 100)}%`
}

/** "8 days later", "3 days earlier", "same date". Input: signed days (positive = later). */
export function formatDayShift(days: number): string {
  const d = Math.round(days)
  if (d === 0) return 'same date'
  return d > 0 ? `${d} day${d === 1 ? '' : 's'} later` : `${-d} day${d === -1 ? '' : 's'} earlier`
}

export function daysBetween(a: string | Date, b: string | Date): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY_MS)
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
