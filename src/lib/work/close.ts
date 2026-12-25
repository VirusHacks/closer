import { google } from 'googleapis'
import { db } from '@/lib/db'
import { generateTextSafe } from '@/lib/llm'
import { withStatusChangeContext } from '@/lib/issue-status/transitions'
import { clientForConnection } from '@/lib/integrations/jira/sync'
import { googleAuthFor } from '@/lib/workflow/live-steps'
import { serializeBrief } from './serialize'
import { openPullRequest, prBody } from './send/github'
import { replyInGmailThread } from './send/gmail'
import { replyInSlackThread } from './send/slack'

export type StepDraft<T> = { ready: true; draft: T } | { ready: false; reason: string }

export interface CloseDraft {
  pr: StepDraft<{
    repoFullName: string
    head: string
    title: string
    body: string
  }>
  jira: StepDraft<{
    key: string
    toStatus: 'In Review'
    comment: string
  }>
  reply: StepDraft<{
    provider: 'gmail' | 'slack'
    to: string
    body: string
    threadRef: string
  }>
}

export interface CloseChoices {
  confirm: true
  pr?: boolean
  jira?: boolean
  reply?: boolean
  prTitle?: string
  prBody?: string
  replyBody?: string
}

export interface CloseResult {
  pr?: { ok: boolean; url?: string; error?: string }
  jira?: { ok: boolean; error?: string }
  reply?: { ok: boolean; error?: string }
}

export interface CloseDeps {
  generateText?: typeof generateTextSafe
  openPullRequest?: typeof openPullRequest
  jiraClientForConnection?: typeof clientForConnection
  replyInGmailThread?: typeof replyInGmailThread
  replyInSlackThread?: typeof replyInSlackThread
}

export class WorkItemNotFoundError extends Error {
  constructor() {
    super('Work item not found')
    this.name = 'WorkItemNotFoundError'
  }
}

function cleanPlain(s: string): string {
  return s.replace(/\*\*/g, '').trim()
}

export function substitutePrLink(text: string, prUrl: string | null): string {
  if (prUrl) {
    return text.replace(/\{PR_LINK\}/g, prUrl)
  }
  // Remove sentences containing {PR_LINK} when no PR was opened
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !sentence.includes('{PR_LINK}'))
    .join(' ')
    .replace(/\{PR_LINK\}/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

async function resolveJiraConnection(
  userId: string,
  jiraKey: string | null,
  issueId: string | null,
) {
  if (!jiraKey) return null

  if (issueId) {
    const issue = await db.issue.findUnique({
      where: { id: issueId },
      include: { project: { include: { jiraConnection: true } } },
    })
    if (issue?.project?.jiraConnection) {
      return { connection: issue.project.jiraConnection, issueId: issue.id }
    }
  }

  const projectKey = jiraKey.split('-')[0]
  if (projectKey) {
    const conn = await db.jiraConnection.findFirst({
      where: {
        jiraProjectKey: projectKey,
        project: {
          OR: [
            { ownerId: userId },
            { members: { some: { userId } } },
          ],
        },
      },
    })
    if (conn) return { connection: conn, issueId }
  }

  return null
}

function pickReplySource(
  sources: {
    provider: string
    externalId: string
    threadRef: string
    author: string
    authorAddress: string
    sentAt: Date
    excerpt: string
  }[],
) {
  const candidates = sources
    .filter((s) => s.provider === 'gmail' || s.provider === 'slack')
    .sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())
  return candidates[0] ?? null
}

async function draftReplyText(
  requesterName: string,
  title: string,
  ask: string,
  hasPr: boolean,
  deps?: CloseDeps,
): Promise<string> {
  const fallback = hasPr
    ? `Hi ${requesterName}, this is done and ready for review. Here is the PR: {PR_LINK}`
    : `Hi ${requesterName}, this is done and ready for your review.`

  const generate = deps?.generateText ?? generateTextSafe
  try {
    const res = await generate({
      task: 'fast',
      system: [
        'Draft a short, friendly, plain-text reply to the requester letting them know their request is done.',
        'Maximum 80 words. Plain text only, never use markdown asterisks (**).',
        hasPr
          ? 'Include the exact literal placeholder {PR_LINK} where the pull request link should go.'
          : 'Do not include any placeholder links.',
      ].join(' '),
      prompt: `Requester: ${requesterName}\nBrief title: ${title}\nThe ask: ${ask}`,
      maxTokens: 250,
      timeoutMs: 30000,
    })
    const cleaned = cleanPlain(res.text)
    if (!cleaned) return fallback
    if (hasPr && !cleaned.includes('{PR_LINK}')) {
      return `${cleaned} PR: {PR_LINK}`
    }
    return cleaned
  } catch {
    return fallback
  }
}

