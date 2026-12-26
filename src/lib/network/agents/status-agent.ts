import { generateTextSafe, hasConfiguredLLM } from '@/lib/llm'
import {
  classifyRiskBand,
  COMMITMENT_ON_TRACK_THRESHOLD,
  formatDay,
  formatMoney,
  formatPercent,
  roundProb,
} from '../constants'
import type { NetworkEventDraft } from '../events'
import { verifyNoInventedNumbers, verifyNoOverclaiming } from '../number-guard'
import type { AgentRunContext } from './types'

export function runStatusAgent(
  ctx: AgentRunContext,
  causedByKey: string,
  optionDrafts: NetworkEventDraft<'OPTION_PROPOSED'>[],
  costDraft: NetworkEventDraft<'COST_ASSESSED'> | null,
  commitmentDraft: NetworkEventDraft<'COMMITMENT_ASSESSED'> | null
): NetworkEventDraft<'STATUS_PUBLISHED'> {
  const { forecast } = ctx
  const targetDate = forecast.target?.date ?? null
  const onTimeProbability = forecast.target
    ? roundProb(forecast.target.onTimeProbability)
    : null
  const riskBand = classifyRiskBand(onTimeProbability)
  const safeDate = forecast.recommendedCommitDate
  const overBudgetProbability =
    forecast.money.overBudgetProbability !== null
      ? roundProb(forecast.money.overBudgetProbability)
      : null

  const actionableOptions = optionDrafts.filter((o) => !o.payload.isRiskCheck)
  const pendingDecisionsCount =
    actionableOptions.length > 0 ? actionableOptions.length : ctx.pendingDecisionsCount
  const recommendedOption =
    actionableOptions.find((o) => o.payload.recommended) ?? actionableOptions[0] ?? null

  // Headline (deterministic, calibrated phrasing — never claims certainty)
  let headline: string
  if (targetDate && onTimeProbability !== null) {
    const statusTail =
      actionableOptions.length > 0
        ? `${actionableOptions.length} option${actionableOptions.length === 1 ? '' : 's'} ready for PM review`
        : onTimeProbability >= COMMITMENT_ON_TRACK_THRESHOLD
          ? `on track with ${forecast.remainingItems} items left`
          : `${forecast.remainingItems} items remaining`
    headline = `${ctx.projectName}: ${formatDay(targetDate)} is ${formatPercent(onTimeProbability)} likely (safe date ${formatDay(safeDate)}) — ${statusTail}.`
  } else {
    headline = `${ctx.projectName}: safe date ${formatDay(safeDate)} with ${forecast.remainingItems} items left at ${forecast.history.meanPerWeek.toFixed(1)}/wk.`
  }

  // Fact 1: Schedule & pace
  const fact1 = `${forecast.remainingItems} open items at ${forecast.history.meanPerWeek.toFixed(1)}/wk — likely ${formatDay(forecast.dates.p50)}, safe ${formatDay(safeDate)}.`

  // Fact 2: Cost / budget / margin
  let fact2: string
  if (costDraft && costDraft.payload.budget !== null && costDraft.payload.overBudgetProbability !== null) {
    fact2 = `Budget ${formatMoney(costDraft.payload.budget)}: ${formatPercent(costDraft.payload.overBudgetProbability)} chance of going over (P85 cost ${formatMoney(costDraft.payload.totalCostP85, { compact: true })}).`
  } else if (costDraft && costDraft.payload.marginP85 !== null) {
    fact2 = `Projected P85 margin ${formatMoney(costDraft.payload.marginP85, { compact: true })} on P85 cost ${formatMoney(costDraft.payload.totalCostP85, { compact: true })}.`
  } else {
    fact2 = `Projected P85 cost ${formatMoney(forecast.money.totalCost.p85, { compact: true })} at ${formatMoney(forecast.money.weeklyRunRate)}/wk.`
  }

  // Fact 3: Recommended option or commitment posture
  let fact3: string
  if (recommendedOption) {
    const opt = recommendedOption.payload
    const odds = opt.onTimeAfter !== null ? `${formatPercent(opt.onTimeAfter)} on time` : formatDay(opt.safeDateAfter)
    const money =
      opt.marginDelta !== null
        ? `${opt.marginDelta >= 0 ? '+' : ''}${formatMoney(opt.marginDelta, { compact: true })} margin`
        : opt.costDelta > 0
          ? `saves ${formatMoney(opt.costDelta, { compact: true })}`
          : opt.costDelta < 0
            ? `costs ${formatMoney(-opt.costDelta, { compact: true })} more`
            : 'cost neutral'
    fact3 = `Recommended: ${opt.name} (${odds}, ${money}).`
  } else if (commitmentDraft) {
    fact3 = commitmentDraft.title + '.'
  } else {
    fact3 = `Safe promise date is ${formatDay(safeDate)}.`
  }

  return {
    key: 'status:published',
    causedByKey,
    type: 'STATUS_PUBLISHED',
    source: 'STATUS',
    audience: ['EXECUTIVE', 'PROJECT_MANAGER', 'FINANCE', 'SALES', 'DEVELOPER'],
    title: headline,
    payload: {
      headline,
      facts: [fact1, fact2, fact3],
      riskBand,
      phrasedByLlm: false,
      llmProvider: null,
      targetDate,
      onTimeProbability,
      safeDate,
      remainingItems: forecast.remainingItems,
      overBudgetProbability,
      pendingDecisionsCount,
    },
  }
}

/**
 * Optionally asks the configured LLM to phrase a crisp executive one-liner from
 * the deterministic facts, then strictly verifies that no new numbers were
 * introduced. Falls back to the deterministic template on any mismatch or when
 * no AI key is configured.
 */
export async function phraseStatusWithGuardrail(
  draft: NetworkEventDraft<'STATUS_PUBLISHED'>,
  options: { enableLlm?: boolean; projectId?: string } = {}
): Promise<NetworkEventDraft<'STATUS_PUBLISHED'>> {
  if (!options.enableLlm || !hasConfiguredLLM()) {
    return draft
  }

  try {
    const allowedSources = [draft.payload.headline, ...draft.payload.facts]
    const res = await generateTextSafe({
      task: 'fast',
      projectId: options.projectId,
      timeoutMs: 6000,
      temperature: 0.2,
      maxTokens: 1000, // reasoning models think before answering
      system:
        'Rewrite the provided software project status into one concise executive sentence (under 24 words). STRICT RULES: (1) Use ONLY the exact numbers, dates, dollar figures, and percentages present in the input. Never round, invent, or add any new number. (2) Never use certainty words like "ensures", "guarantees", "certain", or "definitely" for probabilistic odds.',
      prompt: `Template: ${draft.payload.headline}\nFacts:\n- ${draft.payload.facts.join('\n- ')}\n\nOne-line executive status:`,
    })

    const candidate = res.text.trim().replace(/^["']|["']$/g, '').split('\n')[0].trim()
    if (!candidate || candidate.length > 220) return draft

    const numCheck = verifyNoInventedNumbers(candidate, allowedSources)
    if (!numCheck.ok) {
      return draft
    }

    const wordingCheck = verifyNoOverclaiming(candidate, draft.payload.onTimeProbability)
    if (!wordingCheck.ok) {
      return draft
    }

    return {
      ...draft,
      title: candidate,
      payload: {
        ...draft.payload,
        headline: candidate,
        phrasedByLlm: true,
        llmProvider: res.provider,
      },
    }
  } catch {
    return draft
  }
}
