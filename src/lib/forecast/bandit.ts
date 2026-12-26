/**
 * Thompson Sampling for recommendation ranking.
 *
 * Each recommendation type (reassign, defer, change order, ...) is an "arm".
 * We track how often managers accept it and, when measured, whether accepting
 * it actually helped. For ranking we draw a random plausible success rate from
 * each arm's Beta posterior and combine it with the recommendation's computed
 * impact. Arms with little evidence get explored; arms that keep being
 * rejected or that don't help fade out.
 */

import { createRng, sampleBeta, type Rng } from './random'

export interface ArmEvidence {
  /** Times the manager accepted this kind of recommendation. */
  accepted: number
  /** Times the manager rejected it. */
  rejected: number
  /** Of accepted ones that were measured afterwards: how many improved the forecast. */
  helped?: number
  /** Of accepted ones that were measured afterwards: how many did not. */
  didNotHelp?: number
}

export interface RankableRecommendation {
  id: string
  type: string
  /** Deterministic expected benefit from the forecast engine (e.g. dollars of margin protected, or days saved). */
  expectedImpact: number
}

export interface RankedRecommendation extends RankableRecommendation {
  sampledSuccessRate: number
  posteriorMean: number
  score: number
}

const PRIOR_ALPHA = 1
const PRIOR_BETA = 1

/**
 * Posterior over "this kind of recommendation is worth showing":
 * acceptance counts as weak evidence; measured outcomes count double,
 * because they show whether the advice actually worked.
 */
export function posterior(evidence: ArmEvidence | undefined): { alpha: number; beta: number } {
  const e = evidence ?? { accepted: 0, rejected: 0 }
  const helped = e.helped ?? 0
  const notHelped = e.didNotHelp ?? 0
  return {
    alpha: PRIOR_ALPHA + e.accepted + 2 * helped,
    beta: PRIOR_BETA + e.rejected + 2 * notHelped,
  }
}

export function rankWithThompsonSampling(
  recommendations: readonly RankableRecommendation[],
  evidenceByType: Record<string, ArmEvidence>,
  options: { rng?: Rng; seed?: number } = {},
): RankedRecommendation[] {
  const rng = options.rng ?? createRng(options.seed ?? Date.now())
  return recommendations
    .map((r) => {
      const { alpha, beta } = posterior(evidenceByType[r.type])
      const sampled = sampleBeta(alpha, beta, rng)
      return {
        ...r,
        sampledSuccessRate: sampled,
        posteriorMean: alpha / (alpha + beta),
        score: Math.max(0, r.expectedImpact) * sampled,
      }
    })
    .sort((a, b) => b.score - a.score)
}
