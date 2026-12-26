'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Circle, Clock, Eye, CheckCircle2, ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { changeIssueStatus } from '../../_actions/issue-actions'
import { useRouter } from 'next/navigation'
import { IssueStatus } from '@/lib/types'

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
  TODO: 'bg-white/5 hover:bg-white/10 text-white opacity-40 font-light',
  IN_PROGRESS: 'bg-white/10 hover:bg-white/15 text-white opacity-60 font-normal',
  IN_REVIEW: 'bg-white/10 hover:bg-white/15 text-white opacity-80 font-semibold',
  DONE: 'bg-white/15 hover:bg-white/20 text-white opacity-100 font-bold',
}

type Props = {
  issueId: string
  currentStatus: IssueStatus
}

const IssueStatusChanger = ({ issueId, currentStatus }: Props) => {
  const router = useRouter()
  const [isLoading, setIsLoading] = React.useState(false)

  const handleStatusChange = async (newStatus: IssueStatus) => {
    if (newStatus === currentStatus) return
    setIsLoading(true)

    try {
      const result = await changeIssueStatus(issueId, newStatus)
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success(result.message)
        router.refresh()
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className={`w-full justify-between ${statusColors[currentStatus]}`}
          disabled={isLoading}
        >
          <span className="flex items-center gap-2">
            {statusIcons[currentStatus]}
            {statusLabels[currentStatus]}
          </span>
          <ChevronDown className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-full">
        {(Object.keys(statusLabels) as IssueStatus[]).map((status) => (
          <DropdownMenuItem
            key={status}
            onClick={() => handleStatusChange(status)}
            disabled={status === currentStatus}
            className="cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {statusIcons[status]}
              {statusLabels[status]}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export default IssueStatusChanger
