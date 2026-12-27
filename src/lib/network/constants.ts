export {
  formatDay,
  formatDayShift,
  formatMoney,
  formatPercent,
  daysBetween,
  INK,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'

/** On-time probability bands used across all pages and agents (whole-percent thresholds). */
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

export const RISK_BAND_LABEL: Record<NetworkRiskBand, string> = {
  safe: 'On track',
  watch: 'Watch',
  at_risk: 'At risk',
}

export const UNKNOWN_RISK_LABEL = 'Not enough data'

/**
 * Single status scale used across every page and agent.
 * Classifies the displayed whole percentage so "85%" never pairs with "Watch".
 * Unknown (`null`) returns `null` rather than guessing a band.
 */
export function classifyRiskBand(onTimeProbability: number | null): NetworkRiskBand | null {
  if (onTimeProbability === null || !Number.isFinite(onTimeProbability)) return null
  const displayedPct = Math.round(onTimeProbability * 100)
  if (displayedPct >= 85) return 'safe'
  if (displayedPct >= 70) return 'watch'
  return 'at_risk'
}

export function riskBandLabel(band: NetworkRiskBand | null): string {
  return band === null ? UNKNOWN_RISK_LABEL : RISK_BAND_LABEL[band]
}

export function riskBandSeverity(band: NetworkRiskBand | null): number {
  if (band === null) return -1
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
