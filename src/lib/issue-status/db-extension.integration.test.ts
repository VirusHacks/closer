/**
 * Integration test for the issue-status history recorder in src/lib/db.ts.
 * Runs only when TEST_DATABASE_URL points at a disposable Postgres database
 * (see scripts/test-db.sh). Never point this at a real database.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

suite('issue status history (database)', () => {
  let db: any
  let withStatusChangeContext: typeof import('./transitions').withStatusChangeContext
  const projectId = 'it-project'

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    ;({ withStatusChangeContext } = await import('./transitions'))
    await db.user.upsert({
      where: { clerkId: 'it-user' },
      update: {},
      create: { clerkId: 'it-user', email: 'it-user@example.test', name: 'IT User' },
    })
    await db.project.upsert({
      where: { id: projectId },
      update: {},
      create: { id: projectId, name: 'IT Project', key: 'ITP', ownerId: 'it-user' },
    })
  })

  afterAll(async () => {
    await db?.$disconnect()
  })

  it('records creation, start, completion and reopening', async () => {
    const issue = await db.issue.create({
      data: { number: 101, title: 'Build login', projectId, reporterId: 'it-user' },
    })
    expect(issue.startedAt).toBeNull()

    await db.issue.update({ where: { id: issue.id }, data: { status: 'IN_PROGRESS' } })
    const started = await db.issue.findUnique({ where: { id: issue.id } })
    expect(started.startedAt).toBeInstanceOf(Date)

    await db.issue.update({ where: { id: issue.id }, data: { status: 'DONE' } })
    const done = await db.issue.findUnique({ where: { id: issue.id } })
    expect(done.completedAt).toBeInstanceOf(Date)
    expect(done.startedAt?.getTime()).toBe(started.startedAt.getTime()) // never moves

    await db.issue.update({ where: { id: issue.id }, data: { status: 'IN_REVIEW' } })
    const reopened = await db.issue.findUnique({ where: { id: issue.id } })
    expect(reopened.completedAt).toBeNull()

    // Same status again: no new history row.
    await db.issue.update({ where: { id: issue.id }, data: { status: 'IN_REVIEW', title: 'Build login v2' } })

    const history = await db.issueStatusChange.findMany({ where: { issueId: issue.id }, orderBy: { changedAt: 'asc' } })
    expect(history.map((h: { fromStatus: string | null; toStatus: string }) => `${h.fromStatus}->${h.toStatus}`)).toEqual([
      'null->TODO',
      'TODO->IN_PROGRESS',
      'IN_PROGRESS->DONE',
      'DONE->IN_REVIEW',
    ])
  })

  it('records bulk moves and attributes integrations', async () => {
    const a = await db.issue.create({ data: { number: 201, title: 'A', projectId, reporterId: 'it-user' } })
    const b = await db.issue.create({ data: { number: 202, title: 'B', projectId, reporterId: 'it-user', status: 'DONE' } })

    await withStatusChangeContext({ source: 'GITHUB', actorId: null }, () =>
      db.issue.updateMany({ where: { id: { in: [a.id, b.id] } }, data: { status: 'DONE' } }),
    )

    const rows = await db.issue.findMany({ where: { id: { in: [a.id, b.id] } } })
    for (const r of rows) expect(r.completedAt).toBeInstanceOf(Date)

    const bulk = await db.issueStatusChange.findMany({ where: { issueId: { in: [a.id, b.id] }, source: 'GITHUB' } })
    expect(bulk).toHaveLength(1) // b was already DONE, so only a changed
    expect(bulk[0].issueId).toBe(a.id)
  })

  it('does not touch history when status is not part of the update', async () => {
    const c = await db.issue.create({ data: { number: 301, title: 'C', projectId, reporterId: 'it-user' } })
    await db.issue.update({ where: { id: c.id }, data: { title: 'C renamed' } })
    expect(await db.issueStatusChange.count({ where: { issueId: c.id } })).toBe(1)
  })
})
