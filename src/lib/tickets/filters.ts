/** Filters for the Work list. They live in the URL, so links from Home and shared links open the same view. */

export const TICKET_FILTER_KEYS = ['q', 'status', 'assignee', 'priority', 'type'] as const
export type TicketFilterKey = (typeof TICKET_FILTER_KEYS)[number]
export type TicketFilters = Partial<Record<TicketFilterKey, string>>

/** Every status except Done. */
export const STATUS_OPEN = 'OPEN'
export const ASSIGNEE_NONE = 'unassigned'

export const FILTER_CHOICES = {
  status: [
    { value: STATUS_OPEN, label: 'Not done' },
    { value: 'TODO', label: 'To do' },
    { value: 'IN_PROGRESS', label: 'In progress' },
    { value: 'IN_REVIEW', label: 'In review' },
    { value: 'DONE', label: 'Done' },
  ],
  priority: [
    { value: 'CRITICAL', label: 'Critical' },
    { value: 'HIGH', label: 'High' },
    { value: 'MEDIUM', label: 'Medium' },
    { value: 'LOW', label: 'Low' },
  ],
  type: [
    { value: 'BUG', label: 'Bug' },
    { value: 'TASK', label: 'Task' },
    { value: 'STORY', label: 'Story' },
    { value: 'EPIC', label: 'Epic' },
    { value: 'SUBTASK', label: 'Subtask' },
  ],
} as const

export interface FilterableTicket {
  title: string
  number: number
  status: string
  priority: string
  type: string
  assignee: { clerkId: string } | null
}

export function hasTicketFilters(filters: TicketFilters | undefined): boolean {
  return TICKET_FILTER_KEYS.some((k) => Boolean(filters?.[k]))
}

export function matchesTicketFilters(
  ticket: FilterableTicket,
  filters: TicketFilters | undefined,
  projectKey = '',
): boolean {
  if (!filters) return true
  if (filters.status) {
    if (filters.status === STATUS_OPEN ? ticket.status === 'DONE' : ticket.status !== filters.status) return false
  }
  if (filters.priority && ticket.priority !== filters.priority) return false
  if (filters.type && ticket.type !== filters.type) return false
  if (filters.assignee) {
    const who = ticket.assignee?.clerkId ?? ASSIGNEE_NONE
    if (who !== filters.assignee) return false
  }
  const needle = filters.q?.trim().toLowerCase()
  if (needle && !`${projectKey}-${ticket.number} ${ticket.title}`.toLowerCase().includes(needle)) return false
  return true
}

/** Plain words for a filter, never a raw id or enum. */
export function ticketFilterLabel(key: TicketFilterKey, value: string): string {
  if (key === 'q') return `Search: ${value}`
  if (key === 'assignee') return value === ASSIGNEE_NONE ? 'Unassigned' : 'One person'
  return FILTER_CHOICES[key].find((c) => c.value === value)?.label ?? value
}
