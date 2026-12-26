/**
 * What-if interventions expressed as transformations of the forecast inputs.
 *
 * An intervention never edits the result directly. It changes what the
 * simulation sees (remaining work, weekly capacity, cost, revenue) and the
 * whole Monte Carlo runs again with the same seed. Date and money effects
 * therefore stay consistent with each other and with the base forecast.
 *
 * Every default below is an assumption, surfaced to the user in
 * `assumptions`, and overridable per call. Tune them with your own history.
 */

import type { ThroughputMultiplier } from './simulate'

export type Intervention =
  | {
      type: 'ADD_PEOPLE'
      count: number
      /** $ per week per added person. */
      weeklyCostPerPerson: number
      /** Weeks until a new person reaches full productivity. Default 4. */
      rampUpWeeks?: number
      /** Productivity after ramp-up, relative to the current average person. Default 0.9. */
      productivityAfterRamp?: number
      /** Share of existing capacity lost to onboarding per new person, fading over ramp-up. Default 0.1. */
      onboardingDragPerPerson?: number
    }
  | { type: 'REMOVE_PEOPLE'; count: number }
  | { type: 'REDUCE_SCOPE'; items: number }
  | {
      type: 'OVERTIME'
      /** Extra hours as a share of normal hours, e.g. 0.2 = +20%. */
      extraCapacity: number
      weeks: number
      /** Share of overtime hours that turn into output. Default 0.6 (tired people are slower). */
      effectiveness?: number
      /** Cost of an overtime hour relative to a normal hour. Default 1. Use 0 for unpaid salaried overtime. */
      costMultiplier?: number
    }
  | {
      /** Client-approved extra scope that also brings extra revenue (fixed-price agencies). */
      type: 'CHANGE_ORDER'
      addedItems: number
      addedRevenue: number
    }
  | {
      /**
       * Capacity changes for a while: below 1 for risks (blocker, key person
       * out, client delay), above 1 for improvements (blockers removed, tooling).
       */
      type: 'CAPACITY_CHANGE'
      /** Multiplier on weekly output during the window, e.g. 0.75 or 1.1. */
      factor: number
      /** Length of the window in weeks; omit for the rest of the project. */
      weeks?: number
      startWeek?: number
    }

export interface TeamEconomics {
  /** People currently delivering the work. */
  teamSize: number
  /** Labour cost per week for the current team. */
  weeklyTeamCost: number
  /** Non-labour cost per week (tools, contractors, hosting). */
  weeklyOtherCost?: number
  /** Money already spent on this project. */
  costToDate: number
  /** Cost ceiling, if any. */
  budget?: number
  /** Revenue for the project (fixed-price contract value), if known. */
  contractValue?: number
}

export interface AppliedInterventions {
  remainingItems: number
  multiplier: ThroughputMultiplier
  /** Additional cost on top of the normal weekly run-rate for a run lasting `weeks`. */
  extraCost: (weeks: number) => number
  /** Change to the team's normal weekly cost (e.g. people removed). */
  weeklyCostDelta: number
  revenueDelta: number
  assumptions: string[]
}

export function applyInterventions(
  remainingItems: number,
  economics: TeamEconomics,
  interventions: readonly Intervention[],
): AppliedInterventions {
  const multipliers: ThroughputMultiplier[] = []
  const extraCosts: ((weeks: number) => number)[] = []
  const assumptions: string[] = []
  let remaining = remainingItems
  let revenueDelta = 0
  let weeklyCostDelta = 0
  const teamSize = Math.max(1, economics.teamSize)
  const costPerPerson = economics.weeklyTeamCost / teamSize

  for (const iv of interventions) {
    switch (iv.type) {
      case 'ADD_PEOPLE': {
        const ramp = Math.max(0, iv.rampUpWeeks ?? 4)
        const full = iv.productivityAfterRamp ?? 0.9
        const drag = iv.onboardingDragPerPerson ?? 0.1
        const n = iv.count
        multipliers.push((w) => {
          const progress = ramp === 0 ? 1 : Math.min(1, (w + 1) / (ramp + 1))
          const newcomerOutput = (n * full * progress) / teamSize
          const onboardingLoss = Math.min(0.5, n * drag * (1 - progress))
          return 1 + newcomerOutput - onboardingLoss
        })
        extraCosts.push((weeks) => n * iv.weeklyCostPerPerson * weeks)
        assumptions.push(
          `Adding ${n} person(s): reach ${Math.round(full * 100)}% of an average teammate's output after ${ramp} weeks; ` +
            `existing team loses up to ${Math.round(Math.min(0.5, n * drag) * 100)}% capacity to onboarding at first.`,
        )
        break
      }
      case 'REMOVE_PEOPLE': {
        const n = Math.min(iv.count, teamSize - 1)
        multipliers.push(() => (teamSize - n) / teamSize)
        weeklyCostDelta -= n * costPerPerson
        assumptions.push(`Removing ${n} person(s) reduces output and cost proportionally.`)
        break
      }
      case 'REDUCE_SCOPE': {
        const cut = Math.min(iv.items, remaining)
        remaining -= cut
        assumptions.push(`${cut} item(s) removed from scope.`)
        break
      }
      case 'OVERTIME': {
        const eff = iv.effectiveness ?? 0.6
        const costMult = iv.costMultiplier ?? 1
        multipliers.push((w) => (w < iv.weeks ? 1 + iv.extraCapacity * eff : 1))
        extraCosts.push((weeks) => economics.weeklyTeamCost * iv.extraCapacity * costMult * Math.min(weeks, iv.weeks))
        assumptions.push(
          `Overtime of +${Math.round(iv.extraCapacity * 100)}% for ${iv.weeks} week(s) converts to output at ${Math.round(eff * 100)}% efficiency.`,
        )
        break
      }
      case 'CHANGE_ORDER': {
        remaining += iv.addedItems
        revenueDelta += iv.addedRevenue
        assumptions.push(`Change order adds ${iv.addedItems} item(s) and ${iv.addedRevenue} in revenue.`)
        break
      }
      case 'CAPACITY_CHANGE': {
        const start = iv.startWeek ?? 0
        const end = iv.weeks == null ? Infinity : start + iv.weeks
        const factor = Math.max(0, iv.factor)
        multipliers.push((w) => (w >= start && w < end ? factor : 1))
        const span = iv.weeks == null ? 'for the rest of the project' : `for ${iv.weeks} week(s)`
        assumptions.push(`Capacity at ${Math.round(factor * 100)}% of normal ${span}, starting week ${start + 1}.`)
        break
      }
    }
  }

  return {
    remainingItems: Math.max(0, remaining),
    multiplier: (w) => multipliers.reduce((m, f) => m * f(w), 1),
    extraCost: (weeks) => extraCosts.reduce((s, f) => s + f(weeks), 0),
    weeklyCostDelta,
    revenueDelta,
    assumptions,
  }
}
