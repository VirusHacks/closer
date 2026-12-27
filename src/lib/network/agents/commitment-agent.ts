import {
  classifyRiskBand,
  formatDay,
  formatPercent,
  roundProb,
} from '../constants'
import { isForecastTuned, p85DateLabel } from '@/lib/evidence/tuning'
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

  const targetBand = classifyRiskBand(targetOnTimeProbability)
  const targetAtRisk = targetBand === 'at_risk'
  const targetOnTrack = targetBand === 'safe'
  const tuned = isForecastTuned(forecast.calibration?.applied)
  const dateHeading = p85DateLabel(tuned)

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
      atRisk: classifyRiskBand(prob) === 'at_risk',
    }
  })

  const atRiskCommitments = scoredCommitments.filter((c) => c.atRisk).length
  const atRiskCount = atRiskCommitments + (targetAtRisk && scoredCommitments.length === 0 ? 1 : 0)

  let title: string
  if (targetDate && targetOnTimeProbability !== null) {
    if (targetOnTrack) {
      title = `${dateHeading} ${formatDay(safeDate)}; the ${formatDay(targetDate)} promise is on track (${formatPercent(targetOnTimeProbability)})`
    } else if (targetAtRisk) {
      title = `${dateHeading} ${formatDay(safeDate)}; the ${formatDay(targetDate)} promise is at risk (${formatPercent(targetOnTimeProbability)})`
    } else {
      title = `${dateHeading} ${formatDay(safeDate)}; the ${formatDay(targetDate)} promise is on watch (${formatPercent(targetOnTimeProbability)})`
    }
  } else {
    title = `${dateHeading}: ${formatDay(safeDate)} (50/50 date ${formatDay(likelyDate)})`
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
