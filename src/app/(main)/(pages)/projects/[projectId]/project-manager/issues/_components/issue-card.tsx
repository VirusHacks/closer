'use client'

import React from 'react'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  Archive,
  Bug,
  Zap,
  BookOpen,
  CheckSquare,
  Layers,
  MoreHorizontal,
  ArrowUp,
  ArrowDown,
  Minus,
  AlertTriangle,
  Circle,
  Clock,
  CheckCircle2,
  Eye,
} from 'lucide-react'
import { toast } from 'sonner'
import { archiveIssue, assignIssue, changeIssueStatus, type AssignablePerson } from '../_actions/issue-actions'
import { useRouter } from 'next/navigation'
import { IssueType, IssueStatus, IssuePriority } from '@/lib/types'

const issueTypeIcons: Record<IssueType, React.ReactNode> = {
  EPIC: <Zap className="h-4 w-4 text-white opacity-100" />,
  STORY: <BookOpen className="h-4 w-4 text-white opacity-80" />,
  TASK: <CheckSquare className="h-4 w-4 text-white opacity-60" />,
  BUG: <Bug className="h-4 w-4 text-white opacity-90" />,
  SUBTASK: <Layers className="h-4 w-4 text-white opacity-40" />,
}

const priorityIcons: Record<IssuePriority, React.ReactNode> = {
  LOW: <ArrowDown className="h-4 w-4 text-white opacity-40 font-light" />,
  MEDIUM: <Minus className="h-4 w-4 text-white opacity-60 font-normal" />,
  HIGH: <ArrowUp className="h-4 w-4 text-white opacity-80 font-semibold" />,
  CRITICAL: <AlertTriangle className="h-4 w-4 text-white opacity-100 font-bold" />,
}

const statusIcons: Record<IssueStatus, React.ReactNode> = {
  TODO: <Circle className="h-4 w-4 text-white opacity-40" />,
  IN_PROGRESS: <Clock className="h-4 w-4 text-white opacity-60" />,
  IN_REVIEW: <Eye className="h-4 w-4 text-white opacity-80" />,
  DONE: <CheckCircle2 className="h-4 w-4 text-white opacity-100" />,
}

const statusLabels: Record<IssueStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  IN_REVIEW: 'In Review',
  DONE: 'Done',
}

const statusColors: Record<IssueStatus, string> = {
  TODO: 'bg-white/5 text-white font-light',
  IN_PROGRESS: 'bg-white/10 text-white font-normal',
  IN_REVIEW: 'bg-white/10 text-white font-semibold',
  DONE: 'bg-white/15 text-white font-bold',
}

type Props = {
  id: string
  number: number
  title: string
  description: string | null
  type: IssueType
  status: IssueStatus
  priority: IssuePriority
  projectId: string
  projectKey: string
  assignee: {
    clerkId: string
    name: string | null
    email: string
    profileImage: string | null
  } | null
  subtaskCount?: number
  inRecommendedPlan?: boolean
  people?: AssignablePerson[]
  canEdit?: boolean
  canManage?: boolean
}

const IssueCard = ({
  id,
  number,
  title,
  description,
  type,
  status,
  priority,
  projectId,
  projectKey,
  assignee,
  subtaskCount = 0,
  inRecommendedPlan = false,
  people = [],
  canEdit = false,
  canManage = false,
}: Props) => {
  const router = useRouter()

  const handleAssign = async (userId: string | null) => {
    const result = await assignIssue(id, userId)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(result.message)
      router.refresh()
    }
  }

  const handleArchive = async () => {
    const result = await archiveIssue(id)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(result.message)
      router.refresh()
    }
  }

  const handleStatusChange = async (newStatus: IssueStatus) => {
    const result = await changeIssueStatus(id, newStatus)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(result.message)
      router.refresh()
    }
  }

  const issueKey = `${projectKey}-${number}`

  return (
    <Card className="flex w-full flex-wrap items-center justify-between hover:border-primary/50 transition-colors sm:flex-nowrap">
      <CardHeader className="flex min-w-0 basis-full flex-row items-center gap-4 space-y-0 p-4 sm:flex-1 sm:basis-0">
        <div className="flex items-center gap-3">
          {issueTypeIcons[type]}
        </div>
        <Link
          href={`/projects/${projectId}/project-manager/issues/${id}`}
          className="flex-1 min-w-0"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-sm text-muted-foreground">
              {issueKey}
            </span>
            <CardTitle className="text-base truncate">{title}</CardTitle>
          </div>
          {description && (
            <CardDescription className="mt-1 line-clamp-1">
              {description}
            </CardDescription>
          )}
          {subtaskCount > 0 && (
            <span className="text-xs text-muted-foreground mt-1">
              {subtaskCount} subtask{subtaskCount > 1 ? 's' : ''}
            </span>
          )}
        </Link>
      </CardHeader>

      <div className="flex w-full items-center justify-end gap-3 px-4 pb-3 sm:w-auto sm:py-4">
        {inRecommendedPlan && (
          <Link
            href={`/projects/${projectId}/project-manager/plan`}
            className="inline-flex min-h-[24px] items-center rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            In recommended plan
          </Link>
        )}
        {/* Priority */}
        <div className="flex items-center" title={`Priority: ${priority}`}>
          {priorityIcons[priority]}
          <span className="sr-only">Priority: {priority.toLowerCase()}</span>
        </div>

        {/* Status Badge */}
        <Badge variant="secondary" className={statusColors[status]}>
          <span className="flex items-center gap-1">
            {statusIcons[status]}
            <span>{statusLabels[status]}</span>
          </span>
        </Badge>

        {/* Assignee */}
        {assignee ? (
          <Avatar className="h-7 w-7" title={assignee.name || assignee.email}>
            <AvatarImage src={assignee.profileImage || undefined} />
            <AvatarFallback className="text-xs">
              {(assignee.name || assignee.email).charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        ) : (
          <span className="text-xs text-neutral-400">Unassigned</span>
        )}

        {/* Actions Menu */}
        {canEdit && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Actions for {projectKey}-{number}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Assign to</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                {people.map((p) => (
                  <DropdownMenuItem
                    key={p.userId}
                    onClick={() => handleAssign(p.userId)}
                    disabled={p.userId === assignee?.clerkId}
                  >
                    {p.name}
                  </DropdownMenuItem>
                ))}
                {assignee && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => handleAssign(null)}>Unassign</DropdownMenuItem>
                  </>
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Change status</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {(Object.keys(statusLabels) as IssueStatus[]).map((s) => (
                  <DropdownMenuItem
                    key={s}
                    onClick={() => handleStatusChange(s)}
                    disabled={s === status}
                  >
                    <span className="flex items-center gap-2">
                      {statusIcons[s]}
                      {statusLabels[s]}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {canManage && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleArchive}
                  className="text-destructive"
                >
                  <Archive className="mr-2 h-4 w-4" />
                  Archive
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        )}
      </div>
    </Card>
  )
}

export default IssueCard
