import type { IncomingMessage } from './types'

const AUTOMATED_SENDER_RE =
  /^(no-?reply|noreply|do-?not-?reply|donotreply|notifications?|mailer-daemon|postmaster|automated|auto-confirm|bounces?)[+@]/i

const AUTOMATED_SUBJECT_RE =
  /\b(security alert|sign-in|signin|new login|verification code|one-time (?:code|passcode|password)|passcode|your receipt|payment receipt|order confirmation|reset your password|confirm your email|2fa|two-factor)\b|^invitation:|^(accepted|declined|tentative|updated invitation|canceled event):/i

const AUTOMATED_GMAIL_LABELS = new Set([
  'CATEGORY_PROMOTIONS',
  'CATEGORY_UPDATES',
  'CATEGORY_SOCIAL',
  'CATEGORY_FORUMS',
  'SPAM',
  'TRASH',
])

/**
 * Returns true if the message is automated, promotional, self-sent, or from a bot
 * and must never become a work item.
 */
export function isAutomatedMessage(m: IncomingMessage): boolean {
  if (m.fromMe) return true

  const addr = (m.authorAddress || '').trim().toLowerCase()
  if (addr && AUTOMATED_SENDER_RE.test(addr)) return true

  if (m.headers) {
    for (const [k, v] of Object.entries(m.headers)) {
      const key = k.toLowerCase()
      if (key === 'list-unsubscribe' && v) return true
      if (key === 'auto-submitted' && v && v.toLowerCase() !== 'no') return true
      if (key === 'precedence' && /^(bulk|list|junk|auto_reply)$/i.test(v.trim())) return true
    }
  }

  if (m.labels && m.labels.length > 0) {
    for (const label of m.labels) {
      if (label === 'bot') return true
      if (AUTOMATED_GMAIL_LABELS.has(label)) return true
    }
  }

  if (m.subject && AUTOMATED_SUBJECT_RE.test(m.subject)) {
    return true
  }

  return false
}

const CODE_AFTER_KEYWORD_RE =
  /(\b(?:verification|security|login|sign-?in|one-time|auth(?:entication)?|confirmation)?\s*(?:code|otp|passcode|pin)\b(?:\s*(?:is|:|-|–|—))?\s*)(\b\d{4,8}\b)/gi

const CODE_BEFORE_KEYWORD_RE =
  /(\b\d{4,8}\b)(\s+(?:is\s+your\s+(?:[\w-]+\s+){0,2})?(?:code|otp|passcode|verification)\b)/gi

/**
 * Replaces 4-8 digit verification/OTP/passcode numbers with `[code]` so codes are
 * never sent to an LLM or stored in a brief.
 */
export function redactCodes(text: string): string {
  return text
    .replace(CODE_AFTER_KEYWORD_RE, '$1[code]')
    .replace(CODE_BEFORE_KEYWORD_RE, '[code]$2')
}
