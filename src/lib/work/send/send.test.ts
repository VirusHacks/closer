import { describe, expect, it, vi } from 'vitest'
import { prBody } from './github'
import { buildReplyMime } from './gmail'
import { replyInSlackThread } from './slack'
import type { BriefJson } from '../serialize'

function decodeBase64Url(s: string): string {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
}

describe('senders (GitHub PR, Gmail thread reply, Slack thread reply)', () => {
  it('buildReplyMime produces RFC 822 headers with In-Reply-To, References, single Re: prefix, and UTF-8 encoded non-ASCII subjects', () => {
    const raw1 = buildReplyMime({
      to: 'priya@northwind.example',
      from: 'daksh@commando.example',
      subject: 'Can we move the website launch?',
      body: 'All updated and ready for review.',
      inReplyTo: '<abc@x>',
      references: '<prev@x>',
    })
    const decoded1 = decodeBase64Url(raw1)
    expect(decoded1).toContain('In-Reply-To: <abc@x>')
    expect(decoded1).toContain('References: <prev@x> <abc@x>')
    expect(decoded1).toContain('Subject: Re: Can we move the website launch?')
    expect(decoded1).toContain('All updated and ready for review.')

    const raw2 = buildReplyMime({
      to: 'priya@northwind.example',
      from: 'daksh@commando.example',
      subject: 'Re: Hello',
      body: 'Thanks!',
      inReplyTo: '<def@x>',
    })
    const decoded2 = decodeBase64Url(raw2)
    expect(decoded2).toContain('Subject: Re: Hello')
    expect(decoded2).not.toContain('Re: Re:')

    const rawUtf8 = buildReplyMime({
      to: 'priya@northwind.example',
      from: 'daksh@commando.example',
      subject: 'Launch — Jan 9',
      body: 'Done.',
      inReplyTo: '<ghi@x>',
    })
    const decodedUtf8 = decodeBase64Url(rawUtf8)
    expect(decodedUtf8).toContain('Subject: =?UTF-8?B?')
  })

  it('prBody renders requester, ask, [x]/[ ] Done when checkboxes, and source links', () => {
    const brief: BriefJson = {
      id: 'item-1',
      title: 'Move website launch to Jan 9',
      ask: 'Move the website launch from Jan 2 to Jan 9 and update the banner.',
      requester: { name: 'Priya Sharma', address: 'priya@northwind.example' },
      dueAt: null,
      status: 'checking',
      kind: 'code',
      criteria: [
        {
          id: 'c1',
          text: 'Move launch date to Jan 9',
          sourceQuote: 'move the launch date',
          status: 'met',
        },
        {
          id: 'c2',
          text: 'Update homepage banner',
          sourceQuote: 'update the banner',
          status: 'unmet',
        },
      ],
      decisions: [],
      sources: [
        {
          provider: 'gmail',
          author: 'Priya Sharma',
          sentAt: '2026-12-25T09:00:00.000Z',
          excerpt: 'Can we move the launch date?',
          url: 'https://mail.google.com/mail/u/0/#inbox/thr1',
        },
      ],
      jiraKey: 'NW-42',
      repoFullName: 'acme/northwind',
      branch: 'feat/nw-42',
      prUrl: null,
      briefText: '',
    }

    const body = prBody(brief)
    expect(body).toContain('Requested by Priya Sharma')
    expect(body).toContain('- [x] Move launch date to Jan 9')
    expect(body).toContain('- [ ] Update homepage banner')
    expect(body).toContain('Sources:')
    expect(body).toContain('https://mail.google.com/mail/u/0/#inbox/thr1')
  })

  it('replyInSlackThread rejects with Slack: <error> when ok is false', async () => {
    const fakeFetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: false, error: 'token_revoked' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )

    await expect(
      replyInSlackThread(
        'user-1',
        { channel: 'D1', threadTs: '1735100000.000100', text: 'Done!' },
        { fetch: fakeFetch as unknown as typeof fetch, token: 'xoxp-fake' },
      ),
    ).rejects.toThrow('Slack: token_revoked')
  })
})