export async function draftClose(
  userId: string,
  itemId: string,
  deps?: CloseDeps,
): Promise<CloseDraft> {
  const item = await db.workItem.findFirst({
    where: { id: itemId, userId },
    include: { sources: { orderBy: { sentAt: 'asc' } } },
  })
  if (!item) throw new WorkItemNotFoundError()

  const brief = serializeBrief(item)

  // 1. PR draft
  const pr: CloseDraft['pr'] =
    item.repoFullName && item.branch
      ? {
          ready: true,
          draft: {
            repoFullName: item.repoFullName,
            head: item.branch,
            title: item.jiraKey ? `${item.jiraKey}: ${item.title}` : item.title,
            body: prBody(brief),
          },
        }
      : {
          ready: false,
          reason: 'No repository or branch on this item',
        }

  // 2. Jira draft
  let jira: CloseDraft['jira']
  if (!item.jiraKey) {
    jira = { ready: false, reason: 'Jira is not connected for this ticket' }
  } else {
    const resolved = await resolveJiraConnection(userId, item.jiraKey, item.issueId)
    if (!resolved) {
      jira = { ready: false, reason: 'Jira is not connected for this ticket' }
    } else if (!resolved.connection.writeBack) {
      jira = { ready: false, reason: 'Jira write-back is off for this connection' }
    } else {
      jira = {
        ready: true,
        draft: {
          key: item.jiraKey,
          toStatus: 'In Review',
          comment:
            pr.ready || item.prUrl
              ? `Ready for review. Pull request: {PR_LINK}`
              : `Ready for review.`,
        },
      }
    }
  }

  // 3. Reply draft (most recent non-Jira source)
  const replySource = pickReplySource(item.sources)
  let reply: CloseDraft['reply']
  if (!replySource) {
    reply = { ready: false, reason: 'No message to reply to' }
  } else {
    const body = await draftReplyText(
      item.requesterName,
      item.title,
      item.ask,
      Boolean(pr.ready || item.prUrl),
      deps,
    )
    reply = {
      ready: true,
      draft: {
        provider: replySource.provider as 'gmail' | 'slack',
        to: replySource.authorAddress || item.requesterAddress || replySource.author,
        body,
        threadRef: replySource.threadRef,
      },
    }
  }

  // Remember exactly what was shown, so a later confirm sends these words and not a fresh draft
  await db.workItemEvent.create({
    data: {
      workItemId: item.id,
      type: 'drafted',
      detail: {
        prTitle: pr.ready ? pr.draft.title : null,
        prBody: pr.ready ? pr.draft.body : null,
        replyBody: reply.ready ? reply.draft.body : null,
      },
    },
  })

  return { pr, jira, reply }
}

