'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { catchNow } from '../../work/_actions'

/** Catch now, with a clear message while Gmail, Slack and Jira are read (it can take a minute). */
export default function CatchButton() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<string | null>(null)

  const run = () => {
    setMessage(null)
    start(async () => {
      try {
        const c = await catchNow()
        setMessage(
          c.created + c.merged === 0
            ? 'No new requests.'
            : `${c.created} new, ${c.merged} merged into existing requests.`,
        )
        router.refresh()
      } catch (err) {
        setMessage(err instanceof Error ? err.message : 'Catch failed')
      }
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-xs text-muted-foreground" aria-live="polite">
        {pending ? 'Reading Gmail, Slack and Jira… this can take up to a minute.' : message}
      </span>
      <Button type="button" onClick={run} disabled={pending} className="gap-2">
        <RefreshCw className={`h-4 w-4 ${pending ? 'animate-spin' : ''}`} aria-hidden />
        {pending ? 'Catching…' : 'Catch now'}
      </Button>
    </div>
  )
}
