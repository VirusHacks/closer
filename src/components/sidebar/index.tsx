'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React from 'react'
import { clsx } from 'clsx'
import { BookOpen, Code2, CreditCard, Inbox, LayoutDashboard, Plug, Settings } from 'lucide-react'
import { ModeToggle } from '@/components/global/mode-toggle'

const NAV = [
  { name: 'Dashboard', href: '/dashboard', Icon: LayoutDashboard },
  { name: 'Work', href: '/work', Icon: Inbox },
  { name: 'Connections', href: '/connections', Icon: Plug },
  { name: 'Editor', href: '/settings/editor', Icon: Code2 },
  { name: 'Settings', href: '/settings', Icon: Settings },
  { name: 'Billing', href: '/billing', Icon: CreditCard },
]

/** App sidebar: labelled links on desktop, icons only on narrow screens. */
const Sidebar = () => {
  const pathName = usePathname()
  const isActive = (href: string) => pathName === href || (href !== '/settings' && pathName.startsWith(href + '/'))

  return (
    <nav aria-label="Main" className="flex h-screen w-16 shrink-0 flex-col border-r border-border/60 bg-background py-4 md:w-56">
      <Link href="/dashboard" className="mb-6 flex items-center gap-2 px-5 text-lg font-bold tracking-tight">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden className="shrink-0">
            <path d="M20.5 12a8.5 8.5 0 1 1-3.2-6.64" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M8.5 12.2l2.6 2.6 6.4-6.6" fill="none" stroke="#22c55e" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        <span className="hidden md:inline">closer</span>
      </Link>
      <ul className="flex flex-1 flex-col gap-1 px-2">
        {NAV.map(({ name, href, Icon }) => {
          const active = isActive(href)
          return (
            <li key={href}>
              <Link
                href={href}
                title={name}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                <span className="hidden md:inline">{name}</span>
              </Link>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-col gap-2 px-2">
        <a
          href="https://github.com/VirusHacks/closer#readme"
          title="Docs"
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <BookOpen className="h-[18px] w-[18px] shrink-0" aria-hidden />
          <span className="hidden md:inline">Docs</span>
        </a>
        <div className="px-1.5">
          <ModeToggle />
        </div>
      </div>
    </nav>
  )
}

export default Sidebar
