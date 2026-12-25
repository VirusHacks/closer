import { z } from 'zod'
import { generateObjectSafe } from '@/lib/llm'
import { redactCodes } from './noise'
import type { BriefDraft, Criterion, Provider } from './types'

const briefSchema = z.object({
  title: z.string(),
  ask: z.string(),
  dueAt: z.string().nullable().default(null),
  kind: z.enum(['code', 'doc', 'reply', 'other']).default('other'),
  criteria: z
    .array(
      z.object({
        text: z.string(),
        sourceQuote: z.string(),
      }),
    )
    .default([]),
  decisions: z
    .array(
      z.object({
        text: z.string(),
        sourceQuote: z.string(),
      }),
    )
    .default([]),
})

export interface BriefSourceInput {
  author: string
  provider: Provider
  sentAt: Date
  excerpt: string
}

export interface WriteBriefDeps {
  generate?: typeof generateObjectSafe
  timeZone?: string
}

/**
 * Normalises a quote or excerpt for verbatim substring checking:
 * lowercase, straighten curly quotes, collapse whitespace.
 */
export function normaliseQuote(s: string): string {
  return s
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D\u2033]/g, '"')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Product Rule #2: No invented requirements.
 * Keeps only entries whose normalised sourceQuote (length >= 8) appears verbatim
 * inside at least one normalised source excerpt.
 */
export function keepQuoted<T extends { sourceQuote: string }>(
  entries: T[],
  excerpts: string[],
): T[] {
  const normExcerpts = excerpts.map(normaliseQuote)
  return entries.filter((entry) => {
    const q = normaliseQuote(entry.sourceQuote ?? '')
    if (q.length < 8) return false
    return normExcerpts.some((ex) => ex.includes(q))
  })
}

function cleanPlainText(s: string): string {
  return redactCodes(s).replace(/\*\*/g, '').trim()
}

export async function writeBrief(
  sources: BriefSourceInput[],
  deps?: WriteBriefDeps,
): Promise<BriefDraft> {
  const generate = deps?.generate ?? generateObjectSafe
  const timeZone = deps?.timeZone ?? 'UTC'

  const safeSources = sources.map((s) => ({
    author: s.author,
    provider: s.provider,
    sentAt: s.sentAt.toISOString(),
    excerpt: redactCodes(s.excerpt).slice(0, 1200),
  }))

  const system = [
    'You write a concise, plain-text work brief from the source messages only.',
    'Do NOT invent any requirement, detail, or decision that is not stated in the sources.',
    'Never use markdown formatting or bold markers (**).',
    'Produce at most 5 "Done when" criteria. Each criterion must be a concrete, checkable outcome paired with the shortest verbatim sourceQuote copied directly from one of the source excerpts.',
    'Only include decisions that are explicitly stated in the sources, each paired with a verbatim sourceQuote.',
    `Interpret relative times using time zone ${timeZone}.`,
  ].join(' ')

  const prompt = `Write the brief JSON from these source messages:\n${JSON.stringify(safeSources, null, 2)}`

  const res = await generate({
    schema: briefSchema,
    task: 'json',
    system,
    prompt,
    maxTokens: 1600,
    timeoutMs: 45000,
  })

  const raw = res.object
  const excerpts = safeSources.map((s) => s.excerpt)

  const criteria = keepQuoted(raw.criteria ?? [], excerpts)
    .slice(0, 5)
    .map((c) => ({
      text: cleanPlainText(c.text),
      sourceQuote: cleanPlainText(c.sourceQuote),
    }))

  const decisions = keepQuoted(raw.decisions ?? [], excerpts).map((d) => ({
    text: cleanPlainText(d.text),
    sourceQuote: cleanPlainText(d.sourceQuote),
  }))

  return {
    title: cleanPlainText(raw.title) || 'Untitled request',
    ask: cleanPlainText(raw.ask),
    dueAt: raw.dueAt && !Number.isNaN(Date.parse(raw.dueAt)) ? raw.dueAt : null,
    kind: raw.kind,
    criteria,
    decisions,
  }
}

export function toCriteria(draft: BriefDraft): Criterion[] {
  return draft.criteria.map((c, idx) => ({
    id: `c${idx + 1}`,
    text: c.text,
    sourceQuote: c.sourceQuote,
    status: 'unchecked',
  }))
}
