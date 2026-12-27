'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { assignIssue, type AssignablePerson } from '../../_actions/issue-actions'

type Props = {
  issueId: string
  assignee: AssignablePerson | null
  people: AssignablePerson[]
}

export function IssueAssigneePicker({ issueId, assignee, people }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  // An imported ticket can belong to someone who isn't a member here; keep them visible.
  const options = assignee && !people.some((p) => p.userId === assignee.userId) ? [assignee, ...people] : people

  return (
    <select
      aria-label="Assignee"
      value={assignee?.userId ?? ''}
      disabled={isPending}
      onChange={(e) => {
        const next = e.target.value || null
        startTransition(async () => {
          const result = await assignIssue(issueId, next)
          if (result.error) toast.error(result.error)
          else toast.success(result.message)
          router.refresh()
        })
      }}
      className="h-9 w-full rounded-md border border-white/20 bg-[#111111] px-2.5 text-sm text-white disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      <option value="">Unassigned</option>
      {options.map((p) => (
        <option key={p.userId} value={p.userId}>
          {p.name}
        </option>
      ))}
    </select>
  )
}
