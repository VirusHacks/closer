import type { gmail_v1 } from 'googleapis'
import type { SlackMessage } from './slack'

export const gmailFullFixture: gmail_v1.Schema$Message = {
  id: 'gmail-msg-100',
  threadId: 'gmail-thr-100',
  labelIds: ['INBOX', 'UNREAD'],
  internalDate: String(Date.parse('2026-12-25T09:00:00Z')),
  snippet: 'Can we move the website launch to Jan 9?',
  payload: {
    mimeType: 'multipart/alternative',
    headers: [
      { name: 'From', value: 'Priya Sharma <priya@northwind.example>' },
      { name: 'To', value: 'Daksh <daksh@commando.example>' },
      { name: 'Subject', value: 'Can we move the website launch to Jan 9?' },
      { name: 'Date', value: 'Fri, 25 Dec 2026 09:00:00 +0000' },
      { name: 'Message-ID', value: '<msg-100@northwind.example>' },
      { name: 'References', value: '<msg-99@northwind.example>' },
    ],
    parts: [
      {
        mimeType: 'text/plain',
        body: {
          data: Buffer.from(
            'Hi Daksh,\n\nCan we move the website launch from Jan 2 to Jan 9? Please also update the banner and confirm before our 1:30 call.\n\nOn Thu, Dec 24, Daksh wrote:\n> Sounds good, let me know the date.',
          ).toString('base64url'),
        },
      },
      {
        mimeType: 'text/html',
        body: {
          data: Buffer.from('<p>Can we move the website launch?</p>').toString('base64url'),
        },
      },
    ],
  },
}

export const gmailSelfFixture: gmail_v1.Schema$Message = {
  ...gmailFullFixture,
  id: 'gmail-msg-101',
  payload: {
    ...gmailFullFixture.payload,
    headers: [
      { name: 'From', value: 'Daksh <daksh@commando.example>' },
      { name: 'Subject', value: 'Re: Launch' },
    ],
  },
}

export const slackDmFixture: SlackMessage = {
  ts: '1735100000.000100',
  user: 'U_PRIYA',
  username: 'Priya',
  text: 'Hey! Following up on NW-42 — please make sure the banner updates to Jan 9 too.',
}

export const slackBotFixture: SlackMessage = {
  ts: '1735100050.000200',
  bot_id: 'B_GITHUB',
  subtype: 'bot_message',
  username: 'GitHub',
  text: 'New commit pushed to main',
}

export const jiraIssueFixture = {
  id: 'issue-uuid-42',
  title: 'Make launch date configurable',
  description: 'Read the launch date from config instead of hardcoding Jan 2.',
  externalSource: 'jira',
  externalKey: 'NW-42',
  externalUrl: 'https://northwind.atlassian.net/browse/NW-42',
  updatedAt: new Date('2026-12-25T09:15:00Z'),
  createdAt: new Date('2026-12-24T12:00:00Z'),
  reporter: {
    name: 'Priya Sharma',
    email: 'priya@northwind.example',
  },
}
