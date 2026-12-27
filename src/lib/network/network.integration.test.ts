/**
 * End-to-end integration test for the deterministic Agent Network on throwaway PGlite.
 * Runs only when TEST_DATABASE_URL is set (via scripts/test-db.sh). Never touches a real DB.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

suite('agent network (PGlite integration)', () => {
  let db: any
  let forecastService: typeof import('@/lib/forecast/service')
  let network: typeof import('./index')
  const projectId = 'net-int-project'
  const activeSprintId = 'net-int-sprint-active'
  const asOf = new Date('2026-12-24T12:00:00Z')

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    forecastService = await import('@/lib/forecast/service')
    network = await import('./index')

    for (const id of ['net-owner', 'net-dev-1', 'net-dev-2', 'net-dev-3']) {
      await db.user.upsert({
        where: { clerkId: id },
        update: {},
        create: { clerkId: id, email: `${id}@example.test`, name: id },
      })
    }

    await db.project.create({
      data: {
        id: projectId,
        name: 'Network Integration Project',
        key: 'NETI',
        ownerId: 'net-owner',
        createdAt: new Date(asOf.getTime() - 20 * WEEK),
        budgetStartDate: new Date(asOf.getTime() - 14 * WEEK),
        totalBudget: 250000,
        contractType: 'INTERNAL',
        targetDate: new Date(asOf.getTime() + 6.5 * WEEK),
      },
    })

    const team = ['net-owner', 'net-dev-1', 'net-dev-2', 'net-dev-3']
    for (let i = 0; i < team.length; i++) {
      await db.resourceAllocation.create({
        data: {
          projectId,
          userId: team[i],
          hourlyRate: 85,
          allocatedHours: 40,
          totalCapacityHours: 40,
        },
      })
    }

    await db.sprint.create({
      data: {
        id: activeSprintId,
        projectId,
        name: 'Release 1.0',
        status: 'ACTIVE',
        startDate: new Date(asOf.getTime() - 3 * WEEK),
      },
    })

    // 12 weeks of history averaging ~7 items/week
    const weekly = [6, 8, 7, 6, 8, 7, 6, 7, 8, 7, 6, 8]
    const currentWeekMonday = new Date('2026-12-21T00:00:00Z')
    let n = 1
    for (let w = 0; w < weekly.length; w++) {
      const weekStart = currentWeekMonday.getTime() - (weekly.length - w) * WEEK
      for (let k = 0; k < weekly[w]; k++) {
        const completedAt = new Date(weekStart + ((k + 0.5) / weekly[w]) * 5 * DAY)
        await db.issue.create({
          data: {
            number: n++,
            title: `Done ${n}`,
            projectId,
            reporterId: 'net-owner',
            status: 'DONE',
            createdAt: new Date(weekStart - 2 * WEEK),
            completedAt,
          },
        })
      }
    }

    // 52 open items (~7.4 weeks of work vs 6.5 weeks to target -> at-risk!)
    for (let k = 0; k < 52; k++) {
      await db.issue.create({
        data: {
          number: n++,
          title: `Open task ${k + 1}`,
          projectId,
          reporterId: 'net-owner',
          assigneeId: team[(k % 3) + 1],
          sprintId: activeSprintId,
          status: 'TODO',
          priority: k < 20 ? 'HIGH' : k < 40 ? 'MEDIUM' : 'LOW',
          createdAt: new Date(asOf.getTime() - (52 - k) * DAY),
        },
      })
    }

    await db.deliveryCommitment.create({
      data: {
        projectId,
        commitmentType: 'RELEASE',
        targetId: projectId,
        targetTitle: 'Customer GA launch',
        committedDate: new Date(asOf.getTime() + 6.5 * WEEK),
        committedTo: 'Enterprise Customer',
        committedBy: 'net-owner',
        initialConfidence: 0.75,
      },
    })
  })

  afterAll(async () => {
    await db.project.deleteMany({ where: { id: projectId } })
    await db.$disconnect()
  })

  it('runs a full chain with numbers matching getForecast, deduplicates on repeat, applies scope cut, and restores exact state on Undo', async () => {
    // 1. Direct engine forecast before chain
    const engineBefore = await forecastService.getForecast(projectId, { type: 'PROJECT' }, { asOf })
    const initialOnTime = network.roundProb(engineBefore.target!.onTimeProbability)
    expect(initialOnTime).toBeLessThan(0.7)

    // 2. Run first chain (no LLM needed)
    const run1 = await network.runChain(projectId, {
      trigger: 'manual',
      asOf,
      enableLlmPhrasing: false,
    })
    expect(run1.skipped).toBe(false)
    const types = run1.events.map((e) => e.type)
    expect(types).toContain('FORECAST_UPDATED')
    expect(types).toContain('RISK_RAISED')
    expect(types).toContain('OPTION_PROPOSED')
    expect(types).toContain('COST_ASSESSED')
    expect(types).toContain('COMMITMENT_ASSESSED')
    expect(types).toContain('STATUS_PUBLISHED')

    // Negotiation: router, expert critiques, and an arbiter pick that is one of the PM's decisions.
    expect(types).toContain('ROUTED')
    expect(types).toContain('CRITIQUE_POSTED')
    expect(types).toContain('ARBITRATED')
    const arbiterEv = run1.events.find((e) => e.type === 'ARBITRATED')!
    const winnerId = (arbiterEv.payload as any).winnerPlanId as string
    expect(winnerId).toBeTruthy()
    const pending = (await network.getNetworkSnapshot(projectId)).pendingDecisions
    const picked = pending.filter((d) => d.recommended)
    expect(picked).toHaveLength(1)
    expect((picked[0].actionPayload as any).optionId).toBe(winnerId)
    expect((picked[0].actionPayload as any).negotiation.stances.DELIVERY).toBeDefined()
    // Every critique cites a plan that is actually on the table.
    const planIds = new Set(pending.map((d) => (d.actionPayload as any).optionId))
    for (const c of run1.events.filter((e) => e.type === 'CRITIQUE_POSTED')) {
      for (const x of (c.payload as any).critiques) expect(planIds.has(x.planId)).toBe(true)
    }

    const forecastEv = run1.events.find((e) => e.type === 'FORECAST_UPDATED')!
    expect((forecastEv.payload as any).onTimeProbability).toBe(initialOnTime)
    expect((forecastEv.payload as any).remainingItems).toBe(engineBefore.remainingItems)

    // 3. Running again inside debounce window creates no duplicate events
    const fp = await network.loadInputsFingerprint(projectId, { asOf })
    expect(fp.inputsHash).toBe(run1.inputsHash)

    const run2 = await network.runChain(projectId, {
      trigger: 'manual',
      asOf,
      enableLlmPhrasing: false,
    })
    expect(run2.skipped).toBe(true)
    expect(run2.chainId).toBe(run1.chainId)

    // 4. Approve the REDUCE_SCOPE decision
    const snapshotBefore = await network.getNetworkSnapshot(projectId)
    const reduceDecision = snapshotBefore.pendingDecisions.find((d) => d.kind === 'REDUCE_SCOPE')
    expect(reduceDecision).toBeDefined()

    const applied = await network.approveAndApplyDecision(projectId, reduceDecision!.id, 'net-owner', undefined, { asOf })
    expect(applied.actionEvents.map((e) => e.type)).toEqual([
      'DECISION_APPROVED',
      'DECISION_APPLIED',
      'WORK_CHANGED',
    ])
    expect(applied.followUpChain).not.toBeNull()

    // Check issues moved to "Next release"
    const nextRelease = await db.sprint.findFirst({
      where: { projectId, name: 'Next release', status: 'PLANNED' },
      include: { _count: { select: { issues: true } } },
    })
    expect(nextRelease).not.toBeNull()
    const cutCount = (reduceDecision!.actionPayload.parameters as any).cutItems
    expect(nextRelease._count.issues).toBe(cutCount)

    // Follow-up chain forecast must match Delivery forecast engine identically
    const engineAfter = await forecastService.getForecast(projectId, { type: 'PROJECT' })
    const afterEvent = applied.followUpChain!.events.find((e) => e.type === 'FORECAST_UPDATED')!
    expect((afterEvent.payload as any).onTimeProbability).toBe(
      network.roundProb(engineAfter.target!.onTimeProbability)
    )
    expect((afterEvent.payload as any).remainingItems).toBe(engineAfter.remainingItems)
    expect((afterEvent.payload as any).onTimeProbability).toBeGreaterThan(initialOnTime)

    // Check role feeds all see consistent numbers
    const [devFeed, finFeed, salesFeed, execFeed] = await Promise.all([
      network.getRoleFeedEvents(projectId, 'DEVELOPER', 5),
      network.getRoleFeedEvents(projectId, 'FINANCE', 5),
      network.getRoleFeedEvents(projectId, 'SALES', 5),
      network.getRoleFeedEvents(projectId, 'EXECUTIVE', 5),
    ])
    expect(devFeed.some((e) => e.type === 'WORK_CHANGED')).toBe(true)
    expect(finFeed.some((e) => e.type === 'COST_ASSESSED')).toBe(true)
    expect(salesFeed.some((e) => e.type === 'COMMITMENT_ASSESSED')).toBe(true)
    const latestExecStatus = execFeed.find((e) => e.type === 'STATUS_PUBLISHED')!
    expect((latestExecStatus.payload as any).onTimeProbability).toBe(
      (afterEvent.payload as any).onTimeProbability
    )

    // 5. Undo restores issues and forecast back to exact starting state
    const undone = await network.undoAppliedDecision(projectId, reduceDecision!.id, 'net-owner')
    expect(undone.actionEvents.map((e) => e.type)).toEqual(['DECISION_UNDONE', 'WORK_CHANGED'])

    const nextReleaseAfterUndo = await db.sprint.findFirst({
      where: { projectId, name: 'Next release' },
    })
    expect(nextReleaseAfterUndo).toBeNull()

    const engineRestored = await forecastService.getForecast(projectId, { type: 'PROJECT' }, { asOf })
    expect(engineRestored.remainingItems).toBe(engineBefore.remainingItems)
    expect(network.roundProb(engineRestored.target!.onTimeProbability)).toBe(initialOnTime)
  })

  it('refuses approving an out-of-date plan when tickets change, moving nothing and writing no events', async () => {
    const runFresh = await network.runChain(projectId, {
      trigger: 'manual',
      asOf,
      bypassDebounce: true,
      enableLlmPhrasing: false,
    })
    expect(runFresh.skipped).toBe(false)

    const snap = await network.getNetworkSnapshot(projectId)
    const pendingDecision = snap.pendingDecisions.find((d) => d.kind === 'REDUCE_SCOPE')
    expect(pendingDecision).toBeDefined()

    // Mutate project after the plan was generated: add a new open ticket
    const addedIssue = await db.issue.create({
      data: {
        number: 9999,
        title: 'Late scope addition',
        projectId,
        reporterId: 'net-owner',
        sprintId: activeSprintId,
        status: 'TODO',
        priority: 'HIGH',
        createdAt: asOf,
      },
    })

    const eventCountBefore = await db.networkEvent.count({ where: { projectId } })
    const sprintIssuesBefore = await db.issue.count({
      where: { projectId, sprintId: activeSprintId },
    })

    await expect(
      network.approveAndApplyDecision(projectId, pendingDecision!.id, 'net-owner', undefined, { asOf }),
    ).rejects.toThrow(/The project changed since this plan was made/i)

    // Nothing moved, no events written, decision still PENDING_HUMAN
    const eventCountAfter = await db.networkEvent.count({ where: { projectId } })
    const sprintIssuesAfter = await db.issue.count({
      where: { projectId, sprintId: activeSprintId },
    })
    const decisionAfter = await db.agentDecision.findUnique({ where: { id: pendingDecision!.id } })
    const nextRelease = await db.sprint.findFirst({
      where: { projectId, name: 'Next release' },
    })

    expect(eventCountAfter).toBe(eventCountBefore)
    expect(sprintIssuesAfter).toBe(sprintIssuesBefore)
    expect(decisionAfter?.status).toBe('PENDING_HUMAN')
    expect(nextRelease).toBeNull()

    await db.issue.delete({ where: { id: addedIssue.id } })
  })
})
