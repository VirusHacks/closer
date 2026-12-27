import type { ForecastStaleness } from '@/lib/attention/staleness'

/**
 * One line under a role page's headline: how old the numbers are, and whether the project moved on since.
 * Home, Plan and Executive say this in ProjectHeadline.
 */
export function StaleNote({ staleness }: { staleness: ForecastStaleness }) {
  if (!staleness.exactTimeUtc) return null
  return (
    <p className="text-sm text-neutral-400">
      <span title={staleness.exactTimeUtc}>{staleness.ageLabel}.</span>
      {staleness.isStale && staleness.reason && <span className="text-amber-200"> {staleness.reason}</span>}
    </p>
  )
}
