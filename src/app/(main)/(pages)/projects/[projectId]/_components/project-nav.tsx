'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowLeft, Bug, Code2, Crown, DollarSign, LayoutDashboard, TrendingUp, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** One tab per role. `route` is the folder under /projects/[projectId]. */
export const ROLE_TABS: { route: string; label: string; hint: string; icon: LucideIcon }[] = [
  { route: 'project-manager', label: 'Manager', hint: 'Forecast, agents, plan and tickets', icon: LayoutDashboard },
  { route: 'developer', label: 'Developer', hint: 'Tickets that changed and why', icon: Code2 },
  { route: 'qa-tester', label: 'QA', hint: 'Bugs, testing work and quality risk', icon: Bug },
  { route: 'finance', label: 'Finance', hint: 'Cost, budget and the price of slipping', icon: DollarSign },
  { route: 'sales', label: 'Sales', hint: 'Promised dates and customers', icon: TrendingUp },
  { route: 'executives', label: 'Executive', hint: 'On track or not, in one line', icon: Crown },
]

type Section = { href: string; label: string; exact?: boolean; match?: string }

/** Second row: the pages inside a role area. Only roles with more than one page have one. */
const SECTIONS: Record<string, Section[]> = {
  'project-manager': [
    { href: '', label: 'Overview', exact: true },
    { href: '/delivery-engine', label: 'Forecast' },
    { href: '/network', label: 'Agents' },
    { href: '/board', label: 'Board' },
    { href: '/backlog', label: 'Backlog' },
    { href: '/issues', label: 'Tickets' },
    { href: '/timeline', label: 'Timeline' },
    { href: '/agent-collaboration', label: 'Workload' },
    { href: '/resource-planning', label: 'Resources' },
    { href: '/settings/team', label: 'Settings', match: '/settings' },
  ],
  sales: [
    { href: '', label: 'Overview', exact: true },
    { href: '/customers', label: 'Customers' },
    { href: '/new-leads', label: 'New leads' },
    { href: '/orders', label: 'Orders' },
    { href: '/revenue', label: 'Revenue' },
    { href: '/assistant', label: 'Assistant' },
  ],
}

const SETTINGS: Section[] = [
  { href: '/settings/team', label: 'Team' },
  { href: '/settings/jira', label: 'Jira' },
  { href: '/settings/workflow', label: 'Workflow' },
]

type Props = {
  projectId: string
  name: string
  projectKey: string
  /** The signed-in person's own role route, marked "You" on its tab. */
  myRoute: string | null
}

export function ProjectNav({ projectId, name, projectKey, myRoute }: Props) {
  const pathname = usePathname() ?? ''
  const base = `/projects/${projectId}`
  const activeRole = ROLE_TABS.find((t) => pathname === `${base}/${t.route}` || pathname.startsWith(`${base}/${t.route}/`))
  const sections = activeRole ? SECTIONS[activeRole.route] : undefined
  const roleBase = activeRole ? `${base}/${activeRole.route}` : base
  const inSettings = activeRole?.route === 'project-manager' && pathname.startsWith(`${roleBase}/settings`)

  const isActive = (s: Section) => {
    const target = `${roleBase}${s.match ?? s.href}`
    return s.exact ? pathname === target : pathname === target || pathname.startsWith(`${target}/`)
  }

  return (
    <nav aria-label="Project" className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur-lg">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-6 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Projects
          </Link>
          <span className="text-muted-foreground" aria-hidden>/</span>
          <span className="truncate text-sm font-semibold">{name}</span>
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{projectKey}</span>
        </div>

        <div aria-label="View as" className="-mb-px flex items-center gap-1 overflow-x-auto">
          {ROLE_TABS.map((t) => {
            const active = activeRole?.route === t.route
            const Icon = t.icon
            return (
              <Link
                key={t.route}
                href={`${base}/${t.route}`}
                aria-current={active ? 'page' : undefined}
                title={t.hint}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 pb-2.5 sm:px-3 pt-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  active
                    ? 'border-primary font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span className={cn(!active && 'sr-only sm:not-sr-only')}>{t.label}</span>
                {myRoute === t.route && (
                  <span className={cn('rounded-full bg-primary/15 px-1.5 text-[10px] font-medium text-primary', !active && 'hidden sm:inline')}>
                    You
                  </span>
                )}
              </Link>
            )
          })}
        </div>
      </div>

      {sections && (
        <div className="flex items-center gap-1 overflow-x-auto border-t px-6 py-1.5">
          {sections.map((s) => (
            <Link
              key={s.label}
              href={`${roleBase}${s.href}`}
              aria-current={isActive(s) ? 'page' : undefined}
              className={cn(
                'shrink-0 rounded-md px-2.5 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isActive(s) ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {s.label}
            </Link>
          ))}
          {inSettings && (
            <>
              <span className="mx-2 h-4 w-px shrink-0 bg-border" aria-hidden />
              {SETTINGS.map((s) => (
                <Link
                  key={s.label}
                  href={`${roleBase}${s.href}`}
                  aria-current={isActive(s) ? 'page' : undefined}
                  className={cn(
                    'shrink-0 rounded-md px-2 py-1 text-xs transition-colors',
                    isActive(s) ? 'bg-primary/15 font-medium text-primary' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {s.label}
                </Link>
              ))}
            </>
          )}
        </div>
      )}
    </nav>
  )
}