export async function sendClose(
  userId: string,
  itemId: string,
  choices: CloseChoices,
  deps?: CloseDeps,
): Promise<CloseResult> {
  // Product Rule #1: Nothing is sent without explicit confirm: true.
  if (!choices || choices.confirm !== true) {
    throw new Error('confirm must be true')
  }

  const item = await db.workItem.findFirst({
    where: { id: itemId, userId },
    include: { sources: { orderBy: { sentAt: 'asc' } } },
  })
  if (!item) throw new WorkItemNotFoundError()

  const brief = serializeBrief(item)
  const result: CloseResult = {}
  let prUrl: string | null = item.prUrl
  // Texts from the last draft the person saw; used when the confirm call carries no edits
  const lastDraft = await db.workItemEvent.findFirst({
    where: { workItemId: item.id, type: 'drafted' },
    orderBy: { createdAt: 'desc' },
  })
  const shown = (lastDraft?.detail ?? {}) as { prTitle?: string | null; prBody?: string | null; replyBody?: string | null }

  // Step 1: GitHub PR
  if (choices.pr) {
    try {
      if (!item.repoFullName || !item.branch) {
        throw new Error('No repository or branch on this item')
      }
      const openPrFn = deps?.openPullRequest ?? openPullRequest
      const opened = await openPrFn(userId, {
        repoFullName: item.repoFullName,
        head: item.branch,
        title:
          choices.prTitle?.trim() ||
          shown.prTitle?.trim() ||
          (item.jiraKey ? `${item.jiraKey}: ${item.title}` : item.title),
        body: choices.prBody?.trim() || shown.prBody?.trim() || prBody(brief),
      })
      prUrl = opened.url
      await db.workItem.update({
        where: { id: item.id },
        data: {
          prUrl: opened.url,
          events: {
            create: {
              type: 'pr_opened',
              detail: { url: opened.url, number: opened.number },
            },
          },
        },
      })
      result.pr = { ok: true, url: opened.url }
    } catch (err) {
      result.pr = {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to open pull request',
      }
    }
  }

  // Step 2: Jira transition + comment
  if (choices.jira) {
    try {
      if (!item.jiraKey) {
        throw new Error('Jira is not connected for this ticket')
      }
      const resolved = await resolveJiraConnection(userId, item.jiraKey, item.issueId)
      if (!resolved) {
        throw new Error('Jira is not connected for this ticket')
      }
      if (!resolved.connection.writeBack) {
        throw new Error('Jira write-back is off for this connection')
      }

      const buildClient = deps?.jiraClientForConnection ?? clientForConnection
      const client = buildClient(resolved.connection)
      await client.transitionTo(item.jiraKey, 'In Review')
      const comment = substitutePrLink(
        prUrl ? `Ready for review. Pull request: {PR_LINK}` : `Ready for review.`,
        prUrl,
      )
      await client.addComment(item.jiraKey, comment)

      const targetIssueId = resolved.issueId ?? item.issueId
      if (targetIssueId) {
        await withStatusChangeContext({ source: 'APP', actorId: userId }, async () => {
          await db.issue.update({
            where: { id: targetIssueId },
            data: { status: 'IN_REVIEW' },
          })
        })
      }

      await db.workItemEvent.create({
        data: {
          workItemId: item.id,
          type: 'jira_moved',
          detail: { key: item.jiraKey, toStatus: 'In Review', prUrl },
        },
      })
      result.jira = { ok: true }
    } catch (err) {
      result.jira = {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to update Jira',
      }
    }
  }

  // Step 3: Threaded reply (Gmail or Slack)
  if (choices.reply) {
    try {
      const replySource = pickReplySource(item.sources)
      if (!replySource) {
        throw new Error('No message to reply to')
      }
      const rawBody =
        choices.replyBody?.trim() ||
        shown.replyBody?.trim() ||
        `Hi ${item.requesterName}, this is done and ready for review.${prUrl ? ' {PR_LINK}' : ''}`
      const finalBody = cleanPlain(substitutePrLink(rawBody, prUrl))

      if (replySource.provider === 'slack') {
        const [channel, threadTs] = replySource.threadRef.split(':')
        if (!channel || !threadTs) {
          throw new Error('Invalid Slack thread reference')
        }
        const sendSlack = deps?.replyInSlackThread ?? replyInSlackThread
        await sendSlack(userId, { channel, threadTs, text: finalBody })
      } else {
        const sendGmail = deps?.replyInGmailThread ?? replyInGmailThread
        let subject = item.title
        let inReplyTo = ''
        let references: string | undefined

        // If using real Gmail, fetch original message headers for proper threading
        if (!deps?.replyInGmailThread && replySource.externalId) {
          try {
            const auth = await googleAuthFor(userId)
            const gmail = google.gmail({ version: 'v1', auth })
            const orig = await gmail.users.messages.get({
              userId: 'me',
              id: replySource.externalId,
              format: 'metadata',
              metadataHeaders: ['Subject', 'Message-ID', 'References'],
            })
            const hdrs = orig.data.payload?.headers ?? []
            const findH = (n: string) =>
              hdrs.find((h) => h.name?.toLowerCase() === n)?.value ?? ''
            if (findH('subject')) subject = findH('subject')
            if (findH('message-id')) inReplyTo = findH('message-id')
            if (findH('references')) references = findH('references')
          } catch {
            // Fall back to threadId + item title
          }
        }

        await sendGmail(userId, {
          threadId: replySource.threadRef,
          to: replySource.authorAddress || item.requesterAddress,
          subject,
          body: finalBody,
          inReplyTo,
          references,
        })
      }

      await db.workItemEvent.create({
        data: {
          workItemId: item.id,
          type: 'replied',
          detail: {
            provider: replySource.provider,
            to: replySource.authorAddress || replySource.author,
          },
        },
      })
      result.reply = { ok: true }
    } catch (err) {
      result.reply = {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to send reply',
      }
    }
  }

  // Mark done only when every chosen step succeeded
  const outcomes = [result.pr, result.jira, result.reply].filter(
    (r): r is NonNullable<typeof r> => r !== undefined,
  )
  if (outcomes.length > 0 && outcomes.every((o) => o.ok)) {
    await db.workItem.update({
      where: { id: item.id },
      data: { status: 'done' },
    })
  }

  return result
}
