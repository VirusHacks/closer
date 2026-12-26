/**
 * End-to-end: database rows -> loader -> engine -> money -> options.
 * Runs only with TEST_DATABASE_URL (scripts/test-db.sh). Never a real database.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

suite('forecast service (database)', () => {
  let db: any
  let service: typeof import('./service')
  let commitments: typeof import('./commitments')
  const projectId = 'svc-project'
  // A Wednesday, so the current partial week is excluded from history.
  const asOf = new Date('2026-12-16T12:00:00Z')
  const weekly = [4, 6, 5, 7, 5, 6, 4, 6, 5, 7, 5, 6] // 66 items over 12 full weeks, mean 5.5/week

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    service = await import('./service')
    commitments = await import('./commitments')

    for (const id of ['svc-owner', 'svc-dev-1', 'svc-dev-2', 'svc-dev-3']) {
      await db.user.upsert({ where: { clerkId: id }, update: {}, create: { clerkId: id, email: `${id}@example.test`, name: id } })
    }
    await db.project.create({
      data: {
        id: projectId,
        name: 'Client portal rebuild',
        key: 'SVC',
        ownerId: 'svc-owner',
        createdAt: new Date(asOf.getTime() - 20 * WEEK),
        budgetStartDate: new Date(asOf.getTime() - 14 * WEEK),
        totalBudget: 200000,
        contractValue: 230000,
        contractType: 'FIXED_PRICE',
        targetDate: new Date(asOf.getTime() + 6 * WEEK),
      },
    })
    const team = ['svc-owner', 'svc-dev-1', 'svc-dev-2', 'svc-dev-3']
    for (let i = 0; i < team.length; i++) {
      await db.resourceAllocation.create({
        data: { projectId, userId: team[i], hourlyRate: 50 + i * 10, allocatedHours: 40, totalCapacityHours: 40 },
      })
    }

    // History: completions spread over the 12 full weeks before asOf's week.
    const currentWeekMonday = new Date('2026-12-14T00:00:00Z')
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
            reporterId: 'svc-owner',
            status: 'DONE',
            createdAt: new Date(weekStart - 3 * WEEK),
            completedAt,
          },
        })
      }
    }
    // Remaining work: 48 open items (about 8.7 weeks at 5.5/week).
    for (let k = 0; k < 48; k++) {
      await db.issue.create({
        data: { number: n++, title: `Open ${k}`, projectId, reporterId: 'svc-owner', priority: k < 5 ? 'HIGH' : 'MEDIUM' },
      })
    }
  })

  afterAll(async () => {
    await db?.$disconnect()
  })

  it('keeps explicit historical completion dates and logs them at that time', async () => {
    const first = await db.issue.findFirst({ where: { projectId, number: 1 } })
    const log = await db.issueStatusChange.findFirst({ where: { issueId: first.id } })
    expect(first.completedAt.getTime()).toBeLessThan(asOf.getTime() - 10 * WEEK)
    expect(log.changedAt.getTime()).toBe(first.completedAt.getTime())
    expect(log.toStatus).toBe('DONE')
  })

  it('forecasts from real history, with dates, odds and money', async () => {
    const f = await service.getForecast(projectId, { type: 'PROJECT' }, { asOf })
    expect(f.history.weeklyThroughput).toEqual(weekly)
    expect(f.history.meanPerWeek).toBeCloseTo(5.5)
    expect(f.remainingItems).toBe(48)
    expect(f.status).toBe('OK')
    expect(f.weeks.p50).toBeGreaterThan(7)
    expect(f.weeks.p50).toBeLessThan(10) // 48 / 5.5 ≈ 8.7 weeks
    expect(f.target).not.toBeNull()
    expect(f.target!.onTimeProbability).toBeLessThan(0.2) // 6 weeks for ~8 weeks of work
    expect(f.target!.itemsLikelyDoneByTarget).toBeLessThan(48)

    // Team cost: (50 + 60 + 70 + 80) x 40h = 10,400 / week
    expect(f.money.weeklyRunRate).toBeCloseTo(10400)
    expect(f.money.totalCost.p85).toBeGreaterThan(f.money.totalCost.p50)
    expect(f.money.overBudgetProbability).not.toBeNull()
    expect(f.money.margin).not.toBeNull()
    expect(f.sources.weeklyTeamCost).toBe('resource-allocations')
    // JSON-safe for server actions and APIs
    expect(() => JSON.stringify(f)).not.toThrow()
    expect(typeof f.dates.p85).toBe('string')
  })

  it('forecasts a single issue by its place in the queue', async () => {
    const high = await db.issue.findFirst({ where: { projectId, title: 'Open 0' } })
    const low = await db.issue.findFirst({ where: { projectId, title: 'Open 47' } })
    const a = await service.getForecast(projectId, { type: 'ISSUE', issueId: high.id }, { asOf })
    const b = await service.getForecast(projectId, { type: 'ISSUE', issueId: low.id }, { asOf })
    expect(a.remainingItems).toBeLessThanOrEqual(5)
    expect(b.remainingItems).toBe(48)
    expect(new Date(a.dates.p85).getTime()).toBeLessThan(new Date(b.dates.p85).getTime())
  })

  it('suggests concrete options sized from the project and ranks them', async () => {
    const c = await service.compareDeliveryOptions(projectId, { type: 'PROJECT' }, undefined, { asOf })
    const ids = c.options.map((o) => o.id)
    expect(ids).toContain('cut-to-target')
    expect(ids).toContain('add-person')
    expect(ids).toContain('risk-key-person-out')
    const cut = c.options.find((o) => o.id === 'cut-to-target')!
    expect(cut.onTimeProbability!).toBeGreaterThan(0.75)
    expect(cut.vsBaseline!.p85DaysLater).toBeLessThan(0)
    const risk = c.options.find((o) => o.id === 'risk-key-person-out')!
    expect(risk.vsBaseline!.p85DaysLater).toBeGreaterThan(0)
    expect(c.bestOptionId).not.toBe('risk-key-person-out')
    expect(cut.summary).toMatch(/days earlier/)
  })

  it('starts uncalibrated, then learns from completed sprints that the team is slower than its raw pace', async () => {
    const before = await service.getForecast(projectId, { type: 'PROJECT' }, { asOf })
    expect(before.calibration).toBeNull()
    expect(before.warnings.join(' ')).toMatch(/Not yet calibrated/)

    // Three completed sprints, each holding 3 done items per week for 4 weeks:
    // slow relative to the team's 5.5/week, so the true stretch is > 1.
    const done = await db.issue.findMany({ where: { projectId, status: 'DONE' }, orderBy: { completedAt: 'asc' } })
    const byWeek = new Map<number, string[]>()
    for (const d of done) {
      const w = Math.floor((d.completedAt.getTime() - done[0].completedAt.getTime()) / WEEK)
      byWeek.set(w, [...(byWeek.get(w) ?? []), d.id])
    }
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      const weeks = [0, 1, 2, 3].map((k) => sIdx * 4 + k)
      const ids = weeks.flatMap((w) => (byWeek.get(w) ?? []).slice(0, 3))
      const firstWeekItem = done.find((d: { id: string }) => d.id === ids[0])
      const sprint = await db.sprint.create({
        data: {
          projectId,
          name: `Sprint ${sIdx + 1}`,
          status: 'COMPLETED',
          startDate: new Date(firstWeekItem.completedAt.getTime() - 2 * DAY),
        },
      })
      await db.issue.updateMany({ where: { id: { in: ids } }, data: { sprintId: sprint.id } })
    }

    const after = await service.getForecast(projectId, { type: 'PROJECT' }, { asOf })
    expect(after.calibration?.applied).toBe(true)
    expect(after.calibration!.observations).toBeGreaterThanOrEqual(8)
    expect(after.calibration!.typicalStretch).toBeGreaterThan(1.3)
    expect(new Date(after.dates.p85).getTime()).toBeGreaterThan(new Date(after.steadyPaceDates.p85).getTime())
    expect(after.target!.onTimeProbability).toBeLessThanOrEqual(before.target!.onTimeProbability)
    // Options are compared on the same calibrated basis.
    const c = await service.compareDeliveryOptions(projectId, { type: 'PROJECT' }, undefined, { asOf })
    expect(new Date(c.baseline.dates.p85).getTime()).toBe(new Date(after.dates.p85).getTime())
  })

  it('stores forecasts and scores commitments with real probabilities', async () => {
    const f = await service.getForecast(projectId, { type: 'PROJECT' }, { asOf })
    const id = await service.saveForecast(f)
    const row = await db.deliveryPrediction.findUnique({ where: { id } })
    expect(row.simulationMethod).toBe('bootstrap-weekly-throughput')

    const p85 = commitments.probabilityFromForecast(f, new Date(f.dates.p85))
    expect(p85).toBeGreaterThan(0.75)
    expect(p85).toBeLessThanOrEqual(0.95)
    expect(commitments.riskFor(0.3).status).toBe('AT_RISK')
  })
})
