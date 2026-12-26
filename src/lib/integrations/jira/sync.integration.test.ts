/**
 * Jira sync on throwaway PGlite (scripts/test-db.sh). Uses fixture snapshots, never the network.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { toIssueSnapshot, type JiraProjectSnapshot } from '@/lib/sources/jira/snapshot'
import type { JiraIssue } from '@/lib/sources/jira/client'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

const categories = new Map([
  ['open', 'new'],
  ['in progress', 'indeterminate'],
  ['resolved', 'done'],
])

type Hist = Array<[string, string, string]> // [time, from, to]

function issue(key: string, opts: { status: string; fix: string; created: string; history?: Hist; resolution?: string; priority?: string; assignee?: string }): JiraIssue {
  const cat = categories.get(opts.status.toLowerCase())!
  const last = opts.history?.[opts.history.length - 1]
  return {
    id: key,
    key,
    fields: {
      summary: `Issue ${key}`,
      status: { name: opts.status, statusCategory: { key: cat } },
      priority: { name: opts.priority ?? 'Major' },
      issuetype: { name: 'Task' },
      created: opts.created,
      resolutiondate: cat === 'done' ? last?.[0] ?? null : null,
      resolution: cat === 'done' ? { name: opts.resolution ?? 'Fixed' } : null,
      assignee: opts.assignee ? { accountId: opts.assignee, displayName: `Person ${opts.assignee}` } : null,
      fixVersions: [{ id: opts.fix === '1.0' ? 'v10' : 'v11', name: opts.fix }],
      updated: last?.[0] ?? opts.created,
    },
    changelog: {
      total: opts.history?.length ?? 0,
      histories: (opts.history ?? []).map(([created, from, to]) => ({ created, items: [{ field: 'status', fromString: from, toString: to }] })),
    },
  }
}

function snapshot(issues: JiraIssue[]): JiraProjectSnapshot {
  return {
    baseUrl: 'https://jira.example.test',
    deployment: 'cloud',
    projectKey: 'ACME',
    jql: 'project = ACME',
    fetchedAt: new Date(),
    versions: [
      { id: 'v10', name: '1.0', released: true, releaseDate: '2026-10-01' },
      { id: 'v11', name: '1.1', released: false, releaseDate: '2027-02-15' },
    ],
    issues: issues.map((i) => toIssueSnapshot(i, categories, new Map(), (k) => `https://jira.example.test/browse/${k}`)),
  }
}

const baseIssues = (): JiraIssue[] => [
  issue('ACME-1', { status: 'Resolved', fix: '1.0', created: '2026-08-01T09:00:00Z', assignee: 'p1', history: [['2026-08-03T09:00:00Z', 'Open', 'In Progress'], ['2026-08-10T09:00:00Z', 'In Progress', 'Resolved']] }),
  issue('ACME-2', { status: 'In Progress', fix: '1.1', created: '2026-11-01T09:00:00Z', assignee: 'p1', history: [['2026-12-01T09:00:00Z', 'Open', 'In Progress']] }),
  issue('ACME-3', { status: 'Open', fix: '1.1', created: '2026-11-02T09:00:00Z', assignee: 'p2' }),
  issue('ACME-4', { status: 'Open', fix: '1.1', created: '2026-11-03T09:00:00Z', priority: 'Minor', assignee: 'p2' }),
  issue('ACME-5', { status: 'Resolved', fix: '1.1', created: '2026-11-04T09:00:00Z', resolution: "Won't Fix", history: [['2026-11-20T09:00:00Z', 'Open', 'Resolved']] }),
  issue('ACME-6', { status: 'Open', fix: '1.1', created: '2026-11-05T09:00:00Z' }),
]

suite('Jira sync (PGlite integration)', () => {
  let db: any
  let sync: typeof import('./sync')
  let projectId = ''
  let connectionId = ''

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    process.env.CONNECTION_ENCRYPTION_KEY = 'test-key-for-integration'
    ;({ db } = await import('@/lib/db'))
    sync = await import('./sync')
    await db.user.upsert({ where: { clerkId: 'jira-owner' }, update: {}, create: { clerkId: 'jira-owner', email: 'jira-owner@example.test', name: 'Owner' } })
  })

  it('creates a live project from Jira with real timestamps and history', async () => {
    const res = await sync.createProjectFromJira({
      ownerId: 'jira-owner',
      baseUrl: 'https://jira.example.test',
      jiraProjectKey: 'ACME',
      authType: 'basic',
      email: 'pm@example.test',
      token: 'super-secret-token',
      snapshot: snapshot(baseIssues()),
    })
    projectId = res.projectId
    connectionId = res.connectionId
    expect(res.stats.created).toBe(6)

    const conn = await db.jiraConnection.findUnique({ where: { id: connectionId } })
    expect(conn.tokenCiphertext).toBeTruthy()
    expect(conn.tokenCiphertext).not.toContain('super-secret-token')

    const sprints = await db.sprint.findMany({ where: { projectId }, orderBy: { name: 'asc' } })
    expect(sprints.map((s: any) => [s.name, s.status])).toEqual([['1.0', 'COMPLETED'], ['1.1', 'ACTIVE']])

    const one = await db.issue.findFirst({ where: { projectId, externalKey: 'ACME-1' }, include: { statusChanges: { orderBy: { changedAt: 'asc' } } } })
    expect(one.status).toBe('DONE')
    expect(one.completedAt.toISOString()).toBe('2026-08-10T09:00:00.000Z')
    expect(one.startedAt.toISOString()).toBe('2026-08-03T09:00:00.000Z')
    expect(one.externalUrl).toBe('https://jira.example.test/browse/ACME-1')
    expect(one.statusChanges.map((c: any) => [c.toStatus, c.source])).toEqual([['TODO', 'JIRA'], ['IN_PROGRESS', 'JIRA'], ['DONE', 'JIRA']])

    const wontFix = await db.issue.findFirst({ where: { projectId, externalKey: 'ACME-5' } })
    expect(wontFix.isArchived).toBe(true)

    const project = await db.project.findUnique({ where: { id: projectId } })
    expect(project.targetDate.toISOString().slice(0, 10)).toBe('2027-02-15')
    // Two active Jira people become project members with cost allocations.
    expect(await db.resourceAllocation.count({ where: { projectId } })).toBe(2)
  })

  it('re-syncing an unchanged Jira writes nothing', async () => {
    const stats = await sync.syncJiraConnection(connectionId, { fetchSnapshot: async () => snapshot(baseIssues()) })
    expect([stats.created, stats.updated, stats.unchanged, stats.changed]).toEqual([0, 0, 6, false])
  })

  it('picks up a status change made in Jira, at Jira’s time, and keeps a local deferral', async () => {
    // The PM deferred ACME-4 in Commando (Agent network approval).
    const next = await db.sprint.create({ data: { projectId, name: sync.DEFER_SPRINT_NAME, status: 'PLANNED' } })
    await db.issue.updateMany({ where: { projectId, externalKey: 'ACME-4' }, data: { sprintId: next.id } })

    const issues = baseIssues()
    issues[2] = issue('ACME-3', { status: 'In Progress', fix: '1.1', created: '2026-11-02T09:00:00Z', assignee: 'p2', history: [['2026-12-20T15:00:00Z', 'Open', 'In Progress']] })
    let afterSyncCalled = false
    const stats = await sync.syncJiraConnection(connectionId, {
      fetchSnapshot: async () => snapshot(issues),
      afterSync: async () => {
        afterSyncCalled = true
      },
    })
    expect(stats.updated).toBe(1)
    expect(stats.changed).toBe(true)
    expect(afterSyncCalled).toBe(true)

    const three = await db.issue.findFirst({ where: { projectId, externalKey: 'ACME-3' }, include: { statusChanges: { orderBy: { changedAt: 'asc' } } } })
    expect(three.status).toBe('IN_PROGRESS')
    expect(three.statusChanges.at(-1).changedAt.toISOString()).toBe('2026-12-20T15:00:00.000Z')

    const four = await db.issue.findFirst({ where: { projectId, externalKey: 'ACME-4' } })
    expect(four.sprintId).toBe(next.id)
  })

  it('archives issues that leave the filter on a full sync, but not on a partial one', async () => {
    const without2 = baseIssues().filter((i) => i.key !== 'ACME-2')
    const conn = await db.jiraConnection.findUnique({ where: { id: connectionId }, include: { project: { select: { ownerId: true } } } })
    await sync.applyJiraSnapshot({ projectId, ownerId: 'jira-owner', connection: conn, snapshot: snapshot(without2.slice(0, 1)), partial: true })
    expect((await db.issue.findFirst({ where: { projectId, externalKey: 'ACME-2' } })).isArchived).toBe(false)

    await sync.syncJiraConnection(connectionId, { fetchSnapshot: async () => snapshot(without2) })
    expect((await db.issue.findFirst({ where: { projectId, externalKey: 'ACME-2' } })).isArchived).toBe(true)
  })

  it('feeds the forecast: remaining work excludes done, archived and deferred tickets', async () => {
    const { getForecast } = await import('@/lib/forecast/service')
    const f = await getForecast(projectId, { type: 'PROJECT' }, { asOf: new Date('2026-12-24T12:00:00Z') })
    // ACME-3 and ACME-6 are open in 1.1 (ACME-2 left the filter, ACME-4 deferred, ACME-5 won't fix).
    expect(f.remainingItems).toBe(2)
  })

  it('deletes a half-created project when the import fails', async () => {
    const before = await db.project.count()
    await expect(
      sync.createProjectFromJira({
        ownerId: 'jira-owner',
        baseUrl: 'https://jira.example.test',
        jiraProjectKey: 'ACME',
        mode: 'replay',
        currentVersion: 'does-not-exist',
        snapshot: snapshot(baseIssues()),
      }),
    ).rejects.toThrow()
    expect(await db.project.count()).toBe(before)
  })
})
