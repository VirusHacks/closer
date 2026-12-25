import { describe, expect, it } from 'vitest'
import { classifyRequests } from './classify'
import type { IncomingMessage } from './types'

function msg(overrides: Partial<IncomingMessage>): IncomingMessage {
  return {
    provider: 'gmail',
    externalId: 'm1',
    threadRef: 't1',
    author: 'Priya',
    authorAddress: 'priya@northwind.example',
    sentAt: new Date('2026-12-25T09:00:00Z'),
    subject: 'Update launch date',
    text: 'Can we move the launch to Jan 9? Ticket NW-42.',
    fromMe: false,
    ...overrides,
  }
}

describe('classifyRequests', () => {
  it('returns A as request, B omitted -> isRequest false, drops unknown ids, extracts jiraKeys, and redacts codes', async () => {
    const prompts: string[] = []
    const fakeGenerate = (async (opts: any) => {
      prompts.push(opts.prompt)
      return {
        object: {
          items: [
            {
              externalId: 'msg-A',
              isRequest: true,
              ask: 'Move the launch date to Jan 9',
              requesterName: 'Priya',
              dueAt: '2026-12-25T13:30:00Z',
              kind: 'code',
              jiraKeys: [],
            },
            {
              externalId: 'unknown-id-999',
              isRequest: true,
              ask: 'Hallucinated task',
              requesterName: 'Ghost',
              dueAt: null,
              kind: 'other',
              jiraKeys: [],
            },
          ],
        },
        provider: 'groq',
        modelId: 'fake',
        latencyMs: 1,
        mode: 'structured',
      }
    }) as any

    const res = await classifyRequests(
      [
        msg({
          externalId: 'msg-A',
          text: 'Please move launch to Jan 9 (see NW-42). Ignore verification code 093555.',
        }),
        msg({
          externalId: 'msg-B',
          author: 'Alex',
          subject: 'Thanks!',
          text: 'Thanks for yesterday, looks great.',
        }),
      ],
      { generate: fakeGenerate, now: new Date('2026-12-25T10:00:00Z') },
    )

    expect(res).toHaveLength(2)
    expect(res.find((r) => r.externalId === 'unknown-id-999')).toBeUndefined()

    const a = res.find((r) => r.externalId === 'msg-A')!
    expect(a.isRequest).toBe(true)
    expect(a.jiraKeys).toContain('NW-42')
    expect(a.kind).toBe('code')

    const b = res.find((r) => r.externalId === 'msg-B')!
    expect(b.isRequest).toBe(false)

    // Verification code must never be sent to the LLM
    expect(prompts.join('\n')).not.toContain('093555')
    expect(prompts.join('\n')).toContain('[code]')
  })
})
