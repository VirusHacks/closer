import { google, type gmail_v1 } from 'googleapis'
import { googleAuthFor } from '@/lib/workflow/live-steps'

export interface ReplyMimeParams {
  to: string
  from: string
  subject: string
  body: string
  inReplyTo: string
  references?: string
}

function formatSubject(subject: string): string {
  const trimmed = subject.trim()
  const withRe = /^re:/i.test(trimmed) ? trimmed : `Re: ${trimmed}`
  // Use RFC 2047 UTF-8 encoded-word when subject contains non-ASCII characters
  if (/[^\x20-\x7E]/.test(withRe)) {
    return `=?UTF-8?B?${Buffer.from(withRe, 'utf8').toString('base64')}?=`
  }
  return withRe
}

export function buildReplyMime(p: ReplyMimeParams): string {
  const refs = p.references
    ? p.references.includes(p.inReplyTo)
      ? p.references.trim()
      : `${p.references.trim()} ${p.inReplyTo.trim()}`
    : p.inReplyTo.trim()

  const lines: string[] = [
    `From: ${p.from}`,
    `To: ${p.to}`,
    `Subject: ${formatSubject(p.subject)}`,
    ...(p.inReplyTo ? [`In-Reply-To: ${p.inReplyTo.trim()}`] : []),
    ...(refs ? [`References: ${refs}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    p.body,
  ]

  return Buffer.from(lines.join('\r\n'), 'utf8').toString('base64url')
}

export interface ReplyGmailParams {
  threadId: string
  to: string
  subject: string
  body: string
  inReplyTo: string
  references?: string
}

export interface ReplyGmailDeps {
  gmail?: gmail_v1.Gmail
  fromAddress?: string
}

export async function replyInGmailThread(
  userId: string,
  p: ReplyGmailParams,
  deps?: ReplyGmailDeps,
): Promise<{ id: string }> {
  const gmail =
    deps?.gmail ??
    google.gmail({ version: 'v1', auth: await googleAuthFor(userId) })

  let from = deps?.fromAddress ?? ''
  if (!from) {
    const profile = await gmail.users.getProfile({ userId: 'me' })
    from = profile.data.emailAddress ?? ''
  }

  const raw = buildReplyMime({
    to: p.to,
    from,
    subject: p.subject,
    body: p.body,
    inReplyTo: p.inReplyTo,
    references: p.references,
  })

  const sent = await gmail.users.messages.send({
    userId: 'me',
    requestBody: {
      raw,
      threadId: p.threadId,
    },
  })

  return { id: sent.data.id ?? '' }
}
