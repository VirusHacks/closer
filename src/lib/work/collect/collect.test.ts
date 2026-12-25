import { describe, expect, it } from 'vitest'
import { gmailToIncoming } from './gmail'
import { slackToIncoming } from './slack'
import { issueToIncoming } from './jira'
import {
  gmailFullFixture,
  gmailSelfFixture,
  slackDmFixture,
  slackBotFixture,
  jiraIssueFixture,
} from './fixtures'

describe('collectors (pure mappers)', () => {
  it('gmailToIncoming decodes text, strips quoted > lines, sets threadRef, headers, and fromMe', () => {
    const msg = gmailToIncoming(gmailFullFixture, 'daksh@commando.example')
    expect(msg.provider).toBe('gmail')
    expect(msg.externalId).toBe('gmail-msg-100')
    expect(msg.threadRef).toBe('gmail-thr-100')
    expect(msg.author).toBe('Priya Sharma')
    expect(msg.authorAddress).toBe('priya@northwind.example')
    expect(msg.subject).toBe('Can we move the website launch to Jan 9?')
    expect(msg.url).toBe('https://mail.google.com/mail/u/0/#inbox/gmail-thr-100')
    expect(msg.fromMe).toBe(false)
    expect(msg.text).toContain('move the website launch from Jan 2 to Jan 9')
    expect(msg.text).not.toContain('> Sounds good')
    expect(msg.headers?.['message-id']).toBe('<msg-100@northwind.example>')
    expect(msg.headers?.['references']).toBe('<msg-99@northwind.example>')

    const selfMsg = gmailToIncoming(gmailSelfFixture, 'daksh@commando.example')
    expect(selfMsg.fromMe).toBe(true)
  })

  it('slackToIncoming builds externalId/threadRef/url and marks bot messages', () => {
    const dm = slackToIncoming(slackDmFixture, { id: 'D1', isIm: true }, 'U_ME', 'T_TEAM')
    expect(dm.provider).toBe('slack')
    expect(dm.externalId).toBe('D1:1735100000.000100')
    expect(dm.threadRef).toBe('D1:1735100000.000100')
    expect(dm.url).toBe('https://app.slack.com/client/T_TEAM/D1')
    expect(dm.fromMe).toBe(false)
    expect(dm.labels ?? []).not.toContain('bot')

    const bot = slackToIncoming(slackBotFixture, { id: 'C1', isIm: false }, 'U_ME', 'T_TEAM')
    expect(bot.labels).toContain('bot')
  })

  it('issueToIncoming maps Jira-sourced Issue rows with externalKey', () => {
    const msg = issueToIncoming(jiraIssueFixture)
    expect(msg.provider).toBe('jira')
    expect(msg.externalId).toBe('NW-42')
    expect(msg.threadRef).toBe('NW-42')
    expect(msg.url).toBe('https://northwind.atlassian.net/browse/NW-42')
    expect(msg.text).toContain('Make launch date configurable')
    expect(msg.text).toContain('Read the launch date from config')
    expect(msg.author).toBe('Priya Sharma')
    expect(msg.authorAddress).toBe('priya@northwind.example')
  })

  it('slackToIncoming uses the sender name from user_profile and marks Slack system notices as automated', () => {
    const named = slackToIncoming({ ts: '1798187183.612059', user: 'U0D09366JE8', text: 'Quick follow-up on KAN-1', user_profile: { real_name: 'Priya Shah' } }, { id: 'D9', isIm: true }, 'U_ME', 'T')
    expect(named.author).toBe('Priya Shah')
    expect(named.labels).toEqual([])
    const notice = slackToIncoming({ ts: '1798187183.000100', user: 'U0D09366JE8', subtype: 'joiner_notification_for_inviter', text: 'Priya Shah has accepted your invitation' }, { id: 'D9', isIm: true }, 'U_ME', 'T')
    expect(notice.labels).toEqual(['bot'])
  })

  it('slackToIncoming never shows a raw Slack ID as the sender', () => {
    const dm = slackToIncoming({ ts: '1798190000.000100', user: 'U0D09366JE8', username: 'U0D09366JE8', text: 'Quick follow-up on KAN-1' }, { id: 'D9', isIm: true }, 'U_ME', 'T')
    expect(dm.author).toBe('Slack DM')
    const ch = slackToIncoming({ ts: '1798190000.000200', user: 'U0D09366JE8', text: 'hi' }, { id: 'C9', isIm: false }, 'U_ME', 'T')
    expect(ch.author).toBe('Slack message')
  })
})

