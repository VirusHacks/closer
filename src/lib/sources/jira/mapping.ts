/**
 * Pure mapping from Jira's data model to Commando's.
 *
 * Jira workflows are customisable, so statuses are mapped through their
 * status category (new / indeterminate / done), which every Jira status has.
 * Review-like in-progress statuses become IN_REVIEW. Done statuses whose
 * resolution means "not delivered" (Won't Fix, Duplicate, ...) are archived
 * so they count neither as delivered work nor as work left.
 */

export type CommandoStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'
export type CommandoPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type CommandoIssueType = 'EPIC' | 'STORY' | 'TASK' | 'BUG' | 'SUBTASK'
export type StatusCategoryKey = 'new' | 'indeterminate' | 'done' | 'undefined'

const REVIEW_LIKE = /review|patch available|reviewable|ready to commit|testing|in tests|verify|qa\b|approval/i
const NOT_DELIVERED = /won'?t\s*(fix|do)|duplicate|invalid|not\s*a\s*(problem|bug)|cannot\s*reproduce|incomplete|abandoned|rejected|declined|obsolete|unresolved/i

export function mapStatus(categoryKey: string | undefined, statusName: string): CommandoStatus {
  if (categoryKey === 'done') return 'DONE'
  if (categoryKey === 'indeterminate') return REVIEW_LIKE.test(statusName) ? 'IN_REVIEW' : 'IN_PROGRESS'
  if (categoryKey === 'new') return 'TODO'
  // Unknown category: fall back to the name.
  if (/done|closed|resolved|fixed|complete|released/i.test(statusName)) return 'DONE'
  if (REVIEW_LIKE.test(statusName)) return 'IN_REVIEW'
  if (/progress|started|implement|doing/i.test(statusName)) return 'IN_PROGRESS'
  return 'TODO'
}

export function mapPriority(name: string | null | undefined): CommandoPriority {
  const n = (name ?? '').toLowerCase()
  if (/blocker|highest|urgent|p0/.test(n)) return 'CRITICAL'
  if (/critical|high|p1/.test(n)) return 'HIGH'
  if (/trivial|lowest|low|minor|p3|p4/.test(n)) return 'LOW'
  return 'MEDIUM' // Major, Medium, P2, unset
}

export function mapIssueType(name: string | null | undefined, isSubtask = false): CommandoIssueType {
  if (isSubtask) return 'SUBTASK'
  const n = (name ?? '').toLowerCase()
  if (n.includes('bug')) return 'BUG'
  if (n.includes('epic')) return 'EPIC'
  if (n.includes('story')) return 'STORY'
  if (n.includes('sub')) return 'SUBTASK'
  return 'TASK'
}

/** True when a done issue's resolution means the work was not delivered. */
export function isNotDelivered(resolutionName: string | null | undefined): boolean {
  if (!resolutionName) return false
  return NOT_DELIVERED.test(resolutionName)
}

export interface JiraChangelogHistory {
  created: string
  author?: { accountId?: string; name?: string; key?: string } | null
  items: Array<{ field: string; fieldtype?: string; from?: string | null; fromString?: string | null; to?: string | null; toString?: string | null }>
}

export interface StatusTransition {
  fromStatus: CommandoStatus | null
  toStatus: CommandoStatus
  /** Jira status names, kept for display and debugging. */
  fromName: string | null
  toName: string
  changedAt: Date
  actorExternalId: string | null
}

export type StatusCategoryLookup = (statusName: string, statusId?: string | null) => string | undefined

/**
 * Status transitions in time order, mapped to Commando statuses. Transitions
 * that do not change the Commando status (e.g. Open -> Reopened) are dropped.
 */
export function extractTransitions(
  histories: JiraChangelogHistory[],
  categoryOf: StatusCategoryLookup,
): StatusTransition[] {
  const sorted = [...histories].sort((a, b) => Date.parse(a.created) - Date.parse(b.created))
  const out: StatusTransition[] = []
  for (const h of sorted) {
    for (const item of h.items) {
      if (item.field !== 'status') continue
      const toName = item.toString ?? ''
      const fromName = item.fromString ?? null
      const toStatus = mapStatus(categoryOf(toName, item.to), toName)
      const fromStatus = fromName ? mapStatus(categoryOf(fromName, item.from), fromName) : null
      if (fromStatus === toStatus) continue
      out.push({
        fromStatus,
        toStatus,
        fromName,
        toName,
        changedAt: new Date(h.created),
        actorExternalId: h.author?.accountId ?? h.author?.key ?? h.author?.name ?? null,
      })
    }
  }
  return out
}

export interface IssueTimeline {
  createdAt: Date
  /** Status the issue was created in (before its first transition). */
  initialStatus: CommandoStatus
  transitions: StatusTransition[]
  /** Current status in Jira. */
  currentStatus: CommandoStatus
  /** Jira's resolution date, used when a done issue has no recorded transition into done. */
  resolvedAt: Date | null
}

/** Status at a point in time, or null if the issue did not exist yet. */
export function statusAt(t: IssueTimeline, at: Date): CommandoStatus | null {
  if (t.createdAt.getTime() > at.getTime()) return null
  let status = t.initialStatus
  for (const tr of t.transitions) {
    if (tr.changedAt.getTime() > at.getTime()) break
    status = tr.toStatus
  }
  // Issues created already done (common in imports) have no transition.
  if (t.transitions.length === 0 && t.currentStatus === 'DONE' && t.resolvedAt) {
    return t.resolvedAt.getTime() <= at.getTime() ? 'DONE' : t.initialStatus
  }
  return status
}

/** When the issue last became done at or before `at` (drives throughput), or null. */
export function completedAt(t: IssueTimeline, at: Date): Date | null {
  if (statusAt(t, at) !== 'DONE') return null
  let last: Date | null = null
  for (const tr of t.transitions) {
    if (tr.changedAt.getTime() > at.getTime()) break
    if (tr.toStatus === 'DONE') last = tr.changedAt
  }
  return last ?? t.resolvedAt ?? t.createdAt
}

/** First time work started (entered an active or done status) at or before `at`. */
export function startedAt(t: IssueTimeline, at: Date): Date | null {
  for (const tr of t.transitions) {
    if (tr.changedAt.getTime() > at.getTime()) break
    if (tr.toStatus !== 'TODO') return tr.changedAt
  }
  const done = completedAt(t, at)
  return done
}

/** The initial status: the first transition's "from", or the current status if it never moved. */
export function initialStatusOf(transitions: StatusTransition[], currentStatus: CommandoStatus): CommandoStatus {
  if (transitions.length === 0) return currentStatus === 'DONE' ? 'TODO' : currentStatus
  return transitions[0].fromStatus ?? 'TODO'
}
