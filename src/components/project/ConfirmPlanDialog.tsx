'use client'

import React from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useReturnFocus } from './use-return-focus'
import type { PlanObjection } from './PlanCard'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  kind: string
  ticketsCount?: number
  targetSprintName: string
  objections?: PlanObjection[]
  jiraWriteBackEnabled: boolean
  jiraDeferVersionName: string
  onConfirm: () => void
}

/**
 * The one confirmation every plan goes through before it is applied, recommended or not.
 * Says what will change, whether Jira changes, and repeats any objection.
 */
export function ConfirmPlanDialog({
  open,
  onOpenChange,
  title,
  kind,
  ticketsCount = 0,
  targetSprintName,
  objections = [],
  jiraWriteBackEnabled,
  jiraDeferVersionName,
  onConfirm,
}: Props) {
  const returnFocus = useReturnFocus()
  const movesTickets = kind === 'REDUCE_SCOPE' && ticketsCount > 0
  const tickets = `${ticketsCount} ticket${ticketsCount === 1 ? '' : 's'}`

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent {...returnFocus} className="border-white/20 bg-[#111111] text-white">
        <AlertDialogHeader>
          <AlertDialogTitle>Apply this plan?</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2 text-left text-neutral-300">
            <span className="block font-medium text-white">{title}</span>
            {movesTickets && (
              <span className="block">
                {tickets} will move to <strong className="text-white">{targetSprintName}</strong>.
              </span>
            )}
            {objections.map((o) => (
              <span key={o.role} className="block text-amber-200">
                {o.role} objects: {o.reason}
              </span>
            ))}
            <span className="block">
              {!movesTickets
                ? 'This plan moves no tickets, so nothing changes in Jira.'
                : jiraWriteBackEnabled
                  ? `Jira changes too: the fix version of these tickets becomes "${jiraDeferVersionName}".`
                  : 'This changes Closer only. Jira stays as it is.'}
            </span>
            <span className="block">You can undo it afterwards.</span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-white/20 bg-transparent text-white hover:bg-white/10">
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-white text-black hover:bg-neutral-200">
            {movesTickets ? `Move ${tickets}` : 'Apply this plan'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
