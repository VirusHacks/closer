import 'server-only'
import { db } from '@/lib/db'
import {
  backtestMilestone,
  learnSelfCalibration,
  type BacktestWorkItem,
  type SelfCalibration,
} from './calibration'

export interface CompletedSprintData {
  id: string
  name: string
  startDate: Date
  endDate: Date
  items: BacktestWorkItem[]
}

/**
 * Shared sprint-history loader used by both self-calibration and team track-record scoring.
 */
export async function loadCompletedSprintsForBacktest(
  projectId: string,
  asOf: Date,
): Promise<{ sprints: CompletedSprintData[]; teamCompletions: Date[] }> {
  const [rawSprints, completions] = await Promise.all([
    db.sprint.findMany({
      where: { projectId, status: 'COMPLETED', startDate: { not: null } },
      select: {
        id: true,
        name: true,
        startDate: true,
        issues: { select: { createdAt: true, completedAt: true, status: true } },
      },
      orderBy: { startDate: 'desc' },
      take: 26,
    }),
    db.issue.findMany({
      where: { projectId, status: 'DONE', completedAt: { lt: asOf } },
      select: { completedAt: true },
    }),
  ])

  const teamCompletions = completions.map((c) => c.completedAt!).filter(Boolean)
  const sprints: CompletedSprintData[] = []

  for (const sprint of rawSprints) {
    const items = sprint.issues
      .filter((i) => i.status === 'DONE' && i.completedAt && i.completedAt < asOf)
      .map((i) => ({ createdAt: i.createdAt, completedAt: i.completedAt }))
    if (items.length < 3 || !sprint.startDate) continue
    const start = sprint.startDate.getTime()
    const end = Math.max(...items.map((i) => i.completedAt!.getTime()))
    if (end <= start) continue

    sprints.push({
      id: sprint.id,
      name: sprint.name,
      startDate: sprint.startDate,
      endDate: new Date(end),
      items: items.map((i) => ({
        ...i,
        createdAt: new Date(Math.min(i.createdAt.getTime(), start)),
      })),
    })
  }

  return { sprints, teamCompletions }
}

/**
 * Learn how a project's team really delivers, from its own completed sprints.
 */
export async function learnProjectCalibration(
  projectId: string,
  asOf: Date,
): Promise<SelfCalibration | null> {
  const { sprints, teamCompletions } = await loadCompletedSprintsForBacktest(projectId, asOf)
  if (sprints.length < 2) return null

  const points = []
  for (const sprint of sprints) {
    const start = sprint.startDate.getTime()
    const end = sprint.endDate.getTime()
    points.push(
      ...backtestMilestone({
        label: sprint.id,
        milestoneItems: sprint.items,
        teamCompletions,
        checkpoints: [0.1, 0.25, 0.4, 0.55, 0.7].map((f) => new Date(start + f * (end - start))),
        runs: 2000,
      }),
    )
  }
  return learnSelfCalibration(points)
}
