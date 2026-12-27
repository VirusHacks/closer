import { generateTextSafe, hasConfiguredLLM } from '@/lib/llm'
import {
  classifyRiskBand,
  formatDay,
  formatMoney,
  formatPercent,
  roundProb,
} from '../constants'
import { isForecastTuned, p85DateLabel } from '@/lib/evidence/tuning'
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
  const tuned = isForecastTuned(forecast.calibration?.applied)
  const p85Label = p85DateLabel(tuned).toLowerCase()
  const overBudgetProbability =
    forecast.money.overBudgetProbability !== null
      ? roundProb(forecast.money.overBudgetProbability)
      : null

  const actionableOptions = optionDrafts.filter((o) => !o.payload.isRiskCheck)
  const pendingDecisionsCount =
    actionableOptions.length > 0 ? actionableOptions.length : ctx.pendingDecisionsCount
  const recommendedOption =
    actionableOptions.find((o) => o.payload.recommended) ?? actionableOptions[0] ?? null

  // Headline (deterministic, tuned/untuned phrasing — never claims certainty)
  let headline: string
  if (targetDate && onTimeProbability !== null) {
    const statusTail =
      actionableOptions.length > 0
        ? `${actionableOptions.length} option${actionableOptions.length === 1 ? '' : 's'} ready for PM review`
        : riskBand === 'safe'
          ? `on track with ${forecast.remainingItems} tickets left`
          : `${forecast.remainingItems} tickets remaining`
    const chancePhrase = tuned
      ? `${formatDay(targetDate)} is ${formatPercent(onTimeProbability)} likely`
      : `${formatDay(targetDate)} has a ${formatPercent(onTimeProbability)} chance`
    headline = `${ctx.projectName}: ${chancePhrase} (${p85Label} ${formatDay(safeDate)}) — ${statusTail}.`
  } else {
    headline = `${ctx.projectName}: ${p85Label} ${formatDay(safeDate)} with ${forecast.remainingItems} tickets left at ${forecast.history.meanPerWeek.toFixed(1)}/wk.`
  }

  // Fact 1: Schedule & pace
  const fact1 = `${forecast.remainingItems} open tickets at ${forecast.history.meanPerWeek.toFixed(1)}/wk — 50/50 date ${formatDay(forecast.dates.p50)}, ${p85Label} ${formatDay(safeDate)}.`

  // Fact 2: Cost / budget / margin
  let fact2: string
  const hasRates = forecast.sources.weeklyTeamCost !== 'none' && forecast.money.weeklyRunRate > 0
  if (hasRates && costDraft && costDraft.payload.budget !== null && costDraft.payload.overBudgetProbability !== null) {
    fact2 = `Budget ${formatMoney(costDraft.payload.budget)}: ${formatPercent(costDraft.payload.overBudgetProbability)} chance of going over (cost we\u2019d plan for ${formatMoney(costDraft.payload.totalCostP85, { compact: true })}).`
  } else if (hasRates && costDraft && costDraft.payload.marginP85 !== null) {
    fact2 = `Projected margin ${formatMoney(costDraft.payload.marginP85, { compact: true })} on cost we\u2019d plan for ${formatMoney(costDraft.payload.totalCostP85, { compact: true })}.`
  } else if (hasRates) {
    fact2 = `Cost we\u2019d plan for ${formatMoney(forecast.money.totalCost.p85, { compact: true })} at ${formatMoney(forecast.money.weeklyRunRate)}/wk.`
  } else {
    fact2 = 'Cost not known: no hourly rates are set.'
  }

  // Fact 3: Recommended option or commitment posture
  let fact3: string
  if (recommendedOption) {
    const opt = recommendedOption.payload
    const odds = opt.onTimeAfter !== null ? `${formatPercent(opt.onTimeAfter)} on time` : formatDay(opt.safeDateAfter)
    const money = !hasRates
      ? 'cost not known'
      : opt.marginDelta !== null
        ? `${opt.marginDelta >= 0 ? '+' : ''}${formatMoney(opt.marginDelta, { compact: true })} margin`
        : opt.costDelta > 0
          ? `saves ${formatMoney(opt.costDelta, { compact: true })}`
          : opt.costDelta < 0
            ? `costs ${formatMoney(-opt.costDelta, { compact: true })} more`
            : 'no cost change'
    fact3 = `Recommended: ${opt.name} (${odds}, ${money}).`
  } else if (commitmentDraft) {
    fact3 = commitmentDraft.title + '.'
  } else {
    fact3 = `${p85DateLabel(tuned)} is ${formatDay(safeDate)}.`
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
      maxTokens: 1000,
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
