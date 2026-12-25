import { describe, expect, it } from 'vitest'
import { checkWork, enforceEvidence, prepareEvidence } from './check'
import type { Criterion } from './types'

const sampleCriteria: Criterion[] = [
  {
    id: 'c1',
    text: 'Move launch date to Jan 9',
    sourceQuote: 'move the website launch from Jan 2 to Jan 9',
    status: 'unchecked',
  },
  {
    id: 'c2',
    text: 'Update homepage banner to Jan 9',
    sourceQuote: 'update the homepage banner to say Jan 9',
    status: 'unchecked',
  },
]

describe('prepareEvidence', () => {
  it('truncates huge diffs over 200,000 chars while keeping every diff --git header', () => {
    const file1Body = '+'.repeat(160_000)
    const file2Body = '+'.repeat(160_000)
    const diff = [
      'diff --git a/src/config.ts b/src/config.ts',
      '--- a/src/config.ts',
      '+++ b/src/config.ts',
      `+${file1Body}`,
      'diff --git a/src/banner.tsx b/src/banner.tsx',
      '--- a/src/banner.tsx',
      '+++ b/src/banner.tsx',
      `+${file2Body}`,
    ].join('\n')

    const prepared = prepareEvidence({ diff })
    expect(prepared.truncated).toBe(true)
    expect(prepared.diff.length).toBeLessThanOrEqual(200_500)
    expect(prepared.diff).toContain('diff --git a/src/config.ts b/src/config.ts')
    expect(prepared.diff).toContain('diff --git a/src/banner.tsx b/src/banner.tsx')
  })

  it('strips binary patch payloads while retaining the file header', () => {
    const diff = [
      'diff --git a/public/logo.png b/public/logo.png',
      'index 1111111..2222222 100644',
      'Binary files a/public/logo.png and b/public/logo.png differ',
      'GIT binary patch',
      'literal 9999',
      'zcmV<fakebinarydata>',
      '',
      'diff --git a/src/config.ts b/src/config.ts',
      '+export const LAUNCH_DATE = "2027-01-09"',
    ].join('\n')

    const prepared = prepareEvidence({ diff })
    expect(prepared.diff).toContain('diff --git a/public/logo.png b/public/logo.png')
    expect(prepared.diff).not.toContain('zcmV<fakebinarydata>')
    expect(prepared.diff).toContain('export const LAUNCH_DATE = "2027-01-09"')
  })
})

describe('enforceEvidence', () => {
  it('keeps met criteria whose evidence appears (even with whitespace differences) and downgrades missing evidence to unclear', () => {
    const prepared = prepareEvidence({
      diff: 'diff --git a/src/config.ts b/src/config.ts\n+export const   LAUNCH_DATE = "2027-01-09"',
      testOutput: 'PASS tests/launch.test.ts',
    })

    const checked = enforceEvidence(
      {
        criteria: [
          {
            id: 'c1',
            status: 'met',
            evidence: 'export const LAUNCH_DATE = "2027-01-09"',
            explanation: 'Launch date updated in config.ts.',
          },
          {
            id: 'c2',
            status: 'met',
            evidence: 'Launching January 9 banner text',
            explanation: 'Banner updated.',
          },
        ],
        summary: '2 of 2 done.',
        truncated: false,
      },
      prepared,
    )

    expect(checked.criteria[0].status).toBe('met')
    expect(checked.criteria[1].status).toBe('unclear')
    expect(checked.criteria[1].explanation).toBe('No matching change found in what was checked.')
    expect(checked.criteria[1].evidence).toBeUndefined()
    expect(checked.summary).toContain('1 of 2 done')
  })
})

describe('checkWork', () => {
  it('runs the generator, enforces evidence, strips markdown **, and builds a summary with counts', async () => {
    const fakeGenerate = (async () => ({
      object: {
        criteria: [
          {
            id: 'c1',
            status: 'met',
            evidence: 'LAUNCH_DATE = "2027-01-09"',
            explanation: '**Config** now uses Jan 9.',
          },
          {
            id: 'c2',
            status: 'unmet',
            evidence: '',
            explanation: 'The banner still says Jan 2.',
          },
        ],
        summary: '1 of 2 done. Still missing: the banner still says Jan 2.',
      },
      provider: 'groq',
      modelId: 'fake',
      latencyMs: 1,
      mode: 'structured',
    })) as any

    const res = await checkWork(
      sampleCriteria,
      { diff: 'diff --git a/src/config.ts b/src/config.ts\n+export const LAUNCH_DATE = "2027-01-09"' },
      { generate: fakeGenerate },
    )

    expect(res.criteria[0].status).toBe('met')
    expect(res.criteria[0].explanation).toBe('Config now uses Jan 9.')
    expect(res.criteria[1].status).toBe('unmet')
    expect(res.summary).toContain('1 of 2 done')
    expect(res.summary).toContain('banner still says Jan 2')
  })
})
