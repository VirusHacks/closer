import { z } from 'zod'
import { generateObjectSafe } from '@/lib/llm'
import type { Criterion } from './types'

export interface SuggestedTest {
  criterionId: string
  testName: string
  code: string
}

const testsSchema = z.object({
  tests: z.array(
    z.object({
      criterionId: z.string(),
      testName: z.string(),
      code: z.string(),
    }),
  ),
})

export interface SuggestTestsDeps {
  generate?: typeof generateObjectSafe
}

export async function suggestTests(
  item: { title: string; criteria: Criterion[] },
  language = 'typescript',
  deps?: SuggestTestsDeps,
): Promise<SuggestedTest[]> {
  if (item.criteria.length === 0) return []

  const generate = deps?.generate ?? generateObjectSafe
  const validIds = new Set(item.criteria.map((c) => c.id))

  const system = [
    `You suggest concise, runnable unit test stubs in ${language} from a brief's "Done when" criteria.`,
    'Produce at most one test per criterion id.',
    'Name each test clearly like it(\'<shortened criterion text>\') or the equivalent idiomatic test name in the target language.',
    'Do not invent extra criteria or extra test cases beyond the provided criterion ids.',
  ].join(' ')

  const prompt = [
    `Brief title: ${item.title}`,
    `Language: ${language}`,
    'Criteria:',
    JSON.stringify(
      item.criteria.map((c) => ({
        id: c.id,
        text: c.text,
        sourceQuote: c.sourceQuote,
      })),
      null,
      2,
    ),
  ].join('\n')

  const res = await generate({
    schema: testsSchema,
    task: 'json',
    system,
    prompt,
    maxTokens: 1600,
    timeoutMs: 45000,
  })

  const seen = new Set<string>()
  const out: SuggestedTest[] = []

  for (const t of res.object.tests ?? []) {
    if (!validIds.has(t.criterionId)) continue
    if (seen.has(t.criterionId)) continue
    seen.add(t.criterionId)
    out.push({
      criterionId: t.criterionId,
      testName: t.testName.replace(/\*\*/g, '').trim(),
      code: t.code.trim(),
    })
  }

  return out
}
