import { db } from '@/lib/db'
import type { IncomingMessage } from '../types'

export interface IssueLike {
  id: string
  title: string
  description: string | null
  externalSource: string | null
  externalKey: string | null
  externalUrl: string | null
  updatedAt: Date
  createdAt: Date
  reporter?: {
    name: string | null
    email: string
  } | null
}

export function issueToIncoming(issue: IssueLike): IncomingMessage {
  const key = issue.externalKey ?? issue.id
  const text = [issue.title, issue.description ?? '']
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 4000)

  const author = issue.reporter?.name?.trim() || issue.reporter?.email || 'Jira'
  const authorAddress = issue.reporter?.email?.toLowerCase() || ''

  return {
    provider: 'jira',
    externalId: key,
    threadRef: key,
    author,
    authorAddress,
    sentAt: issue.updatedAt ?? issue.createdAt,
    subject: issue.title,
    text,
    url: issue.externalUrl ?? undefined,
    fromMe: false,
  }
}

export async function collectJira(userId: string, since: Date): Promise<IncomingMessage[]> {
  const issues = await db.issue.findMany({
    where: {
      assigneeId: userId,
      externalSource: 'jira',
      isArchived: false,
      status: { not: 'DONE' },
      updatedAt: { gte: since },
    },
    include: {
      reporter: { select: { name: true, email: true } },
    },
    orderBy: { updatedAt: 'desc' },
    take: 50,
  })

  return issues.map((issue) => issueToIncoming(issue))
}
