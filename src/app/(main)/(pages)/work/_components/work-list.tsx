'use client'

import React, { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { RefreshCw } from 'lucide-react'
import { catchNow, type WorkListItem } from '../_actions'
import { ProviderBadges } from './sources-chips'

interface WorkListProps {
  openItems: WorkListItem[]
  doneItems: WorkListItem[]
}

const STATUS_LABELS: Record<string, string> = {
  new: 'New',
  in_progress: 'In progress',
  checking: 'Checking',
  done: 'Done',
  dismissed: 'Dismissed',
}

function formatDue(dueAt: string | null): string | null {
  if (!dueAt) return null
  return new Date(dueAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

export default function WorkList({ openItems, doneItems }: WorkListProps) {
  const router = useRouter()
  const [tab, setTab] = useState<'open' | 'done'>('open')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const items = tab === 'open' ? openItems : doneItems

  const handleCatch = () => {
    setStatusMessage(null)
    startTransition(async () => {
      try {
        const res = await catchNow()
        setStatusMessage(
          `Caught ${res.created} new, merged ${res.merged}, skipped ${res.skipped}.`,
        )
        router.refresh()
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'Catch failed')
      }
    })
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setTab('open')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === 'open'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Open ({openItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('done')}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === 'done'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Done ({doneItems.length})
          </button>
        </div>

        <div className="flex items-center gap-3">
          {(isPending || statusMessage) && (
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {isPending ? 'Reading Gmail, Slack and Jira… this can take up to a minute.' : statusMessage}
            </span>
          )}
          <Button type="button" onClick={handleCatch} disabled={isPending} className="gap-2">
            <RefreshCw className={`h-4 w-4 ${isPending ? 'animate-spin' : ''}`} />
            {isPending ? 'Catching...' : 'Catch now'}
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm text-muted-foreground">
              {tab === 'open'
                ? 'Connect Gmail, Slack or Jira and Commando will collect what people ask you for.'
                : 'No completed briefs yet.'}
            </p>
            {tab === 'open' && (
              <div className="mt-4 flex justify-center gap-3">
                <Link href="/connections">
                  <Button variant="outline" size="sm">
                    Manage connections
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item) => {
            const due = formatDue(item.dueAt)
            return (
              <Link
                key={item.id}
                href={`/work/${item.id}`}
                className="group rounded-lg border bg-card p-4 transition-colors hover:border-foreground/30 hover:bg-muted/30"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-base group-hover:underline">
                        {item.title}
                      </span>
                      {item.jiraKey && (
                        <Badge variant="outline" className="font-mono text-xs">
                          {item.jiraKey}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      From {item.requesterName}
                      {due ? ` · Due ${due}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <ProviderBadges providers={item.providers} />
                    <Badge variant="secondary">
                      {STATUS_LABELS[item.status] ?? item.status}
                    </Badge>
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                      {item.doneCount}/{item.totalCount}
                    </span>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
