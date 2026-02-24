'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Mail,
  FileText,
  Plus,
  CheckCircle2,
  Video,
  Calendar,
  GitBranch,
  Folder,
  AlertCircle,
  Zap,
} from 'lucide-react'
import { useState, useMemo } from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { differenceInMinutes } from 'date-fns'

interface QuickAction {
  label: string
  icon: any
  color: string
  href: string
  external?: boolean
  priority: number // Higher = more important
  onClick?: () => void
}

interface QuickActionsProps {
  nextMeeting?: {
    id: string
    startsAt: string
    description: string
  } | null
  overdueTasks?: number
  hasProjects?: boolean
  creditsLow?: boolean
}

export function QuickActions({
  nextMeeting,
  overdueTasks = 0,
  hasProjects = false,
  creditsLow = false,
}: QuickActionsProps) {
  const router = useRouter()
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  // Generate dynamic actions based on context
  const quickActions = useMemo(() => {
    const actions: QuickAction[] = []

    // URGENT: Meeting starting soon (within 15 mins)
    if (nextMeeting) {
      const minutesUntil = differenceInMinutes(new Date(nextMeeting.startsAt), new Date())
      if (minutesUntil > 0 && minutesUntil <= 15) {
        actions.push({
          label: `Join Meeting (${minutesUntil}m)`,
          icon: Video,
          color: '',
          href: `/dashboard/meeting/${nextMeeting.id}`,
          priority: 100,
        })
      }
    }

    // HIGH: Overdue tasks
    if (overdueTasks > 0) {
      actions.push({
        label: `${overdueTasks} Overdue Task${overdueTasks !== 1 ? 's' : ''}`,
        icon: AlertCircle,
        color: '',
        href: '/projects',
        priority: 90,
      })
    }

    // MEDIUM: Schedule meeting
    actions.push({
      label: 'Schedule Meeting',
      icon: Calendar,
      color: '',
      href: '/dashboard/meet-home',
      priority: 70,
    })

    // MEDIUM: Create workflow
    actions.push({
      label: 'New Workflow',
      icon: GitBranch,
      color: '',
      href: '/workflows',
      priority: 60,
    })

    // MEDIUM: Create project (if user has no projects)
    if (!hasProjects) {
      actions.push({
        label: 'Create Project',
        icon: Folder,
        color: '',
        href: '/projects',
        priority: 80,
      })
    }

    // LOW: Always available actions
    actions.push({
      label: 'New Task',
      icon: Plus,
      color: '',
      href: '/projects',
      priority: 50,
    })

    actions.push({
      label: 'Send Email',
      icon: Mail,
      color: '',
      href: 'https://mail.google.com/mail/u/0/#compose',
      external: true,
      priority: 40,
    })

    actions.push({
      label: 'Create Doc',
      icon: FileText,
      color: '',
      href: 'https://docs.google.com/document/create',
      external: true,
      priority: 30,
    })

    // Sort by priority and take top 6-8 actions
    return actions.sort((a, b) => b.priority - a.priority).slice(0, 8)
  }, [nextMeeting, overdueTasks, hasProjects, creditsLow])

  return (
    <Card className="col-span-12">
      <CardHeader className="flex-shrink-0">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Zap className="h-5 w-5" />
          Quick Actions
        </CardTitle>
        <CardDescription>Context-aware shortcuts to speed up your workflow</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {quickActions.map((action, index) => {
            const Icon = action.icon
            const isUrgent = action.priority >= 90
            const content = (
              <div
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                className={cn(
                  'flex flex-col items-center justify-center flex-1 min-w-[160px] py-4 px-6 rounded-lg border transition-all cursor-pointer whitespace-nowrap',
                  isUrgent ? 'bg-primary text-primary-foreground border-primary hover:bg-primary/90' : 'bg-muted/50 hover:bg-muted border-border',
                  hoveredIndex === index && 'scale-[1.02] shadow-md'
                )}
              >
                <Icon className="h-6 w-6 mb-2" />
                <span className="text-sm font-medium text-center leading-tight">{action.label}</span>
              </div>
            )

            if (action.onClick) {
              return (
                <div key={`${action.label}-${index}`} onClick={action.onClick}>
                  {content}
                </div>
              )
            }

            if (action.external) {
              return (
                <Link key={`${action.label}-${index}`} href={action.href} target="_blank" rel="noopener noreferrer">
                  {content}
                </Link>
              )
            }

            return (
              <Link key={`${action.label}-${index}`} href={action.href}>
                {content}
              </Link>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

