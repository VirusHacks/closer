import { z } from 'zod'
import { generateObjectSafe } from '@/lib/llm'
import { redactCodes } from './noise'
import type { IncomingMessage, RequestCandidate } from './types'

const JIRA_KEY_RE = /\b[A-Z][A-Z0-9]+-\d+\b/g
const BATCH_SIZE = 10

const classifySchema = z.object({
  items: z.array(
    z.object({
      externalId: z.string(),
      isRequest: z.boolean(),
      ask: z.string().default(''),
      requesterName: z.string().default(''),
      dueAt: z.string().nullable().default(null),
      kind: z.enum(['code', 'doc', 'reply', 'other']).default('other'),
      jiraKeys: z.array(z.string()).default([]),
    }),
  ),
})

export function extractJiraKeys(text: string): string[] {
  const matches = text.match(JIRA_KEY_RE) ?? []
  return Array.from(new Set(matches))
}

export interface ClassifyDeps {
  generate?: typeof generateObjectSafe
  now?: Date
}

function stripAsterisks(s: string): string {
  return s.replace(/\*\*/g, '').trim()
}

export async function classifyRequests(
  msgs: IncomingMessage[],
  deps?: ClassifyDeps,
): Promise<RequestCandidate[]> {
  if (msgs.length === 0) return []

  const generate = deps?.generate ?? generateObjectSafe
  const now = deps?.now ?? new Date()
  const results: RequestCandidate[] = []

  const system = [
    'You classify incoming work messages (Gmail, Slack, Jira).',
    'A request is something the recipient is asked to do, change, review, build, or answer.',
    'FYIs, thank-you notes, status notices, automated alerts, and social chatter are NOT requests (isRequest: false).',
    'Jira tickets assigned to the user are requests (isRequest: true).',
    'Write plain text only (never use markdown bold **).',
    `Current date/time (UTC): ${now.toISOString()}.`,
  ].join(' ')

  for (let i = 0; i < msgs.length; i += BATCH_SIZE) {
    const batch = msgs.slice(i, i + BATCH_SIZE)
    const batchMap = new Map(batch.map((m) => [m.externalId, m]))

    const payload = batch.map((m) => ({
      externalId: m.externalId,
      provider: m.provider,
      author: m.author,
      sentAt: m.sentAt.toISOString(),
      subject: m.subject ? redactCodes(m.subject).slice(0, 200) : undefined,
      text: redactCodes(m.text).slice(0, 1500),
    }))

    const prompt = `Classify each message below. Return an entry for each externalId with isRequest, a short plain-text ask, requesterName, dueAt (ISO 8601 string or null), kind (code|doc|reply|other), and any Jira keys (e.g. NW-42).\n\nMessages:\n${JSON.stringify(payload, null, 2)}`

    const response = await generate({
      schema: classifySchema,
      task: 'json',
      system,
      prompt,
      maxTokens: 1600,
      timeoutMs: 45000,
    })

    const returnedById = new Map<string, z.infer<typeof classifySchema>['items'][number]>()
    for (const item of response.object.items) {
      if (batchMap.has(item.externalId)) {
        returnedById.set(item.externalId, item)
      }
    }

    for (const m of batch) {
      const regexKeys = extractJiraKeys(
        [m.provider === 'jira' ? m.externalId : '', m.subject ?? '', m.text].join(' '),
      )
      const hit = returnedById.get(m.externalId)
      if (!hit) {
        results.push({
          externalId: m.externalId,
          isRequest: false,
          ask: '',
          requesterName: m.author,
          dueAt: null,
          kind: 'other',
          jiraKeys: regexKeys,
        })
        continue
      }

      const mergedKeys = Array.from(new Set([...regexKeys, ...(hit.jiraKeys ?? [])]))
      results.push({
        externalId: m.externalId,
        isRequest: Boolean(hit.isRequest),
        ask: stripAsterisks(hit.ask || m.subject || ''),
        requesterName: stripAsterisks(hit.requesterName || m.author),
        dueAt: hit.dueAt && !Number.isNaN(Date.parse(hit.dueAt)) ? hit.dueAt : null,
        kind: hit.kind,
        jiraKeys: mergedKeys,
      })
    }
  }

  return results
}
