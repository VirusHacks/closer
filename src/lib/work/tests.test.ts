import { describe, expect, it } from 'vitest'
import { suggestTests } from './tests'
import type { Criterion } from './types'

const criteria: Criterion[] = [
  {
    id: 'c1',
    text: 'Move launch date from Jan 2 to Jan 9',
    sourceQuote: 'move the launch date from Jan 2 to Jan 9',
    status: 'unchecked',
  },
  {
    id: 'c2',
    text: 'Update homepage banner to say Jan 9',
    sourceQuote: 'update the homepage banner to say Jan 9',
    status: 'unchecked',
  },
]

describe('suggestTests', () => {
  it('keeps only known criterionIds, drops unknown ones, and does not pad missing ones', async () => {
    const fakeGenerate = (async () => ({
      object: {
        tests: [
          {
            criterionId: 'c1',
            testName: "it('sets launch date to Jan 9')",
            code: "it('sets launch date to Jan 9', () => {\n  expect(LAUNCH_DATE).toBe('2027-01-09')\n})",
          },
          {
            criterionId: 'c999',
            testName: "it('invented test')",
            code: "it('invented test', () => {})",
          },
        ],
      },
      provider: 'groq',
      modelId: 'fake',
      latencyMs: 1,
      mode: 'structured',
    })) as any

    const res = await suggestTests(
      { title: 'Move launch to Jan 9', criteria },
      'typescript',
      { generate: fakeGenerate },
    )

    expect(res).toHaveLength(1)
    expect(res[0].criterionId).toBe('c1')
    expect(res[0].testName).toContain('sets launch date to Jan 9')
  })
})
