import { z } from 'zod'
import { generateObjectSafe } from '@/lib/llm'
import type { IncomingMessage, RequestCandidate } from './types'

export interface OpenItemRef {
  id: string
  title: string
  ask: string
  requesterName?: string
  requesterAddress: string
  jiraKey: string | null
  threadRefs: string[]
  updatedAt: Date
}

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000

const STOPWORDS = new Set([
  'that',
  'this',
  'with',
  'from',
  'have',
  'will',
  'would',
  'could',
  'should',
  'about',
  'please',
  'into',
  'your',
  'their',
  'they',
  'them',
  'then',
  'than',
  'when',
  'what',
  'where',
  'which',
  'there',
  'been',
  'were',
  'also',
  'just',
  'make',
  'need',
  'want',
  'thanks',
  'thank',
  'hello',
  'sure',
  'some',
  'more',
  'very',
  'here',
  'before',
  'after',
])

export function keywords(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []
  const out = new Set<string>()
  for (const w of words) {
    if (!STOPWORDS.has(w)) out.add(w)
  }
  return out
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let intersection = 0
  for (const w of Array.from(a)) {
    if (b.has(w)) intersection++
  }
  const union = a.size + b.size - intersection
  return union === 0 ? 0 : intersection / union
}

function samePerson(item: OpenItemRef, msg: IncomingMessage, cand: RequestCandidate): boolean {
  const itemAddr = item.requesterAddress.trim().toLowerCase()
  const msgAddr = msg.authorAddress.trim().toLowerCase()
  if (itemAddr && msgAddr && itemAddr === msgAddr) return true

  const itemName = (item.requesterName ?? '').trim().toLowerCase()
  const msgNames = [msg.author, cand.requesterName]
    .map((n) => (n ?? '').trim().toLowerCase())
    .filter(Boolean)

  if (!itemName) return false
  const itemFirst = itemName.split(/\s+/)[0]
  for (const mn of msgNames) {
    if (mn === itemName) return true
    const msgFirst = mn.split(/\s+/)[0]
    if (itemFirst.length >= 3 && msgFirst === itemFirst) return true
  }
  return false
}

export function linkScore(
  item: OpenItemRef,
  msg: IncomingMessage,
  cand: RequestCandidate,
  now?: Date,
): number {
  if (msg.threadRef && item.threadRefs.includes(msg.threadRef)) {
    return 1.0
  }

  if (
    item.jiraKey &&
    cand.jiraKeys.some((k) => k.toUpperCase() === item.jiraKey!.toUpperCase())
  ) {
    return 0.95
  }

  const refTime = (now ?? msg.sentAt).getTime()
  const ageMs = Math.abs(refTime - item.updatedAt.getTime())
  if (ageMs > FOURTEEN_DAYS_MS) {
    return 0
  }

  if (samePerson(item, msg, cand)) {
    const a = keywords(cand.ask || msg.text)
    const b = keywords(`${item.ask} ${item.title}`)
    return 0.4 + 0.6 * jaccard(a, b)
  }

  return 0
}

const tieBreakSchema = z.object({
  matchedItemId: z.string().nullable(),
})

export interface ChooseLinkDeps {
  tieBreak?: (
    cands: OpenItemRef[],
    msg: IncomingMessage,
    cand: RequestCandidate,
  ) => Promise<string | null>
  generate?: typeof generateObjectSafe
  now?: Date
}

async function defaultTieBreak(
  cands: OpenItemRef[],
  msg: IncomingMessage,
  cand: RequestCandidate,
  generate: typeof generateObjectSafe,
): Promise<string | null> {
  const validIds = new Set(cands.map((c) => c.id))
  const prompt = [
    'Decide if this new message is about one of the existing open work items below, or if it is a separate request.',
    'Return matchedItemId set to the matching id, or null if it is a new request.',
    '',
    'New message:',
    JSON.stringify({
      provider: msg.provider,
      author: msg.author,
      subject: msg.subject,
      ask: cand.ask,
      text: msg.text.slice(0, 800),
    }),
    '',
    'Existing open items:',
    JSON.stringify(
      cands.map((c) => ({
        id: c.id,
        title: c.title,
        ask: c.ask,
        jiraKey: c.jiraKey,
      })),
    ),
  ].join('\n')

  const res = await generate({
    schema: tieBreakSchema,
    task: 'json',
    system: 'You match follow-up messages to existing work items conservatively. Only match if clearly the same piece of work.',
    prompt,
    maxTokens: 1200,
    timeoutMs: 45000,
  })

  const id = res.object.matchedItemId
  return id && validIds.has(id) ? id : null
}

export async function chooseLink(
  items: OpenItemRef[],
  msg: IncomingMessage,
  cand: RequestCandidate,
  deps?: ChooseLinkDeps,
): Promise<string | null> {
  if (items.length === 0) return null

  const scored = items
    .map((item) => ({ item, score: linkScore(item, msg, cand, deps?.now) }))
    .sort((a, b) => b.score - a.score)

  const best = scored[0]
  if (!best || best.score < 0.5) return null
  if (best.score >= 0.9) return best.item.id

  const top = scored
    .filter((s) => s.score >= 0.5)
    .slice(0, 3)
    .map((s) => s.item)

  const tieBreak =
    deps?.tieBreak ??
    ((cands, m, c) => defaultTieBreak(cands, m, c, deps?.generate ?? generateObjectSafe))

  const chosen = await tieBreak(top, msg, cand)
  if (!chosen) return null
  return top.some((c) => c.id === chosen) ? chosen : null
}
