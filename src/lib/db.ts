import { PrismaClient } from '@prisma/client'
import {
  currentStatusChangeContext,
  statusFromUpdateData,
  timestampsForTransition,
  type IssueStatusValue,
} from '@/lib/issue-status/transitions'

/**
 * Shared Prisma client.
 *
 * It is extended so that EVERY change to an issue's status, from any screen,
 * server action, webhook or integration, is recorded in IssueStatusChange and
 * keeps Issue.startedAt / Issue.completedAt correct. The forecast engine reads
 * real delivery history from these, so it no longer depends on seeded data.
 */
function explicitDate(value: unknown): Date | undefined {
  if (value instanceof Date) return value
  if (typeof value === 'string' && !Number.isNaN(Date.parse(value))) return new Date(value)
  return undefined
}

function createClient() {
  const base = new PrismaClient()

  const logChanges = async (
    changes: { issueId: string; projectId: string; fromStatus: IssueStatusValue | null; toStatus: IssueStatusValue }[],
    changedAt: Date,
  ) => {
    if (changes.length === 0) return
    const ctx = currentStatusChangeContext()
    try {
      await base.issueStatusChange.createMany({
        data: changes.map((c) => ({
          ...c,
          changedAt,
          changedBy: ctx.actorId ?? null,
          source: ctx.source,
        })),
      })
    } catch (error) {
      // History logging must never break the user's action.
      console.error('[db] failed to record issue status change', error)
    }
  }

  return base.$extends({
    name: 'issue-status-history',
    query: {
      issue: {
        async create({ args, query }) {
          const now = new Date()
          const status = (statusFromUpdateData(args.data) ?? 'TODO') as IssueStatusValue
          // Explicit timestamps (imports, backfills) win over automatic ones.
          const data = args.data as Record<string, unknown>
          const changedAt =
            (status === 'DONE' ? explicitDate(data.completedAt) : undefined) ??
            (status === 'IN_PROGRESS' || status === 'IN_REVIEW' ? explicitDate(data.startedAt) : undefined) ??
            explicitDate(data.createdAt) ??
            now
          args.data = { ...timestampsForTransition(null, status, changedAt), ...args.data }
          // Make sure we get the id/projectId back even when the caller selects other fields.
          if (args.select) args.select = { ...args.select, id: true, projectId: true }
          const created = (await query(args)) as { id: string; projectId: string }
          await logChanges([{ issueId: created.id, projectId: created.projectId, fromStatus: null, toStatus: status }], changedAt)
          return created
        },

        async update({ args, query }) {
          const next = statusFromUpdateData(args.data)
          if (!next) return query(args)
          const before = await base.issue.findUnique({
            where: args.where,
            select: { id: true, projectId: true, status: true, startedAt: true, completedAt: true },
          })
          if (!before || before.status === next) return query(args)
          const data = args.data as Record<string, unknown>
          const now = (next === 'DONE' ? explicitDate(data.completedAt) : undefined) ?? new Date()
          args.data = { ...timestampsForTransition(before, next, now), ...args.data }
          const result = await query(args)
          await logChanges([{ issueId: before.id, projectId: before.projectId, fromStatus: before.status, toStatus: next }], now)
          return result
        },

        async updateMany({ args, query }) {
          const next = statusFromUpdateData(args.data)
          if (!next) return query(args)
          const affected = await base.issue.findMany({
            where: { AND: [args.where ?? {}, { status: { not: next } }] },
            select: { id: true, projectId: true, status: true, startedAt: true, completedAt: true },
          })
          if (affected.length === 0) return query(args)
          const now = new Date()
          // Timestamps differ per issue, so set them in bulk groups after the main update.
          const result = await query(args)
          const needsStart = affected.filter((i) => !i.startedAt && next !== 'TODO').map((i) => i.id)
          if (needsStart.length) await base.issue.updateMany({ where: { id: { in: needsStart } }, data: { startedAt: now } })
          if (next === 'DONE') {
            await base.issue.updateMany({ where: { id: { in: affected.map((i) => i.id) } }, data: { completedAt: now } })
          } else {
            const reopened = affected.filter((i) => i.status === 'DONE' || i.completedAt).map((i) => i.id)
            if (reopened.length) await base.issue.updateMany({ where: { id: { in: reopened } }, data: { completedAt: null } })
          }
          await logChanges(
            affected.map((i) => ({ issueId: i.id, projectId: i.projectId, fromStatus: i.status, toStatus: next })),
            now,
          )
          return result
        },
      },
    },
  })
}

export type Db = ReturnType<typeof createClient>

declare global {
  // eslint-disable-next-line no-var
  var prisma: Db | undefined
}

export const db: Db = globalThis.prisma || createClient()

if (process.env.NODE_ENV !== 'production') globalThis.prisma = db
