import calibrationEvidence from '@/lib/forecast/calibration-evidence.json'
import { formatDay } from '@/lib/network/constants'

export const PUBLIC_BACKTEST = {
  generatedAt: calibrationEvidence.generatedAt,
  repositories: calibrationEvidence.repositories,
  milestones: calibrationEvidence.milestones,
  checkpoints: calibrationEvidence.checkpoints,
  untunedP85HitPct: Math.round(calibrationEvidence.steadyPace.p85 * 100),
  tunedP85HitPct: Math.round(calibrationEvidence.selfCalibrated.p85 * 100),
} as const

export function isForecastTuned(calibrationApplied?: boolean | null): boolean {
  return calibrationApplied === true
}

export function tuningChipLabel(tuned: boolean): string {
  return tuned ? 'Tuned to this team' : 'Not tuned to this team yet'
}

export function p85DateLabel(tuned: boolean): string {
  return tuned ? 'Safe date' : '85% date'
}

export function p85DateWording(p85DateIso: string, tuned: boolean, opts?: { year?: boolean }): string {
  const day = formatDay(p85DateIso, opts)
  return tuned ? `85% likely by ${day}` : `85% of simulations finish by ${day}`
}

export function tuningLimitNote(tuned: boolean, observations?: number | null): string {
  if (tuned) {
    return observations && observations > 0
      ? `Tuned to this team using ${observations} past sprint checkpoints.`
      : 'Tuned to this team using past finished sprints.'
  }
  return `In our public test, untuned 85% dates were met ${PUBLIC_BACKTEST.untunedP85HitPct}% of the time (${PUBLIC_BACKTEST.checkpoints} checkpoints across ${PUBLIC_BACKTEST.repositories} public repositories).`
}

export function tuningNextStep(tuned: boolean): string | null {
  return tuned ? null : 'Finish 2 or more sprints and forecasts start tuning themselves.'
}
