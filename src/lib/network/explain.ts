/**
 * "Why this plan?" — a plain-language explanation of the arbiter's pick.
 *
 * The facts (numbers, dates, which agent said what) come only from the network's
 * events. A language model may phrase them for a busy reader; its answer is rejected
 * if it contains any number not in the facts or claims certainty, and a deterministic
 * explanation is used instead. The model never decides anything.
 */

import type { StoredNetworkEvent } from './events'
import { formatDay, formatMoney, formatPercent } from './constants'
import { verifyNoInventedNumbers, verifyNoOverclaiming } from './number-guard'
import type { Critique, ExpertRole } from './negotiation/schemas'

const ROLE: Record<ExpertRole, string> = {
  DELIVERY: 'Delivery',
  COST: 'Cost',
  CAPACITY: 'Capacity',
  QUALITY: 'Quality',
  COMMITMENT: 'Commitment',
}

export interface ExplanationFacts {
  facts: string[]
  fallback: string
  onTimeAfter: number | null
}

export interface Explanation {
  text: string
  /** Which AI wrote it, or null when the deterministic explanation was used. */
  provider: string | null
  model: string | null
  /** Why the AI's text was not used (no provider, failed check, error). */
  fallbackReason: string | null
}

type Plan = { optionId: string; name: string; onTimeAfter: number | null; costDelta: number; safeDateAfter: string }

const money = (delta: number) =>
  delta > 0 ? `saves ${formatMoney(delta, { compact: true })}` : delta < 0 ? `costs ${formatMoney(-delta, { compact: true })} more` : 'no change in cost'

const clean = (name: string) => name.replace(/ \(reaches \d+%\)$/, '').replace(/ to a later phase$/, '')

export function explanationFacts(events: StoredNetworkEvent[]): ExplanationFacts | null {
  const arb = events.find((e): e is StoredNetworkEvent<'ARBITRATED'> => e.type === 'ARBITRATED')
  if (!arb?.payload.winnerPlanId) return null
  const plans = new Map<string, Plan>()
  for (const e of events) {
    if (e.type === 'OPTION_PROPOSED' || e.type === 'COUNTER_PROPOSED') {
      const p = (e as StoredNetworkEvent<'OPTION_PROPOSED'>).payload
      if (!p.isRiskCheck) plans.set(p.optionId, { optionId: p.optionId, name: clean(p.name), onTimeAfter: p.onTimeAfter, costDelta: p.costDelta, safeDateAfter: p.safeDateAfter })
    }
  }
  const forecast = events.find((e): e is StoredNetworkEvent<'FORECAST_UPDATED'> => e.type === 'FORECAST_UPDATED')?.payload
  const critiques = new Map<ExpertRole, Critique[]>()
  for (const e of events) {
    if (e.type === 'CRITIQUE_POSTED') {
      const p = (e as StoredNetworkEvent<'CRITIQUE_POSTED'>).payload
      critiques.set(p.role, p.critiques)
    }
  }
  const winner = plans.get(arb.payload.winnerPlanId)
  if (!winner) return null
  const on = (role: ExpertRole, planId: string) => critiques.get(role)?.find((c) => c.planId === planId)

  const facts: string[] = []
  if (forecast?.targetDate && forecast.onTimeProbability !== null) {
    facts.push(`The promised date is ${formatDay(forecast.targetDate)}; today it has a ${formatPercent(forecast.onTimeProbability)} chance. The safe date is ${formatDay(forecast.p85Date)}.`)
  }
  facts.push(`Recommended plan: ${winner.name}. Chance for the promised date becomes ${winner.onTimeAfter !== null ? formatPercent(winner.onTimeAfter) : 'unknown'}; it ${money(winner.costDelta)}; safe date ${formatDay(winner.safeDateAfter)}.`)
  const supporters: string[] = []
  const objectors: string[] = []
  for (const role of Object.keys(ROLE) as ExpertRole[]) {
    const c = on(role, winner.optionId)
    if (!c) continue
    if (c.stance === 'support') supporters.push(ROLE[role])
    if (c.stance === 'object') {
      objectors.push(ROLE[role])
      facts.push(`${ROLE[role]} objects to it: ${c.reason}`)
    }
  }
  if (supporters.length) facts.push(`Supported by: ${supporters.join(', ')}.`)
  // Why the strongest alternatives lost.
  const ranking = arb.payload.ranking.filter((r) => r.planId !== winner.optionId).slice(0, 3)
  for (const r of ranking) {
    const p = plans.get(r.planId)
    if (!p) continue
    const reasons = r.objections
      .map((role) => on(role as ExpertRole, r.planId))
      .filter((c): c is Critique => Boolean(c))
      .map((c) => c.reason.replace(/\.$/, ''))
    facts.push(
      `Alternative "${p.name}": ${p.onTimeAfter !== null ? formatPercent(p.onTimeAfter) : 'unknown'} chance, ${money(p.costDelta)}${reasons.length ? `; objections: ${reasons.join('; ')}` : '; no objections, but a lower overall score'}.`,
    )
  }

  const objection = objectors.length ? ` ${objectors.join(' and ')} still ${objectors.length === 1 ? 'objects' : 'object'}, which is worth weighing.` : ''
  const fallback = `"${winner.name}" gives the promised date a ${winner.onTimeAfter !== null ? formatPercent(winner.onTimeAfter) : 'better'} chance and ${money(winner.costDelta)}. ${supporters.length ? `${supporters.join(', ')} back it.` : ''}${objection}`.replace(/\s+/g, ' ').trim()
  return { facts, fallback, onTimeAfter: winner.onTimeAfter }
}

