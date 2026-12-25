import { z } from 'zod'
import { db } from '@/lib/db'
import { generateObjectSafe } from '@/lib/llm'
import type { CheckEvidence, CheckResult, Criterion } from './types'

const DEFAULT_DIFF_LIMIT = 200_000
const TEST_OUTPUT_LIMIT = 40_000
const NOTES_LIMIT = 10_000

export interface PreparedEvidence {
  diff: string
  testOutput: string
  notes: string
  truncated: boolean
}

function stripBinaryPayloads(section: string): string {
  const lines = section.split('\n')
  const hasBinary = lines.some(
    (l) => /^Binary files .+ differ$/.test(l) || l.trim() === 'GIT binary patch',
  )
  if (!hasBinary) return section

  const kept: string[] = []
  for (const line of lines) {
    if (line.trim() === 'GIT binary patch') break
    if (/^Binary files .+ differ$/.test(line)) {
      kept.push(line)
      break
    }
    kept.push(line)
  }
  return kept.join('\n')
}

export function prepareEvidence(
  e: CheckEvidence,
  limit = DEFAULT_DIFF_LIMIT,
): PreparedEvidence {
  let truncated = false
  const rawDiff = (e.diff ?? '').replace(/\r\n/g, '\n')

  // Split into per-file sections while preserving `diff --git` headers
  const parts = rawDiff.split(/(?=^diff --git )/m)
  const cleanedSections = parts
    .filter((p) => p.length > 0)
    .map(stripBinaryPayloads)

  let diff = cleanedSections.join('\n')
  if (diff.length > limit) {
    truncated = true
    if (cleanedSections.length <= 1) {
      diff = diff.slice(0, limit) + '\n[... truncated ...]'
    } else {
      const marker = '\n[... truncated ...]'
      const headerBudget = cleanedSections.reduce((sum, s) => {
        const firstNewline = s.indexOf('\n')
        const headerLen = firstNewline === -1 ? s.length : firstNewline + 1
        return sum + headerLen + marker.length + 1
      }, 0)

      const remainingBudget = Math.max(0, limit - headerBudget)
      const perFileBodyBudget = Math.floor(remainingBudget / cleanedSections.length)

      diff = cleanedSections
        .map((section) => {
          const firstNewline = section.indexOf('\n')
          if (firstNewline === -1) return section
          const header = section.slice(0, firstNewline)
          const body = section.slice(firstNewline + 1)
          if (body.length <= perFileBodyBudget) return section
          return `${header}\n${body.slice(0, perFileBodyBudget)}${marker}`
        })
        .join('\n')
    }
  }

  let testOutput = (e.testOutput ?? '').replace(/\r\n/g, '\n')
  if (testOutput.length > TEST_OUTPUT_LIMIT) {
    truncated = true
    testOutput = testOutput.slice(testOutput.length - TEST_OUTPUT_LIMIT)
  }

  let notes = (e.notes ?? '').replace(/\r\n/g, '\n')
  if (notes.length > NOTES_LIMIT) {
    truncated = true
    notes = notes.slice(0, NOTES_LIMIT)
  }

  return { diff, testOutput, notes, truncated }
}

function normaliseEvidence(s: string): string {
  return s.toLowerCase().replace(/\s+/g, ' ').trim()
}

function cleanPlain(s: string): string {
  return s.replace(/\*\*/g, '').trim()
}

function buildSummary(
  criteria: CheckResult['criteria'],
  truncated: boolean,
): string {
  const total = criteria.length
  const met = criteria.filter((c) => c.status === 'met').length
  const missing = criteria.filter((c) => c.status !== 'met')

  if (total === 0) return 'No criteria to check.'
  if (missing.length === 0) {
    return `${met} of ${total} done.${truncated ? ' (Diff was truncated.)' : ''}`
  }

  const reasons = missing
    .map((m) => cleanPlain(m.explanation))
    .filter(Boolean)
    .slice(0, 3)
    .join(' ')

  return `${met} of ${total} done. Still missing: ${reasons}${truncated ? ' (Diff was truncated.)' : ''}`
}

/**
 * Product Rule #3: No unearned ticks.
 * A criterion stays `met` only if its normalised evidence (>= 6 chars) appears
 * verbatim in the normalised diff or testOutput; otherwise downgraded to `unclear`.
 */
