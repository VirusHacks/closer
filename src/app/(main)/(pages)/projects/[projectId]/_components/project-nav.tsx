'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Bug,
  ChevronDown,
  Code2,
  Crown,
  DollarSign,
  LayoutDashboard,
  Settings,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

export const WORK_VIEW_STORAGE_KEY = 'closer.work.lastView'

/** One entry per role. `route` is the folder under /projects/[projectId]. */
export const ROLE_TABS: {
  route: string
  label: string
  hint: string
  icon: LucideIcon
}[] = [
  {
    route: 'project-manager',
    label: 'Manager',
    hint: 'Home, Plan, Work and Team',
    icon: LayoutDashboard,
  },
  {
    route: 'developer',
    label: 'Developer',
    hint: 'Your work and what changed',
    icon: Code2,
  },
  {
    route: 'qa-tester',
    label: 'QA',
    hint: 'Ready to test and open bugs',
    icon: Bug,
  },
  {
    route: 'finance',
    label: 'Finance',
    hint: 'Budget and cost odds',
    icon: DollarSign,
  },
  {
    route: 'sales',
    label: 'Sales',
    hint: 'Promises and dates you can give',
    icon: TrendingUp,
  },
  {
    route: 'executives',
    label: 'Executive',
    hint: 'Are we on track?',
    icon: Crown,
  },
]

type Section = {
  id: string
  href: string
  label: string
  exact?: boolean
  matchPrefixes?: string[]
}

const MANAGER_SECTIONS: Section[] = [
  { id: 'home', href: '', label: 'Home', exact: true },
  {
    id: 'plan',
    href: '/plan',
    label: 'Plan',
    matchPrefixes: ['/plan', '/delivery-engine', '/network'],
  },
  {
    id: 'work',
    href: '/board',
    label: 'Work',
    matchPrefixes: ['/board', '/backlog', '/issues', '/timeline'],
  },
  {
    id: 'team',
    href: '/team',
    label: 'Team',
    matchPrefixes: ['/team', '/agent-collaboration', '/resource-planning'],
  },
]

const SETTINGS_SECTIONS: Section[] = [
  { id: 'team', href: '/settings/team', label: 'Members' },
  { id: 'jira', href: '/settings/jira', label: 'Jira' },
  { id: 'workflow', href: '/settings/workflow', label: 'Workflow' },
  { id: 'contract', href: '/settings/contract', label: 'Contract and budget' },
]

type Props = {
  projectId: string
  name: string
  projectKey: string
  myRoute: string | null
  pendingDecisionsCount?: number
  isReplay?: boolean
}

