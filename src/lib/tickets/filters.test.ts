import { describe, expect, it } from 'vitest'
import { hasTicketFilters, matchesTicketFilters, ticketFilterLabel } from './filters'

const ticket = {
  title: 'Login fails on Safari',
  number: 42,
  status: 'TODO',
  priority: 'CRITICAL',
  type: 'BUG',
  assignee: null as { clerkId: string } | null,
}

describe('ticket filters', () => {
  it('finds exactly the tickets Home asks someone to assign', () => {
    const f = { priority: 'CRITICAL', assignee: 'unassigned', status: 'OPEN' }
    expect(matchesTicketFilters(ticket, f)).toBe(true)
    expect(matchesTicketFilters({ ...ticket, status: 'DONE' }, f)).toBe(false)
    expect(matchesTicketFilters({ ...ticket, assignee: { clerkId: 'a' } }, f)).toBe(false)
    expect(matchesTicketFilters({ ...ticket, priority: 'HIGH' }, f)).toBe(false)
  })

  it('searches by title or ticket key', () => {
    expect(matchesTicketFilters(ticket, { q: ' safari ' }, 'APP')).toBe(true)
    expect(matchesTicketFilters(ticket, { q: 'app-42' }, 'APP')).toBe(true)
    expect(matchesTicketFilters(ticket, { q: 'checkout' }, 'APP')).toBe(false)
  })

  it('describes filters in words and never shows a user id', () => {
    expect(ticketFilterLabel('status', 'OPEN')).toBe('Not done')
    expect(ticketFilterLabel('assignee', 'unassigned')).toBe('Unassigned')
    expect(ticketFilterLabel('assignee', 'user_2abc')).toBe('One person')
    expect(hasTicketFilters({})).toBe(false)
    expect(hasTicketFilters({ q: 'x' })).toBe(true)
  })
})