export interface ExplainDeps {
  generate?: (args: { system: string; prompt: string; projectId?: string }) => Promise<{ text: string; provider: string; modelId: string }>
}

export async function explainRecommendation(events: StoredNetworkEvent[], projectId: string, deps: ExplainDeps = {}): Promise<Explanation | null> {
  const f = explanationFacts(events)
  if (!f) return null
  const generate =
    deps.generate ??
    (async (args) => {
      const { generateTextSafe, hasConfiguredLLM } = await import('@/lib/llm')
      if (!hasConfiguredLLM()) throw new Error('No AI provider configured')
      // Reasoning models spend tokens thinking before they answer; the prompt keeps the answer short.
      const res = await generateTextSafe({ ...args, temperature: 0.2, maxTokens: 1200 })
      return { text: res.text, provider: res.provider, modelId: res.modelId }
    })
  try {
    const res = await generate({
      projectId,
      system:
        'You explain a project decision to a busy manager. Write at most 3 short sentences (under 60 words) in plain, everyday words. ' +
        'Say why the recommended plan was chosen over the alternatives and name one honest trade-off. ' +
        'STRICT RULES: use only the facts given; never add, round or change any number or date; do not invent causes or effects that are not in the facts; ' +
        'never use certainty words such as "guarantees", "ensures", "certain" or "definitely"; no lists, no headings.',
      prompt: `Facts:\n- ${f.facts.join('\n- ')}\n\nExplanation:`,
    })
    const text = res.text
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/(\d)[\s\u00a0\u202f]+%/g, '$1%')
      .replace(/(\d)[\s\u00a0\u202f]+k\b/g, '$1k')
      .replace(/\u2011/g, '-')
    if (!text || text.length > 700) return { text: f.fallback, provider: null, model: null, fallbackReason: 'empty or too long' }
    const nums = verifyNoInventedNumbers(text, f.facts)
    if (!nums.ok) return { text: f.fallback, provider: null, model: null, fallbackReason: `invented numbers: ${nums.inventedTokens.join(', ')}` }
    const claim = verifyNoOverclaiming(text, f.onTimeAfter)
    if (!claim.ok) return { text: f.fallback, provider: null, model: null, fallbackReason: `overclaimed: ${claim.matched}` }
    return { text, provider: res.provider, model: res.modelId, fallbackReason: null }
  } catch (error) {
    return { text: f.fallback, provider: null, model: null, fallbackReason: error instanceof Error ? error.message : 'AI unavailable' }
  }
}
