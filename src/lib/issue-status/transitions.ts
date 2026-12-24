/**
 * Rules for the timestamps that drive forecasting.
 *
 * - startedAt: set the first time an issue enters active work. Never moved
 *   afterwards, so cycle time measures from when work really began.
 * - completedAt: set whenever an issue becomes DONE; cleared if it is
 *   reopened, so reopened work does not count as delivered throughput.
 */

import { AsyncLocalStorage } from 'node:async_hooks'

export type IssueStatusValue = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'
export type StatusChangeSourceValue = 'APP' | 'GITHUB' | 'MCP' | 'IMPORT' | 'BACKFILL' | 'JIRA'

const ACTIVE: ReadonlySet<IssueStatusValue> = new Set<IssueStatusValue>(['IN_PROGRESS', 'IN_REVIEW'])

export interface IssueTimestamps {
  status: IssueStatusValue
  startedAt: Date | null
  completedAt: Date | null
}

/** Fields to write alongside a status change (empty object when nothing changes). */
export function timestampsForTransition(
  previous: IssueTimestamps | null,
  next: IssueStatusValue,
  now: Date,
): { startedAt?: Date; completedAt?: Date | null } {
  const fields: { startedAt?: Date; completedAt?: Date | null } = {}
  if (previous && previous.status === next) return fields

  const startedAt = previous?.startedAt ?? null
  if (!startedAt && (ACTIVE.has(next) || next === 'DONE')) fields.startedAt = now

  if (next === 'DONE') fields.completedAt = now
  else if (previous?.status === 'DONE' || previous?.completedAt) fields.completedAt = null

  return fields
}

/** Read the target status from a Prisma `data` payload (`status: X` or `status: { set: X }`). */
export function statusFromUpdateData(data: unknown): IssueStatusValue | undefined {
  if (!data || typeof data !== 'object' || !('status' in data)) return undefined
  const value = (data as { status: unknown }).status
  if (typeof value === 'string') return value as IssueStatusValue
  if (value && typeof value === 'object' && 'set' in value) return (value as { set: IssueStatusValue }).set
  return undefined
}

// ---------------------------------------------------------------------------
// Attribution: who/what caused a change. Integrations wrap their writes in
// `withStatusChangeContext({ source: 'GITHUB' }, () => ...)`.
// ---------------------------------------------------------------------------

export interface StatusChangeContext {
  source: StatusChangeSourceValue
  actorId?: string | null
}

const contextStorage = new AsyncLocalStorage<StatusChangeContext>()

export function withStatusChangeContext<T>(context: StatusChangeContext, fn: () => PromiseLike<T>): Promise<T> {
  // Prisma queries are lazy: they only start when awaited. Awaiting inside
  // run() guarantees the query executes while this context is active.
  return contextStorage.run(context, async () => await fn())
}

export function currentStatusChangeContext(): StatusChangeContext {
  return contextStorage.getStore() ?? { source: 'APP', actorId: null }
}
