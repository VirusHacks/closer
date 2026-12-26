import { timingSafeEqual } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { inngest } from '@/lib/inngest/client'
import { syncJiraConnection } from '@/lib/integrations/jira/sync'
import { runChain } from '@/lib/network/runner'

/**
 * Jira webhook receiver. Register this URL (shown in the project's Jira settings) in
 * Jira > System > Webhooks for "issue created / updated / deleted" and "version" events.
 * The request body is not trusted: it only triggers a sync, which re-reads Jira itself.
 */
export async function POST(req: NextRequest) {
  const connectionId = req.nextUrl.searchParams.get('connection') ?? ''
  const secret = req.nextUrl.searchParams.get('secret') ?? ''
  if (!connectionId || !secret) return NextResponse.json({ error: 'Missing connection or secret' }, { status: 400 })

  const conn = await db.jiraConnection.findUnique({
    where: { id: connectionId },
    select: { id: true, webhookSecret: true, mode: true, lastSyncedAt: true, lastSyncStatus: true },
  })
  const expected = Buffer.from(conn?.webhookSecret ?? '')
  const given = Buffer.from(secret)
  if (!conn || expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return NextResponse.json({ error: 'Unknown connection' }, { status: 404 })
  }
  if (conn.mode !== 'live') return NextResponse.json({ status: 'ignored', reason: 'replay connections are read-only' })

  if (process.env.INNGEST_EVENT_KEY) {
    await inngest.send({ name: 'jira/sync.requested', data: { connectionId } })
    return NextResponse.json({ status: 'queued' }, { status: 202 })
  }

  // Without a queue, sync inline, at most every 20 seconds per connection.
  if (conn.lastSyncStatus === 'running' || (conn.lastSyncedAt && Date.now() - conn.lastSyncedAt.getTime() < 20_000)) {
    return NextResponse.json({ status: 'skipped', reason: 'synced moments ago' }, { status: 202 })
  }
  try {
    const stats = await syncJiraConnection(connectionId, {
      afterSync: async (projectId) => {
        await runChain(projectId, { trigger: 'source_sync', bypassDebounce: true })
      },
    })
    return NextResponse.json({ status: 'synced', created: stats.created, updated: stats.updated })
  } catch {
    return NextResponse.json({ status: 'error' }, { status: 502 })
  }
}
