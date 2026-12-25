import { describe, expect, it, vi } from 'vitest'
import { chooseLink, linkScore, type OpenItemRef } from './link'
import type { IncomingMessage, RequestCandidate } from './types'

const baseTime = new Date('2026-12-25T10:00:00Z')

const priyaItem: OpenItemRef = {
  id: 'item-1',
  title: 'Move website launch to Jan 9',
  ask: 'Move the website launch from Jan 2 to Jan 9 and update the banner.',
  requesterName: 'Priya Sharma',
  requesterAddress: 'priya@northwind.example',
  jiraKey: 'NW-42',
  threadRefs: ['gmail-thr-100'],
  updatedAt: new Date('2026-12-25T09:00:00Z'),
}

function mkMsg(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    provider: 'gmail',
    externalId: 'm2',
    threadRef: 'other-thr',
    author: 'Priya Sharma',
    authorAddress: 'priya@northwind.example',
    sentAt: baseTime,
    text: 'Follow up',
    fromMe: false,
    ...overrides,
  }
}

function mkCand(overrides: Partial<RequestCandidate> = {}): RequestCandidate {
  return {
    externalId: 'm2',
    isRequest: true,
    ask: 'Follow up',
    requesterName: 'Priya Sharma',
    dueAt: null,
    kind: 'code',
    jiraKeys: [],
    ...overrides,
  }
}

describe('linkScore and chooseLink', () => {
  it('scores 1.0 for the same Gmail thread and links immediately without tieBreak', async () => {
    const tieBreak = vi.fn()
    const m = mkMsg({ threadRef: 'gmail-thr-100' })
    const c = mkCand()
    expect(linkScore(priyaItem, m, c)).toBe(1.0)
    const id = await chooseLink([priyaItem], m, c, { tieBreak })
    expect(id).toBe('item-1')
    expect(tieBreak).not.toHaveBeenCalled()
  })

  it('scores 0.95 for a matching Jira key and links immediately', async () => {
    const tieBreak = vi.fn()
    const m = mkMsg({
      provider: 'slack',
      threadRef: 'D1:1735100000.000100',
      authorAddress: 'U_PRIYA',
    })
    const c = mkCand({ jiraKeys: ['NW-42'] })
    expect(linkScore(priyaItem, m, c)).toBe(0.95)
    const id = await chooseLink([priyaItem], m, c, { tieBreak })
    expect(id).toBe('item-1')
    expect(tieBreak).not.toHaveBeenCalled()
  })

  it('scores >= 0.5 for same requester with overlapping topic and delegates to tieBreak', async () => {
    const tieBreak = vi.fn(async (cands: OpenItemRef[]) => cands[0]?.id ?? null)
    const itemNoJira: OpenItemRef = { ...priyaItem, jiraKey: null }
    const m = mkMsg({
      provider: 'slack',
      threadRef: 'D1:1735100000.000200',
      authorAddress: 'priya@northwind.example',
      text: 'can we push the launch to the 9th?',
    })
    const c = mkCand({ ask: 'can we push the launch to the 9th?' })

    const score = linkScore(itemNoJira, m, c)
    expect(score).toBeGreaterThanOrEqual(0.5)
    expect(score).toBeLessThan(0.9)

    const id = await chooseLink([itemNoJira], m, c, { tieBreak })
    expect(tieBreak).toHaveBeenCalledTimes(1)
    expect(id).toBe('item-1')
  })

  it('scores 0 for a different person on an unrelated topic and skips tieBreak', async () => {
    const tieBreak = vi.fn()
    const m = mkMsg({
      author: 'Marcus Lee',
      authorAddress: 'marcus@other.example',
      text: 'Please review the Q4 payroll spreadsheet.',
    })
    const c = mkCand({
      requesterName: 'Marcus Lee',
      ask: 'Review the Q4 payroll spreadsheet',
    })
    expect(linkScore(priyaItem, m, c)).toBe(0)
    const id = await chooseLink([priyaItem], m, c, { tieBreak })
    expect(id).toBeNull()
    expect(tieBreak).not.toHaveBeenCalled()
  })
})
