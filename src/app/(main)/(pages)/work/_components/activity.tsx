'use client'

import React from 'react'

export interface ActivityEvent {
  id: string
  type: string
  detail: Record<string, unknown>
  createdAt: string
}

const LABELS: Record<string, string> = {
  caught: 'Caught request',
  merged: 'Merged follow-up message',
  briefed: 'Brief written',
  started: 'Started in editor',
  checked: 'Checked work against brief',
  tests_suggested: 'Suggested tests',
  pr_opened: 'Opened pull request',
  jira_moved: 'Moved Jira ticket to In Review',
  replied: 'Replied to requester',
  dismissed: 'Dismissed item',
}

function summarizeDetail(type: string, detail: Record<string, unknown>): string | null {
  if (type === 'checked' && typeof detail.summary === 'string') return detail.summary
  if (type === 'pr_opened' && typeof detail.url === 'string') return detail.url
  if (type === 'merged' && typeof detail.provider === 'string') {
    return `Added ${detail.provider} message${detail.author ? ` from ${detail.author}` : ''}`
  }
  if (type === 'caught' && typeof detail.provider === 'string') {
    return `From ${detail.provider}`
  }
  if (type === 'started' && typeof detail.branch === 'string') {
    return `Branch ${detail.branch}`
  }
  return null
}

export default function ActivityLog({ events }: { events: ActivityEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
  }

  return (
    <ol className="space-y-2.5 text-sm">
      {events.map((ev) => {
        const summary = summarizeDetail(ev.type, ev.detail)
        return (
          <li
            key={ev.id}
            className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 border-b pb-2 last:border-b-0"
          >
            <div>
              <span className="font-medium">{LABELS[ev.type] ?? ev.type}</span>
              {summary && (
                <span className="ml-2 text-xs text-muted-foreground">{summary}</span>
              )}
            </div>
            <span className="text-xs text-muted-foreground shrink-0">
              {new Date(ev.createdAt).toLocaleString()}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
