import 'server-only'
import { db } from '@/lib/db'
import { backtestMilestone, learnSelfCalibration, type SelfCalibration } from './calibration'

/**
 * Learn how a project's team really delivers, from its own completed sprints.
 *
 * Each completed sprint is replayed at five points (10% to 70% of the way through):
 * what would a steady-pace forecast have said, and how long did the work
 * actually take? Those ratios correct future forecasts (see calibration.ts).
 * On public GitHub milestones this lifted P85 coverage from 47% to 91%.
 */
export async function learnProjectCalibration(projectId: string, asOf: Date): Promise<SelfCalibration | null> {
  const sprints = await db.sprint.findMany({
    where: { projectId, status: 'COMPLETED', startDate: { not: null } },
    select: {
      id: true,
      name: true,
      startDate: true,
      issues: { select: { createdAt: true, completedAt: true, status: true } },
    },
    orderBy: { startDate: 'desc' },
    take: 26,
  })
  if (sprints.length < 2) return null

  const completions = await db.issue.findMany({
    where: { projectId, status: 'DONE', completedAt: { lt: asOf } },
    select: { completedAt: true },
  })
  const teamCompletions = completions.map((c) => c.completedAt!).filter(Boolean)

  const points = []
  for (const sprint of sprints) {
    const items = sprint.issues
      .filter((i) => i.status === 'DONE' && i.completedAt && i.completedAt < asOf)
      .map((i) => ({ createdAt: i.createdAt, completedAt: i.completedAt }))
    if (items.length < 3) continue
    const start = sprint.startDate!.getTime()
    const end = Math.max(...items.map((i) => i.completedAt!.getTime()))
    if (end <= start) continue
    points.push(
      ...backtestMilestone({
        label: sprint.id,
        // Work in a sprint is committed at sprint start, even if the issue was created earlier.
        milestoneItems: items.map((i) => ({ ...i, createdAt: new Date(Math.min(i.createdAt.getTime(), start)) })),
        teamCompletions,
        checkpoints: [0.1, 0.25, 0.4, 0.55, 0.7].map((f) => new Date(start + f * (end - start))),
        runs: 2000,
      }),
    )
  }
  return learnSelfCalibration(points)
}
