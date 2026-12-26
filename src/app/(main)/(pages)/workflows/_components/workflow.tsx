'use client'
import React, { useState } from 'react'
import Link from 'next/link'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { toast } from 'sonner'
import { onFlowPublish } from '../_actions/workflow-connections'

type Props = {
  id: string
  name: string
  description: string
  publish: boolean | null
  /** Step names in run order */
  steps: string[]
  /** e.g. "Mon, Tue, Wed, Thu, Fri at 08:00", or null when the workflow has no schedule */
  schedule: string | null
  lastRunAt: string | null
  totalRuns: number
}

function lastRun(iso: string | null) {
  if (!iso) return 'Not run yet'
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  return `Last run ${today ? 'today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`
}

const Workflow = ({ id, name, description, publish, steps, schedule, lastRunAt, totalRuns }: Props) => {
  const [on, setOn] = useState(Boolean(publish))

  const toggle = async (checked: boolean) => {
    setOn(checked)
    const response = await onFlowPublish(id, checked)
    if (response) toast.message(checked ? (schedule ? `On: runs ${schedule.toLowerCase()}` : 'On') : 'Off: it will not run on its own')
  }

  return (
    <Card className="flex w-full items-center justify-between" data-workflow={name}>
      <CardHeader className="flex min-w-0 flex-col gap-3">
        <Link href={`/workflows/editor/${id}`} className="flex flex-col gap-3">
          <div>
            <CardTitle className="text-lg">{name}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          {steps.length > 0 && (
            <ol className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-300">
              {steps.map((s, i) => (
                <li key={`${s}-${i}`} className="flex items-center gap-1.5">
                  <span className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-0.5">{s}</span>
                  {i < steps.length - 1 && <span className="text-neutral-600">→</span>}
                </li>
              ))}
            </ol>
          )}
        </Link>
      </CardHeader>
      <div className="flex shrink-0 flex-col items-end gap-2 p-4 text-right">
        <div className="flex items-center gap-2">
          <Label htmlFor={`on-${id}`} className="text-muted-foreground">
            {on ? 'On' : 'Off'}
          </Label>
          <Switch id={`on-${id}`} checked={on} onCheckedChange={toggle} />
        </div>
        {schedule && <p className="text-xs text-neutral-400">{schedule}</p>}
        <p className="text-xs text-neutral-500" data-testid="last-run">
          {lastRun(lastRunAt)}
          {totalRuns > 0 ? ` · ${totalRuns} run${totalRuns === 1 ? '' : 's'}` : ''}
        </p>
      </div>
    </Card>
  )
}

export default Workflow
