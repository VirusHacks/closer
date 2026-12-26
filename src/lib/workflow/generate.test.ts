import { describe, expect, it } from 'vitest'
import { normalizeDraft } from './generate'

describe('normalizeDraft', () => {
  it('keeps known steps, puts one trigger first and links steps in order', () => {
    const out = normalizeDraft({
      name: 'Morning briefing',
      nodes: [
        { type: 'Gmail Read', title: 'Unread mail', config: { isUnread: true } },
        { type: 'Teleport', title: 'Unknown' },
        { type: 'Schedule Trigger', title: 'Every morning', config: { type: 'daily', timeOfDay: '08:00' } },
        { type: 'AI', title: 'Write briefing' },
        { type: 'Slack', title: 'DM me' },
      ],
    })
    expect(out.nodes.map((n) => n.type)).toEqual(['Schedule Trigger', 'Gmail Read', 'AI', 'Slack'])
    expect(out.edges).toEqual([
      { sourceIndex: 0, targetIndex: 1 },
      { sourceIndex: 1, targetIndex: 2 },
      { sourceIndex: 2, targetIndex: 3 },
    ])
    expect(out.dropped).toBe(1)
    expect(out.nodes[0].metadata).toEqual({ scheduleConfig: { type: 'daily', timeOfDay: '08:00' } })
    expect(out.nodes[1].metadata).toEqual({ gmailReadConfig: { isUnread: true, query: '-from:me' } })
  })

  it('fills runnable defaults for AI, Slack and Calendar steps', () => {
    const out = normalizeDraft({ nodes: [{ type: 'Google Calendar' }, { type: 'AI' }, { type: 'Slack' }] })
    expect(out.nodes[0].type).toBe('Trigger')
    expect(out.nodes[1].metadata).toEqual({ calendarConfig: { action: 'read', readAction: 'today' } })
    expect((out.nodes[2].metadata.aiConfig as any).prompt).toContain('{{gathered}}')
    expect((out.nodes[2].metadata.aiConfig as any).outputFormat).toBe('text')
    expect(out.nodes[3].metadata).toEqual({ slackConfig: { message: '{{previousOutput}}' } })
  })

  it('accepts "steps" instead of "nodes" and survives junk', () => {
    const out = normalizeDraft({ steps: [null as any, { type: 'GitHub' }] })
    expect(out.nodes.map((n) => n.type)).toEqual(['Trigger', 'GitHub'])
  })
  it('treats daily-on-some-days as weekly and uses the person\'s time zone', () => {
    const out = normalizeDraft(
      { nodes: [{ type: 'Schedule Trigger', config: { type: 'daily', timeOfDay: '08:00', dayOfWeek: ['mon', 'fri'], timezone: 'UTC' } }] },
      { timeZone: 'Asia/Kolkata' }
    )
    expect(out.nodes[0].metadata).toEqual({
      scheduleConfig: { type: 'weekly', timeOfDay: '08:00', dayOfWeek: ['mon', 'fri'], timezone: 'Asia/Kolkata' },
    })
  })
})

import { decodeEntities } from './live-steps'
describe('decodeEntities', () => {
  it('turns Gmail snippet entities back into text', () => {
    expect(decodeEntities('we&#39;d &quot;ship&quot; &amp; done &lt;3')).toBe('we\'d "ship" & done <3')
  })
})
