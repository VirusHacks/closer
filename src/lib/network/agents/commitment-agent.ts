import {
  COMMITMENT_ON_TRACK_THRESHOLD,
  formatDay,
  formatPercent,
  RISK_BAND_WATCH,
  roundProb,
} from '../constants'
import type { NetworkEventDraft } from '../events'
import type { AgentRunContext } from './types'

export function runCommitmentAgent(
  ctx: AgentRunContext,
  causedByKey: string
): NetworkEventDraft<'COMMITMENT_ASSESSED'>[] {
  const { forecast, commitments } = ctx
  const safeDate = forecast.recommendedCommitDate
  const likelyDate = forecast.dates.p50
  const targetDate = forecast.target?.date ?? null
  const targetOnTimeProbability = forecast.target
    ? roundProb(forecast.target.onTimeProbability)
    : null

  // Match Delivery's at-risk threshold (<70%) and Delivery forecast's "On track" (>=80%).
  const targetAtRisk =
    targetOnTimeProbability !== null && targetOnTimeProbability < RISK_BAND_WATCH
  const targetOnTrack =
    targetOnTimeProbability !== null &&
    targetOnTimeProbability >= COMMITMENT_ON_TRACK_THRESHOLD

  const scoredCommitments = commitments.map((c) => {
    const prob = roundProb(c.onTimeProbability)
    return {
      id: c.id,
      title: c.targetTitle,
      committedTo: c.committedTo,
      committedDate: c.committedDate,
      onTimeProbability: prob,
      riskLevel: c.riskLevel,
      status: c.status,
      atRisk: prob < RISK_BAND_WATCH,
    }
  })

  const atRiskCommitments = scoredCommitments.filter((c) => c.atRisk).length
  const atRiskCount = atRiskCommitments + (targetAtRisk && scoredCommitments.length === 0 ? 1 : 0)

  let title: string
  if (targetDate && targetOnTimeProbability !== null) {
    if (targetOnTrack) {
      title = `Safe to promise ${formatDay(safeDate)}; the ${formatDay(targetDate)} promise is on track (${formatPercent(targetOnTimeProbability)})`
    } else if (targetAtRisk) {
      title = `Safe to promise ${formatDay(safeDate)}; the ${formatDay(targetDate)} promise is at risk (${formatPercent(targetOnTimeProbability)})`
    } else {
      title = `Safe to promise ${formatDay(safeDate)}; the ${formatDay(targetDate)} promise is tight (${formatPercent(targetOnTimeProbability)})`
    }
  } else {
    title = `Safe date to promise: ${formatDay(safeDate)} (likely ${formatDay(likelyDate)})`
  }

  return [
    {
      key: 'commitment:assessed',
      causedByKey,
      type: 'COMMITMENT_ASSESSED',
      source: 'COMMITMENT',
      audience: ['SALES', 'PROJECT_MANAGER', 'EXECUTIVE'],
      title,
      payload: {
        safeDate,
        likelyDate,
        targetDate,
        targetOnTimeProbability,
        targetAtRisk,
        commitments: scoredCommitments,
        atRiskCount,
      },
    },
  ]
}
