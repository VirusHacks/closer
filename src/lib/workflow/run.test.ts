import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/workflow-executor', () => ({ executeWorkflow: vi.fn() }))

// eslint-disable-next-line import/first
import { describeSchedule, isScheduleDue, summarizeStep } from './run'

describe('isScheduleDue', () => {
  const at = (iso: string) => new Date(iso)
  it('daily: runs once after the chosen time, in the chosen time zone', () => {
    const cfg = { type: 'daily' as const, timeOfDay: '08:00', timezone: 'Asia/Kolkata' }
    // 07:55 IST = 02:25Z → not yet
    expect(isScheduleDue(cfg, null, at('2026-12-24T02:25:00Z'))).toBe(false)
    // 08:05 IST = 02:35Z → due
    expect(isScheduleDue(cfg, null, at('2026-12-24T02:35:00Z'))).toBe(true)
    // already ran at 08:05 IST today → not again
    expect(isScheduleDue(cfg, at('2026-12-24T02:35:00Z'), at('2026-12-24T06:00:00Z'))).toBe(false)
    // next day → due again
    expect(isScheduleDue(cfg, at('2026-12-24T02:35:00Z'), at('2026-12-25T02:40:00Z'))).toBe(true)
  })
  it('weekly: only on the chosen days', () => {
    const cfg = { type: 'weekly' as const, timeOfDay: '09:00', dayOfWeek: ['mon'], timezone: 'UTC' }
    expect(isScheduleDue(cfg, null, at('2026-12-21T09:30:00Z'))).toBe(true) // Monday
    expect(isScheduleDue(cfg, null, at('2026-12-22T09:30:00Z'))).toBe(false) // Tuesday
  })
  it('interval: never more often than every 5 minutes', () => {
    const cfg = { type: 'interval' as const, interval: 1, intervalUnit: 'minutes' as const }
    expect(isScheduleDue(cfg, at('2026-12-24T10:00:00Z'), at('2026-12-24T10:03:00Z'))).toBe(false)
    expect(isScheduleDue(cfg, at('2026-12-24T10:00:00Z'), at('2026-12-24T10:05:00Z'))).toBe(true)
  })
})

describe('summaries', () => {
  it('describe steps in plain words', () => {
    expect(summarizeStep('Gmail Read', { emailCount: 1 })).toBe('Read 1 email')
    expect(summarizeStep('GitHub', { counts: { reviewRequests: 2, myPullRequests: 1, assignedIssues: 0 } })).toBe(
      '2 reviews waiting · 1 open PR · 0 issues'
    )
    expect(summarizeStep('Slack', { directMessage: true })).toBe('Sent to you on Slack')
    expect(summarizeStep('AI', null, 'boom')).toBe('boom')
    expect(describeSchedule({ type: 'daily', timeOfDay: '08:00' })).toBe('Every day at 08:00')
  })
})
