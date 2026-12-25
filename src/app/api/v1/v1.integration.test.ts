/**
 * /api/v1 token-authenticated Editor API integration tests on throwaway PGlite.
 */
import { beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

suite('/api/v1 Editor API (PGlite integration)', () => {
  let db: any
  let pat: typeof import('@/lib/pat')
  let listRoute: typeof import('./work/route')
  let detailRoute: typeof import('./work/[id]/route')
  let startRoute: typeof import('./work/[id]/start/route')
  let checkRoute: typeof import('./work/[id]/check/route')
  let checkHandler: typeof import('@/lib/work/check-handler')

  let tokenA = ''
  let revokedTokenA = ''
  let tokenB = ''
  let itemAId = ''

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    pat = await import('@/lib/pat')
    listRoute = await import('./work/route')
    detailRoute = await import('./work/[id]/route')
    startRoute = await import('./work/[id]/start/route')
    checkRoute = await import('./work/[id]/check/route')
    checkHandler = await import('@/lib/work/check-handler')

    await db.user.upsert({
      where: { clerkId: 'v1-user-a' },
      update: {},
      create: { clerkId: 'v1-user-a', email: 'v1-a@example.test', name: 'User A' },
    })
    await db.user.upsert({
      where: { clerkId: 'v1-user-b' },
      update: {},
      create: { clerkId: 'v1-user-b', email: 'v1-b@example.test', name: 'User B' },
    })

    tokenA = (await pat.createToken('v1-user-a', 'A Active')).token
    const rev = await pat.createToken('v1-user-a', 'A Revoked')
    revokedTokenA = rev.token
    await pat.revokeToken('v1-user-a', rev.id)
    tokenB = (await pat.createToken('v1-user-b', 'B Active')).token

    const item = await db.workItem.create({
      data: {
        userId: 'v1-user-a',
        title: 'Move website launch to Jan 9',
        ask: 'Move the launch date from Jan 2 to Jan 9 and update the banner.',
        requesterName: 'Priya',
        requesterAddress: 'priya@northwind.example',
        kind: 'code',
        status: 'new',
        jiraKey: 'NW-42',
        criteria: [
          {
            id: 'c1',
            text: 'Launch date set to Jan 9',
            sourceQuote: 'move the launch date from Jan 2 to Jan 9',
            status: 'unchecked',
          },
          {
            id: 'c2',
            text: 'Homepage banner updated to Jan 9',
            sourceQuote: 'update the banner',
            status: 'unchecked',
          },
        ],
        decisions: [
          { text: 'New launch date is Jan 9', sourceQuote: 'move the launch date from Jan 2 to Jan 9' },
        ],
        sources: {
          create: {
            provider: 'gmail',
            externalId: 'v1-gmail-1',
            threadRef: 'v1-thr-1',
            author: 'Priya',
            authorAddress: 'priya@northwind.example',
            sentAt: new Date('2026-12-25T09:00:00Z'),
            excerpt: 'Can we move the launch date from Jan 2 to Jan 9 and update the banner?',
          },
        },
      },
    })
    itemAId = item.id
  })

  it('returns 401 when missing Authorization header or using a revoked token', async () => {
    const r1 = await listRoute.GET(new Request('https://localhost:3000/api/v1/work'))
    expect(r1.status).toBe(401)

    const r2 = await detailRoute.GET(
      new Request(`https://localhost:3000/api/v1/work/${itemAId}`, {
        headers: { Authorization: `Bearer ${revokedTokenA}` },
      }),
      { params: { id: itemAId } },
    )
    expect(r2.status).toBe(401)
  })

  it('returns 404 when user B accesses or starts user A item, leaving A unchanged', async () => {
    const getB = await detailRoute.GET(
      new Request(`https://localhost:3000/api/v1/work/${itemAId}`, {
        headers: { Authorization: `Bearer ${tokenB}` },
      }),
      { params: { id: itemAId } },
    )
    expect(getB.status).toBe(404)

    const startB = await startRoute.POST(
      new Request(`https://localhost:3000/api/v1/work/${itemAId}/start`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenB}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ branch: 'hijack-branch' }),
      }),
      { params: { id: itemAId } },
    )
    expect(startB.status).toBe(404)

    const row = await db.workItem.findUnique({ where: { id: itemAId } })
    expect(row.status).toBe('new')
    expect(row.branch).toBeNull()
  })

  it('lists open items, returns briefText with Done when criteria, and start updates status and branch', async () => {
    const listRes = await listRoute.GET(
      new Request('https://localhost:3000/api/v1/work', {
        headers: { Authorization: `Bearer ${tokenA}` },
      }),
    )
    expect(listRes.status).toBe(200)
    const listBody = await listRes.json()
    expect(listBody.items).toHaveLength(1)
    expect(listBody.items[0]).toMatchObject({
      id: itemAId,
      title: 'Move website launch to Jan 9',
      done: 0,
      total: 2,
    })

    const detailRes = await detailRoute.GET(
      new Request(`https://localhost:3000/api/v1/work/${itemAId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      }),
      { params: { id: itemAId } },
    )
    expect(detailRes.status).toBe(200)
    const brief = await detailRes.json()
    expect(brief.briefText).toContain('Done when')
    expect(brief.briefText).toContain('Launch date set to Jan 9')
    expect(brief.briefText).toContain('Homepage banner updated to Jan 9')
    expect(brief.briefText).not.toContain('**')

    const startRes = await startRoute.POST(
      new Request(`https://localhost:3000/api/v1/work/${itemAId}/start`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ branch: 'feat/nw-42-launch-date', repoFullName: 'acme/northwind' }),
      }),
      { params: { id: itemAId } },
    )
    expect(startRes.status).toBe(200)
    const started = await startRes.json()
    expect(started.status).toBe('in_progress')
    expect(started.branch).toBe('feat/nw-42-launch-date')
    expect(started.repoFullName).toBe('acme/northwind')
  })

  it('POST /api/v1/work/:id/check persists checked criteria and blocks user B with 404', async () => {
    const checkB = await checkRoute.POST(
      new Request(`https://localhost:3000/api/v1/work/${itemAId}/check`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenB}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ diff: '+anything' }),
      }),
      { params: { id: itemAId } },
    )
    expect(checkB.status).toBe(404)

    const fakeGenerate = (async () => ({
      object: {
        criteria: [
          {
            id: 'c1',
            status: 'met',
            evidence: 'LAUNCH_DATE = "2027-01-09"',
            explanation: 'Launch date changed to Jan 9.',
          },
          {
            id: 'c2',
            status: 'unmet',
            evidence: '',
            explanation: 'Banner still says Jan 2.',
          },
        ],
        summary: '1 of 2 done. Still missing: Banner still says Jan 2.',
      },
      provider: 'groq',
      modelId: 'fake',
      latencyMs: 1,
      mode: 'structured',
    })) as any

    const checkA = await checkHandler.handleCheck(
      new Request(`https://localhost:3000/api/v1/work/${itemAId}/check`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          diff: 'diff --git a/src/config.ts b/src/config.ts\n+export const LAUNCH_DATE = "2027-01-09"',
        }),
      }),
      { params: { id: itemAId } },
      { generate: fakeGenerate },
    )
    expect(checkA.status).toBe(200)
    const result = await checkA.json()
    expect(result.criteria[0].status).toBe('met')
    expect(result.criteria[1].status).toBe('unmet')

    const updated = await db.workItem.findUnique({
      where: { id: itemAId },
      include: { events: true },
    })
    expect(updated.lastCheckedAt).not.toBeNull()
    expect(updated.status).toBe('in_progress')
    expect(updated.criteria[0].status).toBe('met')
    expect(updated.events.some((e: any) => e.type === 'checked')).toBe(true)
  })
})
