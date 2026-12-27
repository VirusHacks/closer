'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { DepartmentRole } from '@prisma/client'
import { AccessError, requireProjectAccess, type ProjectAccess } from '@/lib/auth/project-access'
import {
  approveAndApplyDecision,
  getLatestEventByType,
  getNetworkSnapshot,
  getRoleFeedEvents,
  rejectNetworkDecision,
  runChain,
  undoAppliedDecision,
  type NetworkSnapshot,
  type StoredNetworkEvent,
} from '@/lib/network'
import { inngest } from '@/lib/inngest/client'

type ActionResult<T> = ({ success: true } & T) | { success: false; error: string }

const ProjectIdSchema = z.string().min(1, 'Project ID is required')
const DecisionIdSchema = z.string().min(1, 'Decision ID is required')
const NoteSchema = z.string().max(500).optional()
const DepartmentRoleSchema = z.enum([
  'DEVELOPER',
  'QA_TESTER',
  'FINANCE',
  'SALES',
  'EXECUTIVE',
  'PROJECT_MANAGER',
])

function fail(error: unknown, where: string): { success: false; error: string } {
  if (error instanceof AccessError) {
    return { success: false, error: error.message }
  }
  if (error instanceof z.ZodError) {
    return { success: false, error: error.issues[0]?.message ?? 'Invalid input' }
  }
  console.error(`[${where}]`, error)
  return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
}

function assertCanWriteNetwork(access: ProjectAccess): void {
  const allowed =
    access.role === 'OWNER' ||
    access.role === 'ADMIN' ||
    access.departmentRole === 'PROJECT_MANAGER'
  if (!allowed) {
    throw new AccessError(
      'Only a Project Manager, Admin, or Owner can run network checks or act on decisions',
      'FORBIDDEN'
    )
  }
}

function revalidateProjectRolePages(projectId: string): void {
  revalidatePath(`/projects/${projectId}/project-manager`)
  revalidatePath(`/projects/${projectId}/project-manager/plan`)
  revalidatePath(`/projects/${projectId}/project-manager/network`)
  revalidatePath(`/projects/${projectId}/project-manager/delivery-engine`)
  revalidatePath(`/projects/${projectId}/developer`)
  revalidatePath(`/projects/${projectId}/qa-tester`)
  revalidatePath(`/projects/${projectId}/finance`)
  revalidatePath(`/projects/${projectId}/sales`)
  revalidatePath(`/projects/${projectId}/executives`)
}

export async function getNetworkSnapshotAction(
  projectId: string,
  chainId?: string
): Promise<ActionResult<{ snapshot: NetworkSnapshot; canAct: boolean }>> {
  try {
    const pid = ProjectIdSchema.parse(projectId)
    const access = await requireProjectAccess(pid)
    const snapshot = await getNetworkSnapshot(pid, chainId)
    const canAct =
      access.role === 'OWNER' ||
      access.role === 'ADMIN' ||
      access.departmentRole === 'PROJECT_MANAGER'
    return { success: true, snapshot, canAct }
  } catch (error) {
    return fail(error, 'getNetworkSnapshotAction')
  }
}

export async function runNetworkCheckAction(
  projectId: string,
  options?: { bypassDebounce?: boolean }
): Promise<
  ActionResult<{
    chainId: string
    skipped: boolean
    skipReason?: string
    durationMs: number
    snapshot: NetworkSnapshot
  }>
> {
  try {
    const pid = ProjectIdSchema.parse(projectId)
    const access = await requireProjectAccess(pid)
    assertCanWriteNetwork(access)

    // Execute directly so local dev and the demo work without Inngest dev server.
    const result = await runChain(pid, {
      trigger: 'manual',
      actorId: access.userId,
      bypassDebounce: Boolean(options?.bypassDebounce),
    })

    // Best-effort notify Inngest if configured (never fails the request if offline)
    if (process.env.INNGEST_EVENT_KEY) {
      inngest
        .send({
          name: 'network/check.requested',
          data: { projectId: pid, trigger: 'manual', actorId: access.userId },
        })
        .catch(() => {})
    }

    const snapshot = await getNetworkSnapshot(pid, result.chainId)
    revalidateProjectRolePages(pid)

    return {
      success: true,
      chainId: result.chainId,
      skipped: result.skipped,
      skipReason: result.skipReason,
      durationMs: result.durationMs,
      snapshot,
    }
  } catch (error) {
    return fail(error, 'runNetworkCheckAction')
  }
}

export async function approveDecisionAction(
  projectId: string,
  decisionId: string,
  note?: string
): Promise<
  ActionResult<{
    snapshot: NetworkSnapshot
    followUpChainId: string | null
    workSummary: string | null
    onTimeAfter: number | null
  }>
