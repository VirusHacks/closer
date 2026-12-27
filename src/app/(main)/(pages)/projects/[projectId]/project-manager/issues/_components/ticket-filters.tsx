'use client'

import React, { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { AssignablePerson } from '../_actions/issue-actions'
import {
  ASSIGNEE_NONE,
  FILTER_CHOICES,
  TICKET_FILTER_KEYS,
  hasTicketFilters,
  type TicketFilterKey,
  type TicketFilters as Filters,
} from '@/lib/tickets/filters'

type Props = {
  filters: Filters
  people: AssignablePerson[]
  shown: number
  total: number
}

const selectClass =
  'h-9 rounded-md border border-white/20 bg-[#111111] px-2.5 text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'

/** Search and filters for the ticket list. State lives in the URL so a filtered view can be shared. */
export function TicketFilters({ filters, people, shown, total }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const [search, setSearch] = useState(filters.q ?? '')
  const typed = useRef(false)

  const apply = (key: TicketFilterKey, value: string) => {
    const next = new URLSearchParams()
    for (const k of TICKET_FILTER_KEYS) {
      const v = k === key ? value : k === 'q' ? search.trim() : filters[k]
      if (v) next.set(k, v)
    }
    const qs = next.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  // Search as you type, once typing pauses.
  useEffect(() => {
    if (!typed.current) return
    const timer = setTimeout(() => {
      typed.current = false
      apply('q', search.trim())
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  // Follow the URL when filters are cleared or changed elsewhere.
  useEffect(() => {
    if (!typed.current) setSearch(filters.q ?? '')
  }, [filters.q])

  return (
    <div className="space-y-2">
      <div role="search" className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-neutral-400" aria-hidden="true" />
          <Input
            type="search"
            aria-label="Search tickets by title or key"
            placeholder="Search title or key"
            value={search}
            onChange={(e) => {
              typed.current = true
              setSearch(e.target.value)
            }}
            className="h-9 border-white/20 bg-[#111111] pl-8 text-white"
          />
        </div>
        <select
          aria-label="Status"
          className={selectClass}
          value={filters.status ?? ''}
          onChange={(e) => apply('status', e.target.value)}
        >
          <option value="">Any status</option>
          {FILTER_CHOICES.status.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
        <select
          aria-label="Assignee"
          className={selectClass}
          value={filters.assignee ?? ''}
          onChange={(e) => apply('assignee', e.target.value)}
        >
          <option value="">Anyone</option>
          <option value={ASSIGNEE_NONE}>Unassigned</option>
          {people.map((p) => (
            <option key={p.userId} value={p.userId}>{p.name}</option>
          ))}
        </select>
        <select
          aria-label="Priority"
          className={selectClass}
          value={filters.priority ?? ''}
          onChange={(e) => apply('priority', e.target.value)}
        >
          <option value="">Any priority</option>
          {FILTER_CHOICES.priority.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
        <select
          aria-label="Type"
          className={selectClass}
          value={filters.type ?? ''}
          onChange={(e) => apply('type', e.target.value)}
        >
          <option value="">Any type</option>
          {FILTER_CHOICES.type.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
        {hasTicketFilters(filters) && (
          <button
            type="button"
            onClick={() => router.replace(pathname, { scroll: false })}
            className="inline-flex min-h-[36px] items-center px-1 text-sm text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Clear
          </button>
        )}
      </div>
      <p role="status" className="text-xs text-neutral-400">
        {hasTicketFilters(filters) ? `${shown} of ${total} tickets` : `${total} ticket${total === 1 ? '' : 's'}`}
      </p>
    </div>
  )
}
