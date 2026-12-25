/**
 * Request -> Done data model tests on throwaway PGlite (scripts/test-db.sh).
 */
import { beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

suite('WorkItem data model (PGlite integration)', () => {
  let db: any

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    await db.user.upsert({
      where: { clerkId: 'work-model-user' },
      update: {},
      create: {
        clerkId: 'work-model-user',
        email: 'work-model-user@example.test',
        name: 'Model Test User',
      },
    })
  })

  it('creates a WorkItem with sources and events, enforces unique (provider, externalId), and cascades deletes', async () => {
    const item = await db.workItem.create({
      data: {
        userId: 'work-model-user',
        title: 'Move website launch to Jan 9',
        ask: 'Move the launch date from Jan 2 to Jan 9 and update the banner.',
        requesterName: 'Priya',
        requesterAddress: 'priya@northwind.example',
        kind: 'code',
        status: 'new',
        criteria: [
          {
            id: 'c1',
            text: 'Launch date set to Jan 9',
            sourceQuote: 'move the launch date from Jan 2 to Jan 9',
            status: 'unchecked',
          },
        ],
        decisions: [],
        sources: {
          create: [
            {
              provider: 'gmail',
              externalId: 'gmail-msg-1',
              threadRef: 'thread-1',
              author: 'Priya',
              authorAddress: 'priya@northwind.example',
              sentAt: new Date('2026-12-25T09:00:00Z'),
              excerpt: 'Can we move the launch date from Jan 2 to Jan 9?',
            },
            {
              provider: 'slack',
              externalId: 'D1:1735100000.000100',
              threadRef: 'D1:1735100000.000100',
              author: 'Priya',
              authorAddress: 'U_PRIYA',
              sentAt: new Date('2026-12-25T09:10:00Z'),
              excerpt: 'Also update the banner text.',
            },
          ],
        },
        events: {
          create: [
            {
              type: 'caught',
              detail: { provider: 'gmail' },
            },
          ],
        },
      },
    })

    const loaded = await db.workItem.findUnique({
      where: { id: item.id },
      include: { sources: true, events: true },
    })

    expect(loaded).not.toBeNull()
    expect(loaded.sources).toHaveLength(2)
    expect(loaded.events).toHaveLength(1)

    // Duplicate (provider, externalId) must fail with P2002
    let dupError: any = null
    try {
      await db.workItemSource.create({
        data: {
          workItemId: item.id,
          provider: 'gmail',
          externalId: 'gmail-msg-1',
          threadRef: 'thread-1',
          author: 'Priya',
          authorAddress: 'priya@northwind.example',
          sentAt: new Date('2026-12-25T09:00:00Z'),
          excerpt: 'Duplicate message',
        },
      })
    } catch (err) {
      dupError = err
    }
    expect(dupError).not.toBeNull()
    expect(dupError.code).toBe('P2002')

    // Deleting the item cascades to sources and events
    await db.workItem.delete({ where: { id: item.id } })
    expect(await db.workItemSource.count({ where: { workItemId: item.id } })).toBe(0)
    expect(await db.workItemEvent.count({ where: { workItemId: item.id } })).toBe(0)
  })
})
