/**
 * Close-the-loop orchestrator integration tests on throwaway PGlite.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

suite('close-the-loop (PGlite integration)', () => {
  let db: any
  let closeMod: typeof import('./close')
  let projectId = ''
  let issueId = ''
  let itemId = ''

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    process.env.CONNECTION_ENCRYPTION_KEY = 'test-key-for-close-integration'
    ;({ db } = await import('@/lib/db'))
    closeMod = await import('./close')

    await db.user.upsert({
      where: { clerkId: 'close-user' },
      update: {},
      create: { clerkId: 'close-user', email: 'close-user@example.test', name: 'Daksh' },
    })

    const project = await db.project.upsert({
      where: { key: 'CL' },
      update: {},
      create: { name: 'Close Loop Test', key: 'CL', ownerId: 'close-user' },
    })
    projectId = project.id

    const issue = await db.issue.create({
      data: {
        projectId,
        number: 42,
        title: 'Make launch date configurable',
        status: 'IN_PROGRESS',
        reporterId: 'close-user',
        assigneeId: 'close-user',
        externalSource: 'jira',
        externalKey: 'CL-42',
        externalUrl: 'https://northwind.atlassian.net/browse/CL-42',
      },
    })
    issueId = issue.id

    await db.jiraConnection.create({
      data: {
        projectId,
        createdById: 'close-user',
        baseUrl: 'https://northwind.atlassian.net',
        deployment: 'cloud',
        authType: 'none',
        jiraProjectKey: 'CL',
        jql: 'project = CL',
        writeBack: false,
        webhookSecret: 'sec-123',
      },
    })

    const item = await db.workItem.create({
      data: {
        userId: 'close-user',
        title: 'Move website launch to Jan 9',
        ask: 'Move the launch date from Jan 2 to Jan 9 and update the banner.',
        requesterName: 'Priya',
        requesterAddress: 'priya@northwind.example',
        kind: 'code',
        status: 'checking',
        repoFullName: 'acme/northwind',
        branch: 'feat/cl-42-launch',
        jiraKey: 'CL-42',
        issueId,
        criteria: [
          {
            id: 'c1',
            text: 'Launch date set to Jan 9',
            sourceQuote: 'move the launch date from Jan 2 to Jan 9',
            status: 'met',
          },
        ],
        decisions: [],
        sources: {
          create: [
            {
              provider: 'gmail',
              externalId: 'close-gmail-1',
              threadRef: 'close-thr-1',
              author: 'Priya',
              authorAddress: 'priya@northwind.example',
              sentAt: new Date('2026-12-25T09:00:00Z'),
              excerpt: 'Can we move the launch date to Jan 9?',
            },
            {
              provider: 'slack',
              externalId: 'D9:1735120000.000100',
              threadRef: 'D9:1735120000.000100',
              author: 'Priya',
              authorAddress: 'U_PRIYA',
              sentAt: new Date('2026-12-25T09:10:00Z'),
              excerpt: 'Also update the banner please.',
            },
          ],
        },
      },
    })
    itemId = item.id
  })

  it('rejects sendClose without confirm: true and calls no sender', async () => {
    const openPr = vi.fn()
    const replySlack = vi.fn()
    await expect(
      closeMod.sendClose(
        'close-user',
        itemId,
        { confirm: false as any, pr: true, reply: true },
        { openPullRequest: openPr, replyInSlackThread: replySlack },
      ),
    ).rejects.toThrow('confirm must be true')

    expect(openPr).not.toHaveBeenCalled()
    expect(replySlack).not.toHaveBeenCalled()
  })

  it('draftClose reports Jira not ready when writeBack is off', async () => {
    const fakeGenerateText = (async () => ({
      text: 'Hi Priya, updated the launch date and banner for Jan 9. PR is ready here: {PR_LINK}',
      provider: 'groq',
      modelId: 'fake',
      latencyMs: 1,
    })) as any

    const draft = await closeMod.draftClose('close-user', itemId, {
      generateText: fakeGenerateText,
    })

    expect(draft.pr.ready).toBe(true)
    expect(draft.jira.ready).toBe(false)
    if (!draft.jira.ready) {
      expect(draft.jira.reason).toContain('write-back is off')
    }
    expect(draft.reply.ready).toBe(true)
    if (draft.reply.ready) {
      expect(draft.reply.draft.provider).toBe('slack')
      expect(draft.reply.draft.body).toContain('{PR_LINK}')
    }
  })

  it('runs each step independently on confirm, substitutes {PR_LINK}, records partial failures, and updates local Issue via APP context', async () => {
    // Enable writeBack on Jira connection
    await db.jiraConnection.update({
      where: { projectId },
      data: { writeBack: true },
    })

    const prUrl = 'https://github.com/acme/northwind/pull/7'
    const openPr = vi.fn(async () => ({ url: prUrl, number: 7 }))
    const jiraClient = {
      transitionTo: vi.fn(async () => true),
      addComment: vi.fn(async () => undefined),
    }
    let receivedSlackText = ''
    const failingSlack = vi.fn(async (_uid: string, p: { text: string }) => {
      receivedSlackText = p.text
      throw new Error('Slack: token_revoked')
    })

    const res = await closeMod.sendClose(
      'close-user',
      itemId,
      {
        confirm: true,
        pr: true,
        jira: true,
        reply: true,
        replyBody: 'All set! Here is the PR: {PR_LINK}',
      },
      {
        openPullRequest: openPr,
        jiraClientForConnection: () => jiraClient as any,
        replyInSlackThread: failingSlack,
      },
    )

    expect(res.pr).toEqual({ ok: true, url: prUrl })
    expect(res.jira).toEqual({ ok: true })
    expect(res.reply).toEqual({ ok: false, error: 'Slack: token_revoked' })

    // {PR_LINK} was substituted before attempting to send
    expect(receivedSlackText).toContain(prUrl)
    expect(receivedSlackText).not.toContain('{PR_LINK}')

    // Jira transition + comment included PR url
    expect(jiraClient.transitionTo).toHaveBeenCalledWith('CL-42', 'In Review')
    expect(jiraClient.addComment).toHaveBeenCalledWith('CL-42', expect.stringContaining(prUrl))

    // Local Issue moved to IN_REVIEW with APP status change source
    const updatedIssue = await db.issue.findUnique({
      where: { id: issueId },
      include: { statusChanges: { orderBy: { changedAt: 'asc' } } },
    })
    expect(updatedIssue.status).toBe('IN_REVIEW')
    expect(updatedIssue.statusChanges.at(-1).source).toBe('APP')

    // Because reply failed, item status stays not done, and events only contain pr_opened + jira_moved
    const updatedItem = await db.workItem.findUnique({
      where: { id: itemId },
      include: { events: true },
    })
    expect(updatedItem.status).not.toBe('done')
    expect(updatedItem.prUrl).toBe(prUrl)
    const eventTypes = updatedItem.events.map((e: any) => e.type)
    expect(eventTypes).toContain('pr_opened')
    expect(eventTypes).toContain('jira_moved')
    expect(eventTypes).not.toContain('replied')

    // Now send reply with a succeeding Slack sender -> item becomes done
    const okSlack = vi.fn(async () => ({ ts: '1735129999.000100' }))
    const res2 = await closeMod.sendClose(
      'close-user',
      itemId,
      {
        confirm: true,
        pr: false,
        jira: false,
        reply: true,
        replyBody: 'All set! Here is the PR: {PR_LINK}',
      },
      { replyInSlackThread: okSlack },
    )
    expect(res2.reply).toEqual({ ok: true })
    const doneItem = await db.workItem.findUnique({ where: { id: itemId } })
    expect(doneItem.status).toBe('done')
  })

  it('a confirmed send without overrides uses the reply text from the last draft shown', async () => {
    const fakeGenerateText = (async () => ({
      text: 'Hi Priya, the banner now says Jan 9. Review here: {PR_LINK}',
      provider: 'groq',
      modelId: 'fake',
      latencyMs: 1,
    })) as any
    await closeMod.draftClose('close-user', itemId, { generateText: fakeGenerateText })

    let sent = ''
    const okSlack = vi.fn(async (_uid: string, p: { text: string }) => {
      sent = p.text
      return { ts: '1735130000.000100' }
    })
    await closeMod.sendClose('close-user', itemId, { confirm: true, pr: false, jira: false, reply: true }, { replyInSlackThread: okSlack })

    expect(sent).toContain('the banner now says Jan 9')
    expect(sent).toContain('https://github.com/acme/northwind/pull/7')
    expect(sent).not.toContain('{PR_LINK}')
  })
})
