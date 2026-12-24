import { describe, expect, it } from 'vitest'
import type { StoredNetworkEvent } from './events'
import { explainRecommendation, explanationFacts } from './explain'

const base = { projectId: 'p', chainId: 'c', causedById: null, audience: [], inputsHash: 'h', decisionId: null, actorId: null, createdAt: '2026-12-24T00:00:00Z', title: '' }
const option = (optionId: string, name: string, onTimeAfter: number, costDelta: number) => ({
  ...base, id: optionId, type: 'OPTION_PROPOSED', source: 'OPTIONS',
  payload: { optionId, name, summary: '', kind: 'REDUCE_SCOPE', recommended: false, isRiskCheck: false, onTimeBefore: 0.42, onTimeAfter, onTimeDelta: null, safeDateBefore: '2027-01-31T00:00:00Z', safeDateAfter: '2027-01-20T00:00:00Z', p85DaysDelta: -11, costDelta, marginDelta: null, totalCostP85: 1, overBudgetProbability: 0.1, parameters: {}, assumptions: [] },
})
const events = [
  { ...base, id: 'f', type: 'FORECAST_UPDATED', source: 'DELIVERY', payload: { targetDate: '2027-01-22T00:00:00Z', onTimeProbability: 0.42, p85Date: '2027-01-31T00:00:00Z' } },
  option('cut', 'Move 15 lowest-priority items to a later phase', 0.84, 18600),
  { ...option('safe', 'Move 18 lower-priority items (reaches 89%)', 0.89, 22800), type: 'COUNTER_PROPOSED' },
  { ...base, id: 'q', type: 'CRITIQUE_POSTED', source: 'QUALITY', payload: { role: 'QUALITY', objective: '', critiques: [
    { planId: 'cut', planName: '', round: 1, stance: 'object', score: -0.7, reason: 'Cuts 6 bugs.', veto: false },
    { planId: 'safe', planName: '', round: 2, stance: 'support', score: 0.5, reason: 'Only lower-priority, non-bug work moves.', veto: false } ] } },
  { ...base, id: 'm', type: 'CRITIQUE_POSTED', source: 'COMMITMENT', payload: { role: 'COMMITMENT', objective: '', critiques: [
    { planId: 'safe', planName: '', round: 2, stance: 'object', score: -0.1, reason: '18 of 57 planned tickets (32%) slip to the next release.', veto: false } ] } },
  { ...base, id: 'a', type: 'ARBITRATED', source: 'ARBITER', payload: { winnerPlanId: 'safe', winnerName: '', rationale: '', ranking: [
    { planId: 'safe', planName: '', utility: 0.75, supports: ['QUALITY'], objections: ['COMMITMENT'], vetoedBy: null, proposedBy: 'DELIVERY' },
    { planId: 'cut', planName: '', utility: 0.49, supports: [], objections: ['QUALITY'], vetoedBy: null, proposedBy: 'OPTIONS' } ], weights: [], decisionsLearnedFrom: 0, seed: 'h' } },
] as unknown as StoredNetworkEvent[]

describe('Why this plan? explainer', () => {
  it('builds facts from the agents, including the objection and why the alternative lost', () => {
    const f = explanationFacts(events)!
    expect(f.facts.join(' ')).toContain('Recommended plan: Move 18 lower-priority items. Chance for the promised date becomes 89%')
    expect(f.facts.join(' ')).toContain('Commitment objects to it')
    expect(f.facts.join(' ')).toContain('Alternative "Move 15 lowest-priority items": 84% chance, saves $18.6k; objections: Cuts 6 bugs')
    expect(f.fallback).toContain('Commitment still objects')
  })

  it('uses the AI text when every number checks out, tidying its formatting', async () => {
    const r = await explainRecommendation(events, 'p', {
      generate: async () => ({ text: 'Moving 18 tickets lifts Jan 22 to 89 % and saves $22.8 k, without cutting bugs. Commitment objects because 32% of the scope slips.', provider: 'groq', modelId: 'm' }),
    })
    expect(r).toMatchObject({ provider: 'groq', fallbackReason: null })
    expect(r!.text).toContain('89% and saves $22.8k')
  })

  it('falls back when the AI invents a number or claims certainty', async () => {
    const invented = await explainRecommendation(events, 'p', { generate: async () => ({ text: 'This gets you to 95%.', provider: 'groq', modelId: 'm' }) })
    expect(invented).toMatchObject({ provider: null, fallbackReason: 'invented numbers: 95%' })
    const certain = await explainRecommendation(events, 'p', { generate: async () => ({ text: 'This guarantees Jan 22.', provider: 'groq', modelId: 'm' }) })
    expect(certain!.provider).toBeNull()
    const down = await explainRecommendation(events, 'p', { generate: async () => { throw new Error('No AI provider configured') } })
    expect(down).toMatchObject({ provider: null, fallbackReason: 'No AI provider configured' })
  })
})
