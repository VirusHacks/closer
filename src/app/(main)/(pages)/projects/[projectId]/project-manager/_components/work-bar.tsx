'use client'

import React, { useEffect } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { CalendarDays, LayoutGrid, List, ListChecks, Plus } from 'lucide-react'
import { WORK_VIEW_STORAGE_KEY } from '../../_components/project-nav'
import { TICKET_FILTER_KEYS, ticketFilterLabel, type TicketFilterKey } from '@/lib/tickets/filters'
import { cn } from '@/lib/utils'

export type WorkView = 'board' | 'backlog' | 'issues' | 'timeline'

const VIEWS: Array<{ id: WorkView; label: string; icon: typeof LayoutGrid; supportsFilters: boolean }> = [
  { id: 'board', label: 'Board', icon: LayoutGrid, supportsFilters: false },
  { id: 'backlog', label: 'Backlog', icon: ListChecks, supportsFilters: false },
  { id: 'issues', label: 'List', icon: List, supportsFilters: true },
  { id: 'timeline', label: 'Timeline', icon: CalendarDays, supportsFilters: false },
]

type Props = {
  projectId: string
  activeView: WorkView
}

/**
 * Shared Work view switch (section 7.3): Board, Backlog, List, Timeline + one "New ticket" button.
 * Remembers last view in localStorage and preserves URL filters across view switches.
 */
export function WorkBar({ projectId, activeView }: Props) {
  const searchParams = useSearchParams()

  useEffect(() => {
    try {
      window.localStorage.setItem(WORK_VIEW_STORAGE_KEY, activeView)
    } catch {
      // ignore storage errors
    }
  }, [activeView])

  const preservedParams = new URLSearchParams()
  const activeFilters: Array<{ key: TicketFilterKey; value: string }> = []
  for (const key of TICKET_FILTER_KEYS) {
    const val = searchParams?.get(key)
    if (val) {
      preservedParams.set(key, val)
      activeFilters.push({ key, value: val })
    }
  }
  const qs = preservedParams.toString() ? `?${preservedParams.toString()}` : ''
  const currentMeta = VIEWS.find((v) => v.id === activeView)

  return (
    <div className="border-b border-white/10 bg-[#0A0A0A] px-4 py-3 sm:px-6 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Work views"
          className="flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-white/15 bg-[#111111] p-1"
        >
          {VIEWS.map((view) => {
            const Icon = view.icon
            const active = view.id === activeView
            return (
              <Link
                key={view.id}
                aria-current={active ? 'page' : undefined}
                href={`/projects/${projectId}/project-manager/${view.id}${qs}`}
                className={cn(
                  'inline-flex min-h-[30px] items-center gap-1.5 rounded-md px-3 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                  active
                    ? 'bg-white font-medium text-black'
                    : 'text-neutral-300 hover:bg-white/10 hover:text-white',
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{view.label}</span>
              </Link>
            )
          })}
        </nav>

        <Link
          href={`/projects/${projectId}/project-manager/issues/new`}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-white px-3.5 py-1.5 text-sm font-medium text-black hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New ticket</span>
        </Link>
      </div>

      {/* The list shows its own filter controls; other views keep the filters but can't use them. */}
      {activeFilters.length > 0 && !currentMeta?.supportsFilters && (
        <p className="text-xs text-neutral-400">
          {activeFilters.map((f) => ticketFilterLabel(f.key, f.value)).join(', ')}:{' '}
          filters only apply in{' '}
          <Link
            href={`/projects/${projectId}/project-manager/issues${qs}`}
            className="text-neutral-200 underline underline-offset-4 hover:text-white"
          >
            List
          </Link>
          .
        </p>
      )}
    </div>
  )
}
