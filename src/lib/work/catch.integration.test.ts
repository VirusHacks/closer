/**
 * Request -> Done catch orchestrator integration test ("Priya scenario") on throwaway PGlite.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import type { IncomingMessage, RequestCandidate, BriefDraft } from './types'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

suite('catchRequests (Priya scenario, PGlite integration)', () => {
  let db: any
  let catchMod: typeof import('./catch')

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    catchMod = await import('./catch')

    await db.user.upsert({
      where: { clerkId: 'catch-user' },
      update: {},
      create: {
        clerkId: 'catch-user',
        email: 'daksh@commando.example',
        name: 'Daksh',
      },
    })

    // Seed a local project + Jira-sourced Issue NW-42 so issueId links automatically
    const project = await db.project.upsert({
      where: { key: 'NW' },
      update: {},
      create: {
        name: 'Northwind Website',
        key: 'NW',
        ownerId: 'catch-user',
      },
    })
    await db.issue.upsert({
      where: { projectId_number: { projectId: project.id, number: 42 } },
      update: {},
      create: {
        projectId: project.id,
        number: 42,
        title: 'Make launch date configurable',
        description: 'Move the launch date from Jan 2 to Jan 9 in site config.',
        status: 'TODO',
        reporterId: 'catch-user',
        assigneeId: 'catch-user',
        externalSource: 'jira',
        externalKey: 'NW-42',
        externalUrl: 'https://northwind.atlassian.net/browse/NW-42',
      },
    })
  })

  it('merges Gmail + Slack + Jira into 1 WorkItem with 3 sources, skips noise, and is idempotent on re-run', async () => {
    const gmailMsg: IncomingMessage = {
      provider: 'gmail',
      externalId: 'priya-gmail-1',
      threadRef: 'priya-thr-1',
      author: 'Priya Sharma',
      authorAddress: 'priya@northwind.example',
      sentAt: new Date('2026-12-25T09:00:00Z'),
      subject: 'Can we move the website launch to Jan 9?',
      text: 'Can we move the website launch from Jan 2 to Jan 9? Please confirm before our 1:30 call.',
      url: 'https://mail.google.com/mail/u/0/#inbox/priya-thr-1',
      fromMe: false,
      labels: ['INBOX'],
    }

    const securityAlert: IncomingMessage = {
      provider: 'gmail',
      externalId: 'sec-alert-1',
      threadRef: 'sec-thr-1',
      author: 'Google',
      authorAddress: 'no-reply@accounts.google.com',
      sentAt: new Date('2026-12-25T09:01:00Z'),
      subject: 'Security alert: new sign-in',
      text: 'Your verification code is 093555.',
      fromMe: false,
      labels: ['INBOX'],
    }

    const newsletter: IncomingMessage = {
      provider: 'gmail',
      externalId: 'news-1',
      threadRef: 'news-thr-1',
      author: 'Weekly Digest',
      authorAddress: 'digest@news.example',
      sentAt: new Date('2026-12-25T09:02:00Z'),
      subject: 'Top 10 tips this week',
      text: 'Read our weekly roundup.',
      fromMe: false,
      labels: ['INBOX', 'CATEGORY_PROMOTIONS'],
      headers: { 'list-unsubscribe': '<mailto:unsub@news.example>' },
    }

    const slackDm: IncomingMessage = {
      provider: 'slack',
      externalId: 'D1:1735117800.000100',
      threadRef: 'D1:1735117800.000100',
      author: 'Priya Sharma',
      authorAddress: 'U_PRIYA',
      sentAt: new Date('2026-12-25T09:10:00Z'),
      text: 'Quick follow-up on NW-42: please also update the homepage launch banner to say Jan 9.',
      url: 'https://app.slack.com/client/T1/D1',
      fromMe: false,
    }

    const jiraTicket: IncomingMessage = {
      provider: 'jira',
      externalId: 'NW-42',
      threadRef: 'NW-42',
      author: 'Priya Sharma',
      authorAddress: 'priya@northwind.example',
      sentAt: new Date('2026-12-25T09:15:00Z'),
      subject: 'Make launch date configurable',
      text: 'Make launch date configurable\n\nMove the launch date from Jan 2 to Jan 9 in site config.',
      url: 'https://northwind.atlassian.net/browse/NW-42',
      fromMe: false,
    }

    const fakeClassify = async (msgs: IncomingMessage[]): Promise<RequestCandidate[]> =>
      msgs.map((m) => {
        if (m.externalId === 'priya-gmail-1') {
          return {
            externalId: m.externalId,
            isRequest: true,
            ask: 'Move the website launch from Jan 2 to Jan 9 and confirm before 1:30 call',
            requesterName: 'Priya Sharma',
            dueAt: '2026-12-25T13:30:00Z',
            kind: 'code',
            jiraKeys: [],
          }
        }
        if (m.externalId === 'D1:1735117800.000100') {
          return {
            externalId: m.externalId,
            isRequest: true,
            ask: 'Update the homepage launch banner to say Jan 9',
            requesterName: 'Priya Sharma',
            dueAt: null,
            kind: 'code',
            jiraKeys: ['NW-42'],
          }
        }
        return {
          externalId: m.externalId,
          isRequest: true,
          ask: 'Make launch date configurable in site config',
          requesterName: 'Priya Sharma',
          dueAt: null,
          kind: 'code',
          jiraKeys: ['NW-42'],
        }
      })

    const fakeBrief = async (sources: { excerpt: string }[]): Promise<BriefDraft> => {
      const joined = sources.map((s) => s.excerpt).join('\n')
      const criteria: { text: string; sourceQuote: string }[] = []
      if (joined.includes('move the website launch from Jan 2 to Jan 9')) {
        criteria.push({
          text: 'Move website launch date from Jan 2 to Jan 9',
          sourceQuote: 'move the website launch from Jan 2 to Jan 9',
        })
      }
      if (joined.includes('update the homepage launch banner to say Jan 9')) {
        criteria.push({
          text: 'Update the homepage banner to say Jan 9',
          sourceQuote: 'update the homepage launch banner to say Jan 9',
        })
      }
      if (joined.includes('Make launch date configurable')) {
        criteria.push({
          text: 'Make launch date configurable in site config',
          sourceQuote: 'Make launch date configurable',
        })
      }
      return {
        title: 'Move website launch to Jan 9',
        ask: 'Move the website launch from Jan 2 to Jan 9, make it configurable, and update the banner.',
        dueAt: '2026-12-25T13:30:00Z',
        kind: 'code',
        criteria,
        decisions: [],
      }
    }

    const deps = {
      collectors: [
        async () => [gmailMsg, securityAlert, newsletter],
        async () => [slackDm],
        async () => [jiraTicket],
      ],
      classify: fakeClassify,
      link: async (items: any[], msg: IncomingMessage, cand: RequestCandidate) => {
        const { chooseLink } = await import('./link')
        return chooseLink(items, msg, cand, {
          tieBreak: async (cands) => cands[0]?.id ?? null,
        })
      },
      brief: fakeBrief,
      now: new Date('2026-12-25T10:00:00Z'),
    }

    const first = await catchMod.catchRequests('catch-user', deps)
    expect(first.created).toBe(1)
    expect(first.merged).toBe(2)
    expect(first.skipped).toBeGreaterThanOrEqual(2)

    const items = await db.workItem.findMany({
      where: { userId: 'catch-user' },
      include: { sources: true, events: true },
    })
    expect(items).toHaveLength(1)
    expect(items[0].jiraKey).toBe('NW-42')
    expect(items[0].issueId).toBeTruthy()
    expect(items[0].sources).toHaveLength(3)
    expect(items[0].sources.map((s: any) => s.provider).sort()).toEqual(['gmail', 'jira', 'slack'])
    expect(items[0].criteria).toHaveLength(3)

    // Re-running with the same messages must not duplicate anything
    const second = await catchMod.catchRequests('catch-user', deps)
    expect(second.created).toBe(0)
    expect(second.merged).toBe(0)

    const itemsAfter = await db.workItem.findMany({
      where: { userId: 'catch-user' },
      include: { sources: true },
    })
    expect(itemsAfter).toHaveLength(1)
    expect(itemsAfter[0].sources).toHaveLength(3)

    // When the Jira ticket is read first, the person who writes in (not the ticket's reporter) is the requester
    await db.workItem.deleteMany({ where: { userId: 'catch-user' } })
    await catchMod.catchRequests('catch-user', { ...deps, collectors: [async () => [jiraTicket], async () => [gmailMsg], async () => [slackDm]] })
    const jiraFirst = await db.workItem.findFirst({ where: { userId: 'catch-user' } })
    expect(jiraFirst?.requesterName).toBe(gmailMsg.author)
  })
})
