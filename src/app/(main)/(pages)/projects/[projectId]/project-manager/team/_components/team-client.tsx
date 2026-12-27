'use client'

import React, { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Metric } from '@/components/project'
import type { Evidence } from '@/lib/evidence/types'
import { updateTeamMemberAllocationAction } from '../_actions/team-capacity-actions'

export interface TeamPersonRow {
  userId: string
  name: string
  role: string
  openCount: number
  inProgressCount: number
  finishedEvidence: Evidence
  loadEvidence: Evidence
  hasAllocation: boolean
  allocatedHours: number | null
  capacityHours: number | null
  hourlyRate: number | null
  overByHours: number | null
}

type Props = {
  projectId: string
  rows: TeamPersonRow[]
  overCount: number
  enteredCount: number
  canEditRates: boolean
}

export function TeamClient({
  projectId,
  rows,
  overCount,
  enteredCount,
  canEditRates,
}: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [editingUserId, setEditingUserId] = useState<string | null>(null)
  const [plannedInput, setPlannedInput] = useState('')
  const [capacityInput, setCapacityInput] = useState('')
  const [rateInput, setRateInput] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [liveMsg, setLiveMsg] = useState('')

  const startEdit = (row: TeamPersonRow) => {
    setErrorMsg(null)
    setEditingUserId(row.userId)
    setPlannedInput(row.allocatedHours !== null ? String(row.allocatedHours) : '32')
    setCapacityInput(row.capacityHours !== null ? String(row.capacityHours) : '40')
    setRateInput(row.hourlyRate ? String(row.hourlyRate) : '')
  }

  const handleSave = (userId: string) => {
    setErrorMsg(null)
    const allocatedHours = Number(plannedInput)
    const totalCapacityHours = Number(capacityInput)
    const hourlyRate = rateInput.trim() !== '' ? Number(rateInput) : null

    if (!Number.isFinite(allocatedHours) || allocatedHours < 0) {
      setErrorMsg('Enter planned hours (0 or more).')
      return
    }
    if (!Number.isFinite(totalCapacityHours) || totalCapacityHours <= 0) {
      setErrorMsg('Enter weekly capacity (more than 0).')
      return
    }

    if (hourlyRate !== null && (!Number.isFinite(hourlyRate) || hourlyRate < 0)) {
      setErrorMsg('Enter an hourly rate of 0 or more, or leave it empty.')
      return
    }

    startTransition(async () => {
      const res = await updateTeamMemberAllocationAction({
        projectId,
        userId,
        allocatedHours,
        totalCapacityHours,
        hourlyRate,
      })
      if (!res.success) {
        setErrorMsg(res.error || 'Could not save hours.')
        return
      }
      setEditingUserId(null)
      setLiveMsg('Saved. Check again on Home to update the forecast.')
      router.refresh()
    })
  }

  const headline =
    rows.length === 0
      ? 'No team members are on this project yet.'
      : enteredCount === 0
        ? `No planned hours entered for ${rows.length === 1 ? 'this person' : `any of the ${rows.length} people`} yet.`
        : overCount === 0
          ? `0 of ${rows.length} people have more planned hours than capacity.`
          : `${overCount} of ${rows.length} people have more planned hours than capacity.`

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-8">
      {/* 1. Answer first */}
      <header className="space-y-2 border-b border-white/10 pb-6">
        <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
          {headline}
        </h1>
        <p className="text-sm text-neutral-400">
          &ldquo;Over&rdquo; appears only when entered planned hours exceed entered capacity. Finished counts are context only, never a score.
        </p>
      </header>

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          {errorMsg}
        </div>
      )}

      {/* 2. Team table */}
      {rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Team workload, recent completions, and entered hours</caption>
            <thead className="border-b border-white/15 text-xs uppercase tracking-wider text-neutral-400">
              <tr>
                <th scope="col" className="py-3 pr-4">Person</th>
                <th scope="col" className="px-3 py-3 text-right">Open</th>
                <th scope="col" className="px-3 py-3 text-right">In progress</th>
                <th scope="col" className="px-3 py-3 text-right">Finished, 4 weeks</th>
                <th scope="col" className="px-3 py-3">Planned / capacity</th>
                {canEditRates && <th scope="col" className="px-3 py-3 text-right">Hourly rate</th>}
                {canEditRates && <th scope="col" className="py-3 pl-3 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {rows.map((row) => {
                const isEditing = editingUserId === row.userId
                return (
                  <tr key={row.userId} className="align-middle">
                    <td className="py-3.5 pr-4">
                      <p className="font-medium text-white">{row.name}</p>
                      <p className="text-xs text-neutral-400">{row.role}</p>
                    </td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-neutral-200">{row.openCount}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-neutral-200">{row.inProgressCount}</td>
                    <td className="px-3 py-3.5 text-right tabular-nums text-neutral-200">
                      <Metric evidence={row.finishedEvidence} projectId={projectId} inline />
                    </td>
                    <td className="px-3 py-3.5">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            aria-label={`Planned hours for ${row.name}`}
                            type="number"
                            min={0}
                            max={168}
                            value={plannedInput}
                            onChange={(e) => setPlannedInput(e.target.value)}
                            className="h-8 w-20 border-white/20 bg-[#111111] text-white"
                          />
                          <span className="text-neutral-400">/</span>
                          <Input
                            aria-label={`Weekly capacity for ${row.name}`}
                            type="number"
                            min={1}
                            max={168}
                            value={capacityInput}
                            onChange={(e) => setCapacityInput(e.target.value)}
                            className="h-8 w-20 border-white/20 bg-[#111111] text-white"
                          />
                          <span className="text-xs text-neutral-400">h</span>
                        </div>
                      ) : row.hasAllocation ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Metric evidence={row.loadEvidence} projectId={projectId} inline valueClassName="text-white" />
                          {row.overByHours !== null && row.overByHours > 0 && (
                            <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-200">
                              Over by {Math.round(row.overByHours)}h
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-neutral-400">
                          <span>Not entered</span>
                          {canEditRates && (
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              className="inline-flex min-h-[24px] items-center text-xs font-medium text-white underline underline-offset-4 hover:text-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                            >
                              Add hours
                            </button>
                          )}
                        </div>
                      )}
                    </td>

                    {canEditRates && (
                      <td className="px-3 py-3.5 text-right tabular-nums text-neutral-200">
                        {isEditing ? (
                          <Input
                            aria-label={`Hourly rate for ${row.name}`}
                            type="number"
                            min={0}
                            step="1"
                            placeholder="$/hr"
                            value={rateInput}
                            onChange={(e) => setRateInput(e.target.value)}
                            className="ml-auto h-8 w-24 border-white/20 bg-[#111111] text-right text-white"
                          />
                        ) : row.hourlyRate && row.hourlyRate > 0 ? (
                          `$${Math.round(row.hourlyRate)}/hr`
                        ) : (
                          <span className="text-neutral-500">Not set</span>
                        )}
                      </td>
                    )}

                    {canEditRates && (
                      <td className="py-3.5 pl-3 text-right">
                        {isEditing ? (
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              disabled={isPending}
                              onClick={() => handleSave(row.userId)}
                              className="bg-white text-black hover:bg-neutral-200"
                            >
                              {isPending && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                              Save
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingUserId(null)}
                              className="text-neutral-400 hover:text-white"
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEdit(row)}
                            className="inline-flex min-h-[28px] items-center px-2 text-xs text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-neutral-400">
          Add members in{' '}
          <Link href={`/projects/${projectId}/project-manager/settings/team`} className="text-white underline underline-offset-4">
            Team settings
          </Link>
          .
        </p>
      )}

      {/* Footer links: Settings & Older tools */}
      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-sm text-neutral-400">
        <Link
          href={`/projects/${projectId}/project-manager/settings/team`}
          className="text-neutral-300 underline underline-offset-4 hover:text-white"
        >
          Manage members and roles
        </Link>
        <Link
          href={`/projects/${projectId}/project-manager/team/advanced`}
          className="text-neutral-400 underline underline-offset-4 hover:text-white"
        >
          Older planning tools
        </Link>
      </footer>

      <div
        className={liveMsg ? 'text-sm text-neutral-300' : 'sr-only'}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {liveMsg}
      </div>
    </main>
  )
}