export function ProjectNav({
  projectId,
  name,
  projectKey,
  myRoute,
  pendingDecisionsCount = 0,
  isReplay = false,
}: Props) {
  const pathname = usePathname() ?? ''
  const router = useRouter()
  const base = `/projects/${projectId}`
  const [lastWorkView, setLastWorkView] = useState<'board' | 'backlog' | 'issues' | 'timeline'>('board')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(WORK_VIEW_STORAGE_KEY)
      if (saved === 'board' || saved === 'backlog' || saved === 'issues' || saved === 'timeline') {
        setLastWorkView(saved)
      }
    } catch {
      // ignore storage errors
    }
  }, [pathname])

  const activeRole =
    ROLE_TABS.find((t) => pathname === `${base}/${t.route}` || pathname.startsWith(`${base}/${t.route}/`)) ??
    ROLE_TABS[0]

  const isManager = activeRole.route === 'project-manager'
  const roleBase = `${base}/${activeRole.route}`
  const inSettings = isManager && pathname.startsWith(`${roleBase}/settings`)

  const isSectionActive = (s: Section) => {
    if (s.exact) return pathname === roleBase || pathname === `${roleBase}/`
    const prefixes = s.matchPrefixes ?? [s.href]
    return prefixes.some((p) => pathname === `${roleBase}${p}` || pathname.startsWith(`${roleBase}${p}/`))
  }

  return (
    <nav
      aria-label="Project"
      className="sticky top-0 z-20 border-b border-white/15 bg-[#0A0A0A]/95 backdrop-blur-lg"
    >
      {/* Row 1: Projects / Name KEY [Replay] — View as menu — Settings gear */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/projects"
            className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-sm text-neutral-400 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Projects</span>
          </Link>
          <span className="text-neutral-600" aria-hidden="true">
            /
          </span>
          <span className="truncate text-sm font-semibold text-white">{name}</span>
          <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-neutral-300">
            {projectKey}
          </span>
          {isReplay && (
            <span className="hidden sm:inline-flex shrink-0 items-center rounded-full border border-white/20 bg-white/5 px-2.5 py-0.5 text-xs text-neutral-300">
              Replay of a past release
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`View as ${activeRole.label}`}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-white/15 bg-[#111111] px-3 py-1.5 text-sm text-neutral-200 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span className="text-neutral-400">View as:</span>
                <span className="font-medium text-white">
                  {activeRole.label}
                  {myRoute === activeRole.route ? ' (you)' : ''}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 border-white/15 bg-[#111111] text-white">
              {ROLE_TABS.map((role) => {
                const Icon = role.icon
                const isSelected = role.route === activeRole.route
                return (
                  <DropdownMenuItem
                    key={role.route}
                    onSelect={() => router.push(`${base}/${role.route}`)}
                    className={cn(
                      'flex items-center justify-between gap-2 cursor-pointer focus:bg-white/10 focus:text-white',
                      isSelected && 'bg-white/10 font-medium',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-neutral-300" aria-hidden="true" />
                      <span className="flex flex-col">
                        <span>
                          {role.label}
                          {myRoute === role.route ? ' (you)' : ''}
                        </span>
                        <span className="text-xs font-normal text-neutral-400">{role.hint}</span>
                      </span>
                    </span>
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <Link
            href={`${base}/project-manager/settings/team`}
            aria-label="Project settings"
            aria-current={inSettings ? 'page' : undefined}
            className={cn(
              'inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/15 text-neutral-300 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
              inSettings && 'bg-white/15 text-white border-white/30',
            )}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Mobile replay badge */}
      {isReplay && (
        <div className="px-4 pb-2 sm:hidden">
          <span className="inline-flex items-center rounded-full border border-white/20 bg-white/5 px-2.5 py-0.5 text-xs text-neutral-300">
            Replay of a past release
          </span>
        </div>
      )}

      {/* Row 2: Manager ONLY (4 tabs: Home, Plan, Work, Team) */}
      {isManager && (
        <div className="flex items-center gap-1 overflow-x-auto border-t border-white/10 px-4 py-1.5 sm:px-6">
          {MANAGER_SECTIONS.map((s) => {
            const href = s.id === 'work' ? `${roleBase}/${lastWorkView}` : `${roleBase}${s.href}`
            const active = !inSettings && isSectionActive(s)
            return (
              <Link
                key={s.id}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-[32px] shrink-0 items-center gap-2 rounded-md px-3 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                  active
                    ? 'bg-white/15 font-medium text-white'
                    : 'text-neutral-400 hover:bg-white/5 hover:text-white',
                )}
              >
                <span>{s.label}</span>
                {s.id === 'plan' && pendingDecisionsCount > 0 && (
                  <span
                    aria-label={`${pendingDecisionsCount} decision${pendingDecisionsCount === 1 ? '' : 's'} waiting`}
                    className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-white px-1.5 text-xs font-semibold text-black tabular-nums"
                  >
                    {pendingDecisionsCount}
                  </span>
                )}
              </Link>
            )
          })}
        </div>
      )}

      {/* Settings gets its own row, so its pages aren't mistaken for the four main tabs */}
      {inSettings && (
        <div className="flex items-center gap-1 overflow-x-auto border-t border-white/10 px-4 py-1.5 sm:px-6">
          <span className="shrink-0 px-3 text-sm text-neutral-400">Settings</span>
          {SETTINGS_SECTIONS.map((s) => {
            const active = isSectionActive(s)
            return (
              <Link
                key={s.id}
                href={`${roleBase}${s.href}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-[32px] shrink-0 items-center rounded-md px-3 py-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                  active
                    ? 'bg-white/15 font-medium text-white'
                    : 'text-neutral-400 hover:bg-white/5 hover:text-white',
                )}
              >
                {s.label}
              </Link>
            )
          })}
        </div>
      )}
    </nav>
  )
}
