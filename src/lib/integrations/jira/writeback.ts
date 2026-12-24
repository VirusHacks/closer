import { db } from '@/lib/db'
import { clientForConnection } from './sync'

export interface WriteBackResult {
  attempted: number
  updated: number
  failed: Array<{ key: string; error: string }>
}

/**
 * Mirrors an approved scope change into Jira by moving each issue's fixVersion.
 * Only runs for live connections with write-back switched on and credentials stored.
 * Returns null when write-back does not apply. Never throws: the change in Commando
 * stands, and failures are reported so the PM can retry or fix them in Jira.
 *
 * `direction`:
 *   - 'defer'   current release -> the connection's deferral version (created if missing)
 *   - 'restore' deferral version -> the release each issue came from
 */
export async function writeBackScopeMove(
  projectId: string,
  moves: Array<{ issueId: string; previousSprintName: string | null }>,
  direction: 'defer' | 'restore',
): Promise<WriteBackResult | null> {
  const conn = await db.jiraConnection.findUnique({ where: { projectId } })
  if (!conn || !conn.writeBack || conn.mode !== 'live' || !conn.tokenCiphertext || moves.length === 0) return null

  const issues = await db.issue.findMany({
    where: { id: { in: moves.map((m) => m.issueId) }, externalSource: 'jira' },
    select: { id: true, externalKey: true },
  })
  const mirroredSprintNames = new Set(
    (await db.sprint.findMany({ where: { projectId, externalId: { not: null } }, select: { name: true } })).map((s) => s.name),
  )
  const result: WriteBackResult = { attempted: issues.length, updated: 0, failed: [] }
  if (issues.length === 0) return result

  try {
    const client = clientForConnection(conn)
    if (direction === 'defer') await client.ensureVersion(conn.jiraProjectKey, conn.deferVersionName)
    for (const issue of issues) {
      const prev = moves.find((m) => m.issueId === issue.id)?.previousSprintName ?? null
      // Only touch versions that really exist in Jira (sprints mirrored from fixVersions).
      const jiraPrev = prev && mirroredSprintNames.has(prev) && prev !== conn.deferVersionName ? prev : null
      try {
        if (direction === 'defer') await client.moveFixVersion(issue.externalKey!, jiraPrev, conn.deferVersionName)
        else await client.moveFixVersion(issue.externalKey!, conn.deferVersionName, jiraPrev)
        result.updated++
      } catch (error) {
        result.failed.push({ key: issue.externalKey!, error: error instanceof Error ? error.message : 'failed' })
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Jira unavailable'
    for (const issue of issues.slice(result.updated + result.failed.length)) {
      result.failed.push({ key: issue.externalKey!, error: message })
    }
  }
  return result
}

export function describeWriteBack(r: WriteBackResult | null): string {
  if (!r) return ''
  if (r.failed.length === 0) return ` · Jira updated (${r.updated})`
  return ` · Jira: ${r.updated} updated, ${r.failed.length} failed (${r.failed[0].error})`
}
