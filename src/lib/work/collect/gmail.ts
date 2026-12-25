import { google, type gmail_v1 } from 'googleapis'
import { decodeEntities, googleAuthFor } from '@/lib/workflow/live-steps'
import type { IncomingMessage } from '../types'

function parseAddress(raw: string): { name: string; address: string } {
  const trimmed = raw.trim()
  const angle = trimmed.match(/^(?:"?([^"<]*?)"?\s*)?<([^>]+)>$/)
  if (angle) {
    const address = angle[2].trim().toLowerCase()
    const name = angle[1]?.trim() || address
    return { name, address }
  }
  const email = trimmed.toLowerCase()
  return { name: trimmed || 'Unknown', address: email }
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/')
  return Buffer.from(normalized, 'base64').toString('utf8')
}

function extractBodyPart(
  payload: gmail_v1.Schema$MessagePart | undefined,
  mimeType: 'text/plain' | 'text/html',
): string | null {
  if (!payload) return null
  if (payload.mimeType === mimeType && payload.body?.data) {
    return decodeBase64Url(payload.body.data)
  }
  if (payload.parts) {
    for (const part of payload.parts) {
      const found = extractBodyPart(part, mimeType)
      if (found) return found
    }
  }
  return null
}

function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, ' '),
  )
}

function stripQuotedReplyLines(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const kept: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (/^\s*>/.test(line)) continue
    // Drop "On <date>, <person> wrote:" immediately preceding quoted lines
    if (
      /^On .+ wrote:\s*$/i.test(line.trim()) &&
      lines.slice(i + 1).every((l) => l.trim() === '' || /^\s*>/.test(l))
    ) {
      break
    }
    kept.push(line)
  }
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export function gmailToIncoming(
  msg: gmail_v1.Schema$Message,
  myAddress: string,
): IncomingMessage {
  const rawHeaders = msg.payload?.headers ?? []
  const headers: Record<string, string> = {}
  for (const h of rawHeaders) {
    if (h.name && h.value != null) {
      headers[h.name.toLowerCase()] = h.value
    }
  }

  const from = parseAddress(headers['from'] ?? '')
  const subject = headers['subject'] ? decodeEntities(headers['subject']) : undefined
  const threadRef = msg.threadId ?? msg.id ?? ''
  const externalId = msg.id ?? ''

  const plainBody = extractBodyPart(msg.payload, 'text/plain')
  const htmlBody = plainBody ? null : extractBodyPart(msg.payload, 'text/html')
  const rawText = plainBody
    ? decodeEntities(plainBody)
    : htmlBody
      ? stripHtml(htmlBody)
      : decodeEntities(msg.snippet ?? '')

  const text = stripQuotedReplyLines(rawText).slice(0, 4000)

  const sentAt = msg.internalDate
    ? new Date(Number(msg.internalDate))
    : headers['date'] && !Number.isNaN(Date.parse(headers['date']))
      ? new Date(headers['date'])
      : new Date()

  const normalizedMe = myAddress.trim().toLowerCase()
  const fromMe = Boolean(normalizedMe && from.address === normalizedMe)

  return {
    provider: 'gmail',
    externalId,
    threadRef,
    author: from.name,
    authorAddress: from.address,
    sentAt,
    subject,
    text,
    url: threadRef ? `https://mail.google.com/mail/u/0/#inbox/${threadRef}` : undefined,
    fromMe,
    labels: msg.labelIds ?? [],
    headers,
  }
}

export async function collectGmail(
  userId: string,
  since: Date,
  deps?: { gmail?: gmail_v1.Gmail },
): Promise<IncomingMessage[]> {
  let gmail = deps?.gmail
  if (!gmail) {
    try {
      const auth = await googleAuthFor(userId)
      gmail = google.gmail({ version: 'v1', auth })
    } catch {
      return []
    }
  }

  let myAddress = ''
  try {
    const profile = await gmail.users.getProfile({ userId: 'me' })
    myAddress = profile.data.emailAddress ?? ''
  } catch {
    // Continue even if profile lookup fails
  }

  const sinceSec = Math.floor(since.getTime() / 1000)
  const q = `in:inbox -from:me after:${sinceSec}`

  const list = await gmail.users.messages.list({
    userId: 'me',
    q,
    maxResults: 50,
  })

  const ids = (list.data.messages ?? [])
    .map((m) => m.id)
    .filter((id): id is string => Boolean(id))

  if (ids.length === 0) return []

  const fullMessages = await Promise.all(
    ids.map(async (id) => {
      const res = await gmail!.users.messages.get({
        userId: 'me',
        id,
        format: 'full',
      })
      return gmailToIncoming(res.data, myAddress)
    }),
  )

  return fullMessages
}
