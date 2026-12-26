import 'server-only'
import { db } from '@/lib/db'

/**
 * Closing the learning loop for recommendations.
 *
 * 1. loadRecommendationHistory: what managers decided, plus whether accepted
 *    advice actually helped — the evidence Thompson Sampling learns from.
 * 2. measureRecommendationOutcomes: after enough time has passed, check each
 *    accepted recommendation against what really happened and record it.
 */

export interface RecommendationHistoryRecord {
  type: string
  accepted: boolean
  helped: boolean | null
}

export async function loadRecommendationHistory(projectId: string, limit = 500): Promise<RecommendationHistoryRecord[]> {
  const decided = await db.recommendation.findMany({
    where: { snapshot: { projectId }, status: { in: ['ACCEPTED', 'REJECTED', 'MODIFIED'] } },
    select: {
      type: true,
      status: true,
      outcomes: { select: { taskCompletedOnTime: true }, orderBy: { measuredAt: 'desc' }, take: 1 },
    },
    orderBy: { decidedAt: 'desc' },
    take: limit,
  })
  return decided.map((r) => ({
    type: r.type,
    accepted: r.status !== 'REJECTED',
    helped: r.outcomes[0]?.taskCompletedOnTime ?? null,
  }))
}

const MEASURE_AFTER_DAYS = 7
const GIVE_UP_AFTER_DAYS = 45
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * For accepted task-level recommendations without a measured outcome:
 * - helped  = the task was finished by its due date (or within 14 days of the decision when it had none)
 * - not helped = that deadline passed without completion
 * Tasks still in progress before the deadline are left for a later run.
 */
export async function measureRecommendationOutcomes(projectId: string, now = new Date()): Promise<number> {
  const pending = await db.recommendation.findMany({
    where: {
      snapshot: { projectId },
      status: { in: ['ACCEPTED', 'MODIFIED'] },
      decidedAt: { lte: new Date(now.getTime() - MEASURE_AFTER_DAYS * DAY_MS), gte: new Date(now.getTime() - GIVE_UP_AFTER_DAYS * DAY_MS) },
      outcomes: { none: {} },
    },
    select: { id: true, actionPayload: true, modifiedAction: true, decidedAt: true },
    take: 200,
  })

  let measured = 0
  for (const rec of pending) {
    const action = (rec.modifiedAction ?? rec.actionPayload) as { taskId?: string } | null
    if (!action?.taskId) continue
    const task = await db.issue.findUnique({
      where: { id: action.taskId },
      select: { status: true, completedAt: true, dueDate: true },
    })
    if (!task) continue
    const deadline = task.dueDate ?? new Date((rec.decidedAt ?? now).getTime() + 14 * DAY_MS)
    let helped: boolean | null = null
    if (task.completedAt && task.completedAt <= deadline) helped = true
    else if (now > deadline) helped = false
    if (helped === null) continue

    await db.recommendationOutcome.create({
      data: {
        recommendationId: rec.id,
        taskCompletedOnTime: helped,
        actualDeliveryChange: task.completedAt ? (deadline.getTime() - task.completedAt.getTime()) / DAY_MS : null,
        notes: helped ? 'Task finished by its deadline after the change.' : 'Deadline passed without completion.',
        measuredAt: now,
      },
    })
    measured++
  }
  return measured
}
