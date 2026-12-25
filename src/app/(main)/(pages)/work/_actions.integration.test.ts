/**
 * Work server actions integration tests on throwaway PGlite.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'

let currentClerkUserId: string | null = 'work-act-a'

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: currentClerkUserId }),
}))

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}))

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

suite('Work server actions (PGlite integration)', () => {
  let db: any
  let actions: typeof import('./_actions')
  let itemAOpen = ''
  let itemADone = ''

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    actions = await import('./_actions')

    await db.user.upsert({
      where: { clerkId: 'work-act-a' },
      update: {},
      create: { clerkId: 'work-act-a', email: 'work-act-a@example.test', name: 'Alice' },
    })
    await db.user.upsert({
      where: { clerkId: 'work-act-b' },
      update: {},
      create: { clerkId: 'work-act-b', email: 'work-act-b@example.test', name: 'Bob' },
    })

    const open = await db.workItem.create({
      data: {
        userId: 'work-act-a',
        title: 'Open brief',
        ask: 'Update the banner',
        requesterName: 'Priya',
        requesterAddress: 'priya@northwind.example',
        status: 'new',
        criteria: [],
        decisions: [],
      },
    })
    itemAOpen = open.id

    const done = await db.workItem.create({
      data: {
        userId: 'work-act-a',
        title: 'Done brief',
        ask: 'Shipped feature',
        requesterName: 'Priya',
        requesterAddress: 'priya@northwind.example',
        status: 'done',
        criteria: [],
        decisions: [],
      },
    })
    itemADone = done.id
  })

  it('scopes getWork to the session user (another user gets null)', async () => {
    currentClerkUserId = 'work-act-a'
    const own = await actions.getWork(itemAOpen)
    expect(own).not.toBeNull()
    expect(own!.id).toBe(itemAOpen)

    currentClerkUserId = 'work-act-b'
    const foreign = await actions.getWork(itemAOpen)
    expect(foreign).toBeNull()
  })

  it('listWork("open") excludes done and dismissed items; dismissWork updates status and logs event', async () => {
    currentClerkUserId = 'work-act-a'
    const openBefore = await actions.listWork('open')
    expect(openBefore.map((i) => i.id)).toContain(itemAOpen)
    expect(openBefore.map((i) => i.id)).not.toContain(itemADone)

    const doneList = await actions.listWork('done')
    expect(doneList.map((i) => i.id)).toContain(itemADone)

    const res = await actions.dismissWork(itemAOpen)
    expect(res.ok).toBe(true)

    const openAfter = await actions.listWork('open')
    expect(openAfter.map((i) => i.id)).not.toContain(itemAOpen)

    const events = await db.workItemEvent.findMany({
      where: { workItemId: itemAOpen, type: 'dismissed' },
    })
    expect(events).toHaveLength(1)
  })
})
