'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { catchRequests, type CatchCounts } from '@/lib/work/catch'
import { runAndPersistCheck } from '@/lib/work/check'
import {
  draftClose,
  sendClose,
  type CloseChoices,
  type CloseDraft,
  type CloseResult,
} from '@/lib/work/close'
import { suggestTests, type SuggestedTest } from '@/lib/work/tests'
import type { CheckEvidence, CheckResult, Criterion, Decision } from '@/lib/work/types'

export interface WorkListItem {
  id: string
  title: string
  ask: string
  requesterName: string
  requesterAddress: string
  kind: string
  status: string
  dueAt: string | null
  jiraKey: string | null
  doneCount: number
  totalCount: number
  providers: string[]
  updatedAt: string
}

export interface WorkBriefDetail {
  id: string
  title: string
  ask: string
  requesterName: string
  requesterAddress: string
  kind: string
  status: string
  dueAt: string | null
  criteria: Criterion[]
  decisions: Decision[]
  repoFullName: string | null
  branch: string | null
  prUrl: string | null
  jiraKey: string | null
  issueId: string | null
  lastCheckedAt: string | null
  createdAt: string
  updatedAt: string
  sources: {
    id: string
    provider: string
    externalId: string
    threadRef: string
    author: string
    authorAddress: string
    sentAt: string
    excerpt: string
    url: string | null
  }[]
  events: {
    id: string
    type: string
    detail: Record<string, unknown>
    createdAt: string
  }[]
}

function parseCriteria(raw: unknown): Criterion[] {
  return Array.isArray(raw) ? (raw as Criterion[]) : []
}

function parseDecisions(raw: unknown): Decision[] {
  return Array.isArray(raw) ? (raw as Decision[]) : []
}

export async function listWork(filter: 'open' | 'done' = 'open'): Promise<WorkListItem[]> {
  const { userId } = await auth()
  if (!userId) return []

  const where =
    filter === 'done'
      ? { userId, status: 'done' }
      : { userId, status: { notIn: ['done', 'dismissed'] } }

  const rows = await db.workItem.findMany({
    where,
    include: {
      sources: { select: { provider: true } },
    },
    orderBy: [{ dueAt: 'asc' }, { updatedAt: 'desc' }],
  })

  return rows.map((row) => {
    const criteria = parseCriteria(row.criteria)
    const doneCount = criteria.filter((c) => c.status === 'met').length
    const providers = Array.from(new Set(row.sources.map((s) => s.provider)))
    return {
      id: row.id,
      title: row.title,
      ask: row.ask,
      requesterName: row.requesterName,
      requesterAddress: row.requesterAddress,
      kind: row.kind,
      status: row.status,
      dueAt: row.dueAt ? row.dueAt.toISOString() : null,
      jiraKey: row.jiraKey,
      doneCount,
      totalCount: criteria.length,
      providers,
      updatedAt: row.updatedAt.toISOString(),
    }
  })
}

export async function getWork(id: string): Promise<WorkBriefDetail | null> {
  const { userId } = await auth()
  if (!userId) return null

  const row = await db.workItem.findFirst({
    where: { id, userId },
    include: {
      sources: { orderBy: { sentAt: 'asc' } },
      events: { orderBy: { createdAt: 'desc' } },
    },
  })

  if (!row) return null

  return {
    id: row.id,
    title: row.title,
    ask: row.ask,
    requesterName: row.requesterName,
    requesterAddress: row.requesterAddress,
    kind: row.kind,
    status: row.status,
    dueAt: row.dueAt ? row.dueAt.toISOString() : null,
    criteria: parseCriteria(row.criteria),
    decisions: parseDecisions(row.decisions),
    repoFullName: row.repoFullName,
    branch: row.branch,
    prUrl: row.prUrl,
    jiraKey: row.jiraKey,
    issueId: row.issueId,
    lastCheckedAt: row.lastCheckedAt ? row.lastCheckedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    sources: row.sources.map((s) => ({
      id: s.id,
      provider: s.provider,
      externalId: s.externalId,
      threadRef: s.threadRef,
      author: s.author,
      authorAddress: s.authorAddress,
      sentAt: s.sentAt.toISOString(),
      excerpt: s.excerpt,
      url: s.url,
    })),
    events: row.events.map((e) => ({
      id: e.id,
      type: e.type,
      detail: (e.detail && typeof e.detail === 'object' ? e.detail : {}) as Record<string, unknown>,
      createdAt: e.createdAt.toISOString(),
    })),
  }
}

export async function dismissWork(id: string): Promise<{ ok: boolean }> {
  const { userId } = await auth()
  if (!userId) return { ok: false }

  const existing = await db.workItem.findFirst({
    where: { id, userId },
    select: { id: true },
  })
  if (!existing) return { ok: false }

  await db.workItem.update({
    where: { id },
    data: {
      status: 'dismissed',
      events: {
        create: {
          type: 'dismissed',
          detail: {},
        },
      },
    },
  })

  revalidatePath('/work')
  revalidatePath(`/work/${id}`)
  return { ok: true }
}

export async function catchNow(): Promise<CatchCounts> {
  const { userId } = await auth()
  if (!userId) throw new Error('Unauthorized')

  const counts = await catchRequests(userId)
  revalidatePath('/work')
  return counts
}

export async function hasActiveEditorToken(): Promise<boolean> {
  const { userId } = await auth()
  if (!userId) return false
  const count = await db.personalAccessToken.count({
    where: { userId, revokedAt: null },
  })
  return count > 0
}

export async function checkWorkAction(
  id: string,
  evidence: CheckEvidence,
): Promise<CheckResult> {
  const { userId } = await auth()
  if (!userId) throw new Error('Unauthorized')

  const result = await runAndPersistCheck(userId, id, evidence)
  if (!result) throw new Error('Work item not found')

  revalidatePath('/work')
  revalidatePath(`/work/${id}`)
  return result
}

export async function suggestTestsAction(
  id: string,
  language = 'typescript',
): Promise<SuggestedTest[]> {
  const { userId } = await auth()
  if (!userId) throw new Error('Unauthorized')

  const item = await db.workItem.findFirst({
    where: { id, userId },
    select: { id: true, title: true, criteria: true },
  })
  if (!item) throw new Error('Work item not found')

  const criteria = parseCriteria(item.criteria)
  const tests = await suggestTests({ title: item.title, criteria }, language)

  await db.workItemEvent.create({
    data: {
      workItemId: item.id,
      type: 'tests_suggested',
      detail: { language, count: tests.length },
    },
  })

  revalidatePath(`/work/${id}`)
  return tests
}

export async function draftCloseAction(id: string): Promise<CloseDraft> {
  const { userId } = await auth()
  if (!userId) throw new Error('Unauthorized')
  return draftClose(userId, id)
}

export async function sendCloseAction(
  id: string,
  choices: CloseChoices,
): Promise<CloseResult> {
  const { userId } = await auth()
  if (!userId) throw new Error('Unauthorized')
  const result = await sendClose(userId, id, choices)
  revalidatePath('/work')
  revalidatePath(`/work/${id}`)
  return result
}
