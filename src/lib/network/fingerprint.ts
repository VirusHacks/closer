import 'server-only'
import { db } from '@/lib/db'
import { loadProjectSignals } from '@/lib/forecast/project-data'
import { NEXT_RELEASE_SPRINT_NAME } from './constants'
import { computeInputsHash } from './events'

export interface ProjectInputsFingerprint {
  remainingItems: number
  weeklyThroughput: number[]
  targetDate: string | null
  budget: number | null
  contractValue: number | null
  weeklyRunRate: number
  commitments: Array<{ id: string; date: string; status: string }>
  openIssueIds: string[]
  reviewedDecisions: number
}

/**
 * Exact hash calculation shared by runChain, staleness checks, and approval guards.
 * Do not alter field names or ordering without migrating existing stored hashes.
 */
export function hashInputsFingerprint(fingerprint: ProjectInputsFingerprint): string {
  return computeInputsHash(fingerprint)
}

export async function loadInputsFingerprint(
  projectId: string,
  options: { asOf?: Date } = {},
): Promise<{ inputsHash: string; fingerprint: ProjectInputsFingerprint }> {
  const [signals, openIssuesRaw, commitmentsRaw, reviewedCount] = await Promise.all([
    loadProjectSignals(projectId, { type: 'PROJECT' }, { asOf: options.asOf }),
    db.issue.findMany({
      where: {
        projectId,
        status: { not: 'DONE' },
        isArchived: false,
        NOT: {
          sprint: {
            is: {
              status: 'PLANNED',
              name: NEXT_RELEASE_SPRINT_NAME,
            },
          },
        },
      },
      select: { id: true },
    }),
    db.deliveryCommitment.findMany({
      where: {
        projectId,
        status: { in: ['PENDING', 'ON_TRACK', 'AT_RISK', 'DELAYED'] },
      },
      orderBy: { committedDate: 'asc' },
      select: { id: true, committedDate: true, status: true },
    }),
    db.agentDecision.count({
      where: {
        projectId,
        status: { in: ['APPROVED_BY_HUMAN', 'REJECTED_BY_HUMAN'] },
        relatedThreadId: { startsWith: 'network:' },
      },
    }),
  ])

  const fingerprint: ProjectInputsFingerprint = {
    remainingItems: signals.remainingItems,
    weeklyThroughput: signals.weeklyThroughput,
    targetDate: signals.targetDate ? signals.targetDate.toISOString() : null,
    budget: signals.economics.budget ?? null,
    contractValue: signals.economics.contractValue ?? null,
    weeklyRunRate: Math.round(signals.economics.weeklyTeamCost * 100) / 100,
    commitments: commitmentsRaw.map((c) => ({
      id: c.id,
      date: c.committedDate.toISOString(),
      status: c.status,
    })),
    openIssueIds: openIssuesRaw.map((i) => i.id).sort(),
    reviewedDecisions: reviewedCount,
  }

  return {
    inputsHash: hashInputsFingerprint(fingerprint),
    fingerprint,
  }
}
