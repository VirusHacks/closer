import { classifyRiskBand, OVER_BUDGET_ALERT_THRESHOLD } from '@/lib/network/constants'
import type { Evidence } from '@/lib/evidence/types'
import { projectHrefs } from '@/lib/evidence/metrics'

export interface NotCheckedEntry {
  label: string
  reason: string
  fix?: { label: string; href: string }
}

export interface CheckedSummary {
  /** Only items actually checked and in the safe band (or under the budget threshold). */
  checkedSafe: string[]
  /** Items skipped because required inputs are missing. */
  notChecked: NotCheckedEntry[]
}

export interface CheckedSummaryInput {
  projectId: string
  targetChance: Evidence
  budgetOverChance: Evidence
  promises: Array<{ onTimeProbability: number }>
  hasForecast: boolean
  hasBudget: boolean
  hasHourlyRates: boolean
  hasTargetDate: boolean
}

/**
 * Builds the "Also checked" and "Not checked" lines under the attention list (section 5.4).
 * Never lists unknown items as checked, and never writes "Everything is fine".
 */
export function buildCheckedSummary(input: CheckedSummaryInput): CheckedSummary {
  const hrefs = projectHrefs(input.projectId)
  const checkedSafe: string[] = []
  const notChecked: NotCheckedEntry[] = []

  // Promised date
  if (input.targetChance.known && typeof input.targetChance.value === 'number') {
    if (classifyRiskBand(input.targetChance.value) === 'safe') {
      checkedSafe.push('promised date')
    }
  } else if (!input.hasTargetDate) {
    notChecked.push({
      label: 'promised date',
      reason: 'no promised date is set',
      fix: { label: 'Add a date', href: hrefs.settings },
    })
  } else if (!input.hasForecast) {
    notChecked.push({
      label: 'promised date',
      reason: 'not enough finished work history yet',
    })
  }

  // Budget
  if (input.budgetOverChance.known && typeof input.budgetOverChance.value === 'number') {
    if (input.budgetOverChance.value < OVER_BUDGET_ALERT_THRESHOLD) {
      checkedSafe.push('budget')
    }
  } else if (!input.hasBudget && !input.hasHourlyRates) {
    notChecked.push({
      label: 'budget',
      reason: 'no budget or hourly rates are set',
      fix: { label: 'Set budget', href: hrefs.budgetSettings },
    })
  } else if (!input.hasBudget) {
    notChecked.push({
      label: 'budget',
      reason: 'no budget is set',
      fix: { label: 'Set budget', href: hrefs.budgetSettings },
    })
  } else if (!input.hasHourlyRates) {
    notChecked.push({
      label: 'budget',
      reason: 'no hourly rates are set',
      fix: { label: 'Add hourly rates', href: hrefs.team },
    })
  }

  // Promises
  if (input.promises.length > 0 && input.hasForecast) {
    const allSafe = input.promises.every((p) => classifyRiskBand(p.onTimeProbability) === 'safe')
    if (allSafe) {
      checkedSafe.push(
        input.promises.length === 1 ? '1 promise' : `${input.promises.length} promises`,
      )
    }
  }

  return { checkedSafe, notChecked }
}
