import { describe, expect, it } from 'vitest'
import { isAutomatedMessage, redactCodes } from './noise'
import type { IncomingMessage } from './types'

function baseMsg(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    provider: 'gmail',
    externalId: 'msg-1',
    threadRef: 'thr-1',
    author: 'Priya Sharma',
    authorAddress: 'priya@northwind.example',
    sentAt: new Date('2026-12-25T09:00:00Z'),
    subject: 'Can we move the website launch to Jan 9?',
    text: 'Hi, could we move the Northwind website launch from Jan 2 to Jan 9?',
    fromMe: false,
    ...overrides,
  }
}

describe('isAutomatedMessage', () => {
  it('returns false for a real human Gmail request', () => {
    expect(isAutomatedMessage(baseMsg())).toBe(false)
  })

  it('returns true for self-sent messages (fromMe: true)', () => {
    expect(isAutomatedMessage(baseMsg({ fromMe: true }))).toBe(true)
  })

  it('returns true for automated sender addresses', () => {
    for (const addr of [
      'no-reply@accounts.google.com',
      'noreply@github.com',
      'notifications@slack.com',
      'mailer-daemon@googlemail.com',
      'do-not-reply@stripe.com',
      'donotreply@service.example',
    ]) {
      expect(isAutomatedMessage(baseMsg({ authorAddress: addr }))).toBe(true)
    }
  })

  it('returns true when List-Unsubscribe header is present', () => {
    expect(
      isAutomatedMessage(
        baseMsg({ headers: { 'list-unsubscribe': '<mailto:unsub@news.example>' } }),
      ),
    ).toBe(true)
  })

  it('returns true for promotional/updates/social Gmail categories', () => {
    for (const label of ['CATEGORY_PROMOTIONS', 'CATEGORY_UPDATES', 'CATEGORY_SOCIAL']) {
      expect(isAutomatedMessage(baseMsg({ labels: ['INBOX', label] }))).toBe(true)
    }
  })

  it('returns true for automated alert/receipt/invite subjects', () => {
    for (const subject of [
      'Security alert: new sign-in on Mac',
      'New sign-in to your account',
      'Your verification code is 093555',
      'Your receipt from Acme Cloud',
      'Invitation: Weekly Sync @ Thu Dec 25',
    ]) {
      expect(isAutomatedMessage(baseMsg({ subject }))).toBe(true)
    }
  })

  it('returns true for Slack bot messages', () => {
    expect(
      isAutomatedMessage(
        baseMsg({
          provider: 'slack',
          author: 'GitHub Bot',
          authorAddress: 'B123',
          labels: ['bot'],
          subject: undefined,
        }),
      ),
    ).toBe(true)
  })
})

describe('redactCodes', () => {
  it('replaces 4-8 digit codes next to code/OTP/verification/passcode', () => {
    expect(redactCodes('Your verification code is 093555')).toBe(
      'Your verification code is [code]',
    )
    expect(redactCodes('OTP: 482190 expires in 5 minutes')).toBe(
      'OTP: [code] expires in 5 minutes',
    )
    expect(redactCodes('Use passcode 7391 to sign in')).toBe(
      'Use passcode [code] to sign in',
    )
    expect(redactCodes('123456 is your login code')).toBe(
      '[code] is your login code',
    )
  })

  it('leaves unrelated numbers untouched', () => {
    expect(redactCodes('Invoice #2047 is overdue')).toBe('Invoice #2047 is overdue')
    expect(redactCodes('Ticket NW-42 due in 2026')).toBe('Ticket NW-42 due in 2026')
  })
})
