/**
 * Daily job + learning loop against a throwaway Postgres (scripts/test-db.sh).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip
const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

suite('daily forecast job and learning (database)', () => {
  let db: any
  let jobs: typeof import('./jobs')
  let learning: typeof import('@/lib/resource-allocation/learning')
  const projectId = 'job-project'
  const now = new Date('2026-12-16T12:00:00Z')
  let number = 1

  async function issue(data: Record<string, unknown>) {
    return db.issue.create({ data: { number: number++, title: `T${number}`, projectId, reporterId: 'job-owner', ...data } })
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    jobs = await import('./jobs')
    learning = await import('@/lib/resource-allocation/learning')
    await db.user.upsert({ where: { clerkId: 'job-owner' }, update: {}, create: { clerkId: 'job-owner', email: 'job-owner@example.test' } })
    await db.project.create({
      data: {
        id: projectId,
        name: 'Agency site',
        key: 'JOB',
        ownerId: 'job-owner',
        createdAt: new Date(now.getTime() - 16 * WEEK),
        totalBudget: 60000,
        contractValue: 70000,
        contractType: 'FIXED_PRICE',
      },
    })
    await db.resourceAllocation.create({ data: { projectId, userId: 'job-owner', hourlyRate: 100, allocatedHours: 40, totalCapacityHours: 40 } })
    // 3 items/week for 12 weeks, last completed week included
    const monday = new Date('2026-12-14T00:00:00Z').getTime()
    for (let w = 1; w <= 12; w++) for (let k = 0; k < 3; k++) await issue({ status: 'DONE', completedAt: new Date(monday - w * WEEK + (k + 1) * DAY) })
    for (let k = 0; k < 15; k++) await issue({})
  })

  afterAll(async () => {
    await db?.$disconnect()
  })

  it('saves a forecast, records real velocity and flags budget risk', async () => {
    const summary = await jobs.runDailyForecast(projectId, now)
    expect(summary.forecast?.remainingItems).toBe(15)
    expect(summary.velocitySnapshotWeek).toBe('2026-12-07')
    const snap = await db.velocitySnapshot.findFirst({ where: { projectId } })
    expect(snap.tasksCompleted).toBe(3)
    // 16 weeks x $4,000 already spent + ~5 more weeks -> far over a $60k budget
    const alert = await db.budgetAlert.findFirst({ where: { projectId, type: 'MARGIN_RISK' } })
    expect(alert).not.toBeNull()
    expect(summary.alerts.join(' ')).toMatch(/exceeding budget/)
  })

  it('alerts once (no duplicates) when the safe date slips', async () => {
    for (let k = 0; k < 20; k++) await issue({}) // scope jumps from 15 to 35 items
    const later = new Date(now.getTime() + DAY)
    const summary = await jobs.runDailyForecast(projectId, later)
    expect(summary.alerts.join(' ')).toMatch(/days later/)
    await jobs.runDailyForecast(projectId, new Date(later.getTime() + DAY))
    expect(await db.budgetAlert.count({ where: { projectId, type: 'DELIVERY_SLIP', resolved: false } })).toBe(1)
    expect(await db.velocitySnapshot.count({ where: { projectId } })).toBe(1) // same week updated, not duplicated
  })

  it('measures whether accepted recommendations helped and feeds them back', async () => {
    const snapshot = await db.planningCycleSnapshot.create({
      data: {
        projectId,
        cycleType: 'WEEKLY',
        taskBacklog: {},
        currentAssignments: {},
        capacityMap: {},
        sprintDeadlines: {},
        costRates: {},
        overworkIndicators: {},
        deliveryConfidence: 60,
      },
    })
    const onTime = await issue({ status: 'DONE', dueDate: new Date(now.getTime() + 3 * DAY), completedAt: new Date(now.getTime() + 2 * DAY) })
    const late = await issue({ dueDate: new Date(now.getTime() - 2 * DAY) })
    const mk = (taskId: string, status: string, type = 'REASSIGN_TASK') =>
      db.recommendation.create({
        data: {
          snapshotId: snapshot.id,
          type,
          status,
          title: 'x',
          description: 'x',
          reason: 'x',
          actionPayload: { type, taskId },
          decidedAt: new Date(now.getTime() - 10 * DAY),
        },
      })
    await mk(onTime.id, 'ACCEPTED')
    await mk(late.id, 'ACCEPTED')
    await mk(late.id, 'REJECTED', 'DELAY_TASK')

    const measured = await learning.measureRecommendationOutcomes(projectId, new Date(now.getTime() + 5 * DAY))
    expect(measured).toBe(2)
    const history = await learning.loadRecommendationHistory(projectId)
    const reassign = history.filter((h) => h.type === 'REASSIGN_TASK')
    expect(reassign.map((h) => h.helped).sort()).toEqual([false, true])
    expect(history.find((h) => h.type === 'DELAY_TASK')?.accepted).toBe(false)
    // Idempotent: nothing new to measure on a second run
    expect(await learning.measureRecommendationOutcomes(projectId, new Date(now.getTime() + 6 * DAY))).toBe(0)
  })
})
