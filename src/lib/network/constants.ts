export {
  formatDay,
  formatDayShift,
  formatMoney,
  formatPercent,
  daysBetween,
  INK,
  RISK_COLOR,
  RISK_LABEL,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'

/** On-time probability bands used by the Delivery agent to raise risks. */
export const RISK_BAND_SAFE = 0.85
export const RISK_BAND_WATCH = 0.7

/** Minimum probability drop (5 percentage points) that triggers RISK_RAISED even inside the same band. */
export const RISK_DROP_THRESHOLD = 0.05

/** Default idempotency / debounce window (10 minutes) when inputsHash has not changed. */
export const DEFAULT_DEBOUNCE_MS = 10 * 60 * 1000

/** Name of the PLANNED sprint used when deferring scope to a later phase. */
export const NEXT_RELEASE_SPRINT_NAME = 'Next release'

/** Over-budget probability threshold for Finance budget alerts. */
export const OVER_BUDGET_ALERT_THRESHOLD = 0.25

export type NetworkRiskBand = 'safe' | 'watch' | 'at_risk'

export function classifyRiskBand(onTimeProbability: number | null): NetworkRiskBand {
  if (onTimeProbability === null) return 'watch'
  if (onTimeProbability >= RISK_BAND_SAFE) return 'safe'
  if (onTimeProbability >= RISK_BAND_WATCH) return 'watch'
  return 'at_risk'
}

export function riskBandSeverity(band: NetworkRiskBand): number {
  if (band === 'safe') return 0
  if (band === 'watch') return 1
  return 2
}

/** Store probabilities consistently to 3 decimals (e.g. 0.684 -> 68%). */
export function roundProb(p: number): number {
  return Math.round(p * 1000) / 1000
}

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100
}