> {
  try {
    const pid = ProjectIdSchema.parse(projectId)
    const did = DecisionIdSchema.parse(decisionId)
    const cleanNote = NoteSchema.parse(note)

    const access = await requireProjectAccess(pid)
    assertCanWriteNetwork(access)

    const result = await approveAndApplyDecision(pid, did, access.userId, cleanNote)
    const targetChainId = result.followUpChain?.chainId ?? result.actionEvents[0]?.chainId
    const snapshot = await getNetworkSnapshot(pid, targetChainId)
    revalidateProjectRolePages(pid)

    const workEvent = result.actionEvents.find((e) => e.type === 'WORK_CHANGED')
    const workSummary = workEvent ? (workEvent.payload as { summary?: string }).summary ?? null : null
    const followUpForecast = result.followUpChain?.events.find((e) => e.type === 'FORECAST_UPDATED')
    const onTimeAfter = followUpForecast
      ? (followUpForecast.payload as { onTimeProbability?: number | null }).onTimeProbability ?? null
      : null

    return {
      success: true,
      snapshot,
      followUpChainId: result.followUpChain?.chainId ?? null,
      workSummary,
      onTimeAfter,
    }
  } catch (error) {
    return fail(error, 'approveDecisionAction')
  }
}

export async function rejectDecisionAction(
  projectId: string,
  decisionId: string,
  note?: string
): Promise<ActionResult<{ snapshot: NetworkSnapshot }>> {
  try {
    const pid = ProjectIdSchema.parse(projectId)
    const did = DecisionIdSchema.parse(decisionId)
    const cleanNote = NoteSchema.parse(note)

    const access = await requireProjectAccess(pid)
    assertCanWriteNetwork(access)

    await rejectNetworkDecision(pid, did, access.userId, cleanNote)
    const snapshot = await getNetworkSnapshot(pid)
    revalidateProjectRolePages(pid)

    return { success: true, snapshot }
  } catch (error) {
    return fail(error, 'rejectDecisionAction')
  }
}

export async function undoDecisionAction(
  projectId: string,
  decisionId: string
): Promise<ActionResult<{ snapshot: NetworkSnapshot; followUpChainId: string | null }>> {
  try {
    const pid = ProjectIdSchema.parse(projectId)
    const did = DecisionIdSchema.parse(decisionId)

    const access = await requireProjectAccess(pid)
    assertCanWriteNetwork(access)

    const result = await undoAppliedDecision(pid, did, access.userId)
    const targetChainId = result.followUpChain?.chainId ?? result.actionEvents[0]?.chainId
    const snapshot = await getNetworkSnapshot(pid, targetChainId)
    revalidateProjectRolePages(pid)

    return {
      success: true,
      snapshot,
      followUpChainId: result.followUpChain?.chainId ?? null,
    }
  } catch (error) {
    return fail(error, 'undoDecisionAction')
  }
}

export async function getRoleFeedAction(
  projectId: string,
  role: DepartmentRole,
  limit = 10
): Promise<
  ActionResult<{
    events: StoredNetworkEvent[]
    currentUserId: string
    latestStatus: StoredNetworkEvent<'STATUS_PUBLISHED'> | null
    latestCost: StoredNetworkEvent<'COST_ASSESSED'> | null
    latestCommitment: StoredNetworkEvent<'COMMITMENT_ASSESSED'> | null
    latestWorkChanged: StoredNetworkEvent<'WORK_CHANGED'> | null
  }>
> {
  try {
    const pid = ProjectIdSchema.parse(projectId)
    const parsedRole = DepartmentRoleSchema.parse(role)
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 50)
    const access = await requireProjectAccess(pid)

    const [events, latestStatus, latestCost, latestCommitment, latestWorkChanged] =
      await Promise.all([
        getRoleFeedEvents(pid, parsedRole, safeLimit),
        getLatestEventByType(pid, 'STATUS_PUBLISHED'),
        getLatestEventByType(pid, 'COST_ASSESSED'),
        getLatestEventByType(pid, 'COMMITMENT_ASSESSED'),
        getLatestEventByType(pid, 'WORK_CHANGED'),
      ])

    return {
      success: true,
      events,
      currentUserId: access.userId,
      latestStatus,
      latestCost,
      latestCommitment,
      latestWorkChanged,
    }
  } catch (error) {
    return fail(error, 'getRoleFeedAction')
  }
}

/** Plain-language explanation of the arbiter's pick (AI-phrased, numbers checked; deterministic fallback). */
export async function explainRecommendationAction(
  projectId: string
): Promise<ActionResult<{ explanation: import('@/lib/network/explain').Explanation }>> {
  try {
    const pid = ProjectIdSchema.parse(projectId)
    await requireProjectAccess(pid)
    const snapshot = await getNetworkSnapshot(pid)
    const { explainRecommendation } = await import('@/lib/network/explain')
    const explanation = await explainRecommendation(snapshot.negotiationEvents, pid)
    if (!explanation) return { success: false, error: 'No recommendation to explain yet. Run a check first.' }
    return { success: true, explanation }
  } catch (error) {
    return fail(error, 'explainRecommendationAction')
  }
}
