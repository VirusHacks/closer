/**
 * Cross-role consistency & real-count integration test on throwaway PGlite.
 * Runs only when TEST_DATABASE_URL is set (via scripts/test-db.sh).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

suite('project views cross-role consistency & real counts (PGlite)', () => {
  let db: any
  let network: typeof import('@/lib/network')
  let loadProjectEvidenceBundle: typeof import('./load-project-view').loadProjectEvidenceBundle
  const projectId = 'views-int-project'
  const asOf = new Date('2026-12-24T12:00:00Z')

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    network = await import('@/lib/network')
    ;({ loadProjectEvidenceBundle } = await import('./load-project-view'))

    await db.user.upsert({
      where: { clerkId: 'views-owner' },
      update: {},
      create: { clerkId: 'views-owner', email: 'views-owner@example.test', name: 'Owner' },
    })

    await db.project.create({
      data: {
        id: projectId,
        name: 'Cross-Role Consistency Project',
        key: 'CONS',
        ownerId: 'views-owner',
        createdAt: new Date(asOf.getTime() - 16 * WEEK),
        budgetStartDate: new Date(asOf.getTime() - 10 * WEEK),
        totalBudget: 180000,
        contractType: 'INTERNAL',
        targetDate: new Date(asOf.getTime() + 5 * WEEK),
      },
    })

    await db.resourceAllocation.create({
      data: {
        projectId,
        userId: 'views-owner',
        hourlyRate: 100,
        allocatedHours: 40,
        totalCapacityHours: 40,
      },
    })

    const currentWeekMonday = new Date('2026-12-21T00:00:00Z')
    let num = 1
    for (let w = 0; w < 8; w++) {
      const weekStart = currentWeekMonday.getTime() - (8 - w) * WEEK
      for (let k = 0; k < 6; k++) {
        await db.issue.create({
          data: {
            number: num++,
            title: `Done ${num}`,
            projectId,
            reporterId: 'views-owner',
            status: 'DONE',
            createdAt: new Date(weekStart - WEEK),
            completedAt: new Date(weekStart + k * DAY),
          },
        })
      }
    }

    // 30 open tickets including 7 open BUG tickets
    for (let k = 0; k < 30; k++) {
      await db.issue.create({
        data: {
          number: num++,
          title: k < 7 ? `Bug ${k + 1}` : `Task ${k + 1}`,
          type: k < 7 ? 'BUG' : 'TASK',
          projectId,
          reporterId: 'views-owner',
          status: k < 3 ? 'IN_REVIEW' : 'TODO',
          priority: k < 4 ? 'CRITICAL' : 'MEDIUM',
          createdAt: new Date(asOf.getTime() - (30 - k) * DAY),
        },
      })
    }

    await network.runChain(projectId, {
      trigger: 'manual',
      asOf,
      enableLlmPhrasing: false,
      bypassDebounce: true,
    })
  })

  afterAll(async () => {
    await db.project.deleteMany({ where: { id: projectId } })
    await db.$disconnect()
  })

  it('gives identical raw evidence values to every role from the same stored check', async () => {
    const roles = ['PROJECT_MANAGER', 'DEVELOPER', 'QA', 'FINANCE', 'SALES', 'EXECUTIVE'] as const
    const bundles = await Promise.all(
      roles.map((role) =>
        loadProjectEvidenceBundle(
          projectId,
          { userId: 'views-owner', role, canManage: role === 'PROJECT_MANAGER' },
          { now: asOf },
        ),
      ),
    )

    const [pm, ...others] = bundles
    expect(pm.evidence.targetChance.known).toBe(true)
    expect(pm.evidence.dateSafe.known).toBe(true)
    expect(pm.evidence.costOverChance.known).toBe(true)

    for (const b of others) {
      expect(b.evidence.targetChance.known && pm.evidence.targetChance.known ? b.evidence.targetChance.value : null)
        .toBe(pm.evidence.targetChance.known ? pm.evidence.targetChance.value : null)
      expect(b.evidence.dateSafe.known && pm.evidence.dateSafe.known ? b.evidence.dateSafe.value : null)
        .toBe(pm.evidence.dateSafe.known ? pm.evidence.dateSafe.value : null)
      expect(b.evidence.dateEven.known && pm.evidence.dateEven.known ? b.evidence.dateEven.value : null)
        .toBe(pm.evidence.dateEven.known ? pm.evidence.dateEven.value : null)
      expect(b.evidence.workLeft.known && pm.evidence.workLeft.known ? b.evidence.workLeft.value : null)
        .toBe(pm.evidence.workLeft.known ? pm.evidence.workLeft.value : null)
      expect(b.evidence.costOverChance.known && pm.evidence.costOverChance.known ? b.evidence.costOverChance.value : null)
        .toBe(pm.evidence.costOverChance.known ? pm.evidence.costOverChance.value : null)
      expect(b.evidence.costP85.known && pm.evidence.costP85.known ? b.evidence.costP85.value : null)
        .toBe(pm.evidence.costP85.known ? pm.evidence.costP85.value : null)
    }
  })

  it('matches direct database counts for work.left and quality.openBugs', async () => {
    const [directOpen, directBugs, bundle] = await Promise.all([
      db.issue.count({ where: { projectId, status: { not: 'DONE' }, isArchived: false } }),
      db.issue.count({ where: { projectId, type: 'BUG', status: { not: 'DONE' }, isArchived: false } }),
      loadProjectEvidenceBundle(
        projectId,
        { userId: 'views-owner', role: 'QA', canManage: false },
        { now: asOf },
      ),
    ])

    expect(bundle.evidence.workLeft.known && bundle.evidence.workLeft.value).toBe(directOpen)
    expect(bundle.evidence.openBugs.known && bundle.evidence.openBugs.value).toBe(directBugs)
    expect(directOpen).toBe(30)
    expect(directBugs).toBe(7)
  })

  it('counts one decision per recommended plan and never promotes an alternative after a rejection', async () => {
    const load = () =>
      loadProjectEvidenceBundle(
        projectId,
        { userId: 'views-owner', role: 'PROJECT_MANAGER', canManage: true },
        { now: asOf },
      )
    // This project is on track, so ask for plans explicitly
    await network.runChain(projectId, {
      trigger: 'manual',
      asOf,
      enableLlmPhrasing: false,
      bypassDebounce: true,
      alwaysIncludeOptions: true,
    })
    const where = { projectId, status: 'PENDING_HUMAN' as const }
    const pending = await db.agentDecision.findMany({ where })
    const recommended = pending.filter((d: any) => d.actionPayload?.recommended)
    expect(pending.length).toBeGreaterThan(1)
    expect(recommended).toHaveLength(1)

    // The project bar badge uses this same filter
    const badge = () =>
      db.agentDecision.count({ where: { ...where, actionPayload: { path: ['recommended'], equals: true } } })
    const before = await load()
    expect(before.pendingPlan?.id).toBe(recommended[0].id)
    expect(before.pendingDecisionsCount).toBe(1)
    expect(await badge()).toBe(1)

    await network.rejectNetworkDecision(projectId, recommended[0].id, 'views-owner')

    const after = await load()
    expect(await db.agentDecision.count({ where })).toBeGreaterThan(0)
    expect(after.pendingPlan).toBeNull()
    expect(after.pendingDecisionsCount).toBe(0)
    expect(await badge()).toBe(0)
    // A rejection is not a ticket change, so the message must not claim one
    expect(after.staleness.inputsChanged).toBe(true)
    expect(after.staleness.reason).toBe('The project changed since this check.')
  })
})
