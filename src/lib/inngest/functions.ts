// ==========================================
// Inngest functions: background jobs for Closer
// ==========================================
// Jira stays in sync, and new requests are caught from Gmail, Slack and Jira.

import { inngest } from './client'
import { db } from '@/lib/db'
import { syncJiraConnection } from '@/lib/integrations/jira/sync'
import { catchRequests } from '@/lib/work/catch'

// ==========================================
// 1. Jira sync (scheduled + webhook-triggered)
// ==========================================
export const jiraSyncFanOut = inngest.createFunction(
  { id: 'jira-sync-fan-out', name: 'Jira: schedule syncs', retries: 1 },
  { cron: '*/15 * * * *' },
  async ({ step }) => {
    const ids = await step.run('list-live-connections', async () =>
      (await db.jiraConnection.findMany({ where: { mode: 'live' }, select: { id: true } })).map((c) => c.id),
    )
    if (ids.length === 0) return { status: 'no-connections' }
    await step.sendEvent(
      'sync-connections',
      ids.map((connectionId) => ({ name: 'jira/sync.requested' as const, data: { connectionId } })),
    )
    return { status: 'scheduled', count: ids.length }
  },
)

export const jiraSync = inngest.createFunction(
  {
    id: 'jira-sync',
    name: 'Jira: sync one connection',
    retries: 2,
    concurrency: { limit: 3 },
    // Collapse webhook bursts (bulk edits in Jira) into one sync.
    debounce: { key: 'event.data.connectionId', period: '30s' },
  },
  { event: 'jira/sync.requested' },
  async ({ event, step }) => {
    const { connectionId } = event.data as { connectionId: string }
    return step.run('sync', async () => {
      const stats = await syncJiraConnection(connectionId)
      return { created: stats.created, updated: stats.updated, changed: stats.changed }
    })
  },
)

// ==========================================
// 2. Request -> Done: periodic request catch
// ==========================================
export const workCatchFanOut = inngest.createFunction(
  { id: 'work-catch-fan-out', name: 'Work: schedule request catch per user', retries: 1 },
  { cron: '*/10 * * * *' },
  async ({ step }) => {
    const userIds = await step.run('list-connected-users', async () => {
      const [slackUsers, googleCreds, jiraAssignees, cursorUsers] = await Promise.all([
        db.slack.findMany({ select: { userId: true } }),
        db.user.findMany({
          where: { OR: [{ localGoogleId: { not: null } }, { LocalGoogleCredential: { isNot: null } }] },
          select: { clerkId: true },
        }),
        db.issue.findMany({
          where: {
            externalSource: 'jira',
            assigneeId: { not: null },
            isArchived: false,
            status: { not: 'DONE' },
          },
          select: { assigneeId: true },
        }),
        db.catchCursor.findMany({ select: { userId: true } }),
      ])

      const ids = new Set<string>()
      for (const s of slackUsers) ids.add(s.userId)
      for (const u of googleCreds) ids.add(u.clerkId)
      for (const i of jiraAssignees) {
        if (i.assigneeId) ids.add(i.assigneeId)
      }
      for (const c of cursorUsers) ids.add(c.userId)
      return Array.from(ids)
    })

    if (userIds.length === 0) return { status: 'no-connected-users' }

    await step.sendEvent(
      'trigger-work-catch',
      userIds.map((userId) => ({
        name: 'work/catch.requested' as const,
        data: { userId },
      })),
    )

    return { status: 'scheduled', count: userIds.length }
  },
)

export const workCatch = inngest.createFunction(
  {
    id: 'work-catch',
    name: 'Work: catch requests for one user',
    retries: 2,
    concurrency: { limit: 3 },
    debounce: { key: 'event.data.userId', period: '60s' },
  },
  { event: 'work/catch.requested' },
  async ({ event, step }) => {
    const { userId } = event.data as { userId: string }
    return step.run('catch-requests', () => catchRequests(userId))
  },
)

export const inngestFunctions = [workCatchFanOut, workCatch, jiraSyncFanOut, jiraSync]