export function enforceEvidence(
  result: CheckResult,
  prepared: PreparedEvidence,
): CheckResult {
  const haystack = normaliseEvidence(`${prepared.diff}\n${prepared.testOutput}`)

  const checkedCriteria = result.criteria.map((c) => {
    if (c.status !== 'met') {
      return {
        ...c,
        explanation: cleanPlain(c.explanation),
        ...(c.evidence ? { evidence: c.evidence.trim() } : { evidence: undefined }),
      }
    }

    const ev = normaliseEvidence(c.evidence ?? '')
    if (ev.length < 6 || !haystack.includes(ev)) {
      return {
        id: c.id,
        status: 'unclear' as const,
        evidence: undefined,
        explanation: 'No matching change found in what was checked.',
      }
    }

    return {
      ...c,
      evidence: c.evidence!.trim(),
      explanation: cleanPlain(c.explanation),
    }
  })

  return {
    criteria: checkedCriteria,
    summary: buildSummary(checkedCriteria, result.truncated),
    truncated: result.truncated,
  }
}

const checkSchema = z.object({
  criteria: z.array(
    z.object({
      id: z.string(),
      status: z.enum(['met', 'unmet', 'unclear']),
      evidence: z.string().optional().default(''),
      explanation: z.string(),
    }),
  ),
  summary: z.string().default(''),
})

export interface CheckDeps {
  generate?: typeof generateObjectSafe
}

export async function checkWork(
  criteria: Criterion[],
  evidence: CheckEvidence,
  deps?: CheckDeps,
): Promise<CheckResult> {
  const prepared = prepareEvidence(evidence)

  if (criteria.length === 0) {
    return {
      criteria: [],
      summary: 'No criteria to check.',
      truncated: prepared.truncated,
    }
  }

  const generate = deps?.generate ?? generateObjectSafe

  const system = [
    'You verify whether a developer diff and test output satisfy each "Done when" criterion.',
    'For every criterion id, set status to met, unmet, or unclear.',
    'When status is met, you MUST copy an exact evidence snippet (>= 6 characters) verbatim from the diff or test output that proves it.',
    'Write one short plain-text explanation sentence per criterion. Never use markdown bold (**).',
  ].join(' ')

  const prompt = [
    'Criteria:',
    JSON.stringify(
      criteria.map((c) => ({
        id: c.id,
        text: c.text,
        sourceQuote: c.sourceQuote,
      })),
      null,
      2,
    ),
    '',
    'Diff:',
    prepared.diff || '(empty)',
    ...(prepared.testOutput ? ['', 'Test output:', prepared.testOutput] : []),
    ...(prepared.notes ? ['', 'Notes:', prepared.notes] : []),
  ].join('\n')

  const res = await generate({
    schema: checkSchema,
    task: 'json',
    system,
    prompt,
    maxTokens: 1600,
    timeoutMs: 45000,
  })

  const byId = new Map(res.object.criteria.map((c) => [c.id, c]))
  const aligned: CheckResult['criteria'] = criteria.map((c) => {
    const hit = byId.get(c.id)
    if (!hit) {
      return {
        id: c.id,
        status: 'unclear',
        explanation: 'No result returned for this criterion.',
      }
    }
    return {
      id: c.id,
      status: hit.status,
      evidence: hit.evidence || undefined,
      explanation: cleanPlain(hit.explanation),
    }
  })

  return enforceEvidence(
    {
      criteria: aligned,
      summary: cleanPlain(res.object.summary),
      truncated: prepared.truncated,
    },
    prepared,
  )
}

export async function runAndPersistCheck(
  userId: string,
  itemId: string,
  evidence: CheckEvidence,
  deps?: CheckDeps,
): Promise<CheckResult | null> {
  const item = await db.workItem.findFirst({
    where: { id: itemId, userId },
    select: { id: true, criteria: true },
  })
  if (!item) return null

  const existingCriteria: Criterion[] = Array.isArray(item.criteria)
    ? (item.criteria as unknown as Criterion[])
    : []

  const result = await checkWork(existingCriteria, evidence, deps)
  const resById = new Map(result.criteria.map((r) => [r.id, r]))

  const updatedCriteria: Criterion[] = existingCriteria.map((c) => {
    const hit = resById.get(c.id)
    if (!hit) return c
    return {
      ...c,
      status: hit.status,
      evidence: hit.evidence,
      explanation: hit.explanation,
    }
  })

  const hasUnmet = updatedCriteria.some((c) => c.status !== 'met')
  const nextStatus = hasUnmet ? 'in_progress' : 'checking'

  await db.workItem.update({
    where: { id: item.id },
    data: {
      criteria: updatedCriteria as any,
      lastCheckedAt: new Date(),
      status: nextStatus,
      events: {
        create: {
          type: 'checked',
          detail: {
            summary: result.summary,
            truncated: result.truncated,
          },
        },
      },
    },
  })

  return result
}
