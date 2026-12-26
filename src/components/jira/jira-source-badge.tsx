'use client'

import React, { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, RefreshCw } from 'lucide-react'
import { syncJiraNowAction } from '@/app/(main)/(pages)/projects/_actions/jira-actions'

export interface JiraSourceSummary {
  jiraProjectKey: string
  host: string
  mode: string
  currentVersion: string | null
  lastSyncedAt: string | null
  lastSyncStatus: string | null
}

function ago(iso: string | null): string {
  if (!iso) return 'never synced'
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (mins < 1) return 'synced just now'
  if (mins < 60) return `synced ${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 48) return `synced ${hours} h ago`
  return `synced ${Math.round(hours / 24)} d ago`
}

/** "Jira · KAFKA · synced 2 min ago [Sync]" — shows where the project's work comes from. */
export function JiraSourceBadge({
  projectId,
  source,
  canSync,
}: {
  projectId: string
  source: JiraSourceSummary
  canSync: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const replay = source.mode === 'replay'

  const sync = () => {
    setMessage(null)
    startTransition(async () => {
      const res = await syncJiraNowAction(projectId)
      if (!res.success) {
        setMessage(res.error)
        return
      }
      const { created, updated } = res.stats
      setMessage(created + updated === 0 ? 'Already up to date' : `${created} new, ${updated} changed`)
      router.refresh()
    })
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2684FF]/40 bg-[#2684FF]/10 px-2 py-0.5 text-[11px] text-[#9cc4ff]">
      <svg viewBox="0 0 24 24" aria-hidden className="h-3 w-3 fill-current">
        <path d="M11.53 2 3 10.53a.75.75 0 0 0 0 1.06L11.53 20l4.24-4.24-4.24-4.24 4.24-4.24L11.53 2Zm4.94 4.94-1.06 1.06 3.18 3.18-3.18 3.18 1.06 1.06 3.71-3.71a.75.75 0 0 0 0-1.06l-3.71-3.71Z" />
      </svg>
      <Link href={`/projects/${projectId}/project-manager/settings/jira`} className="hover:underline">
        Jira · {source.jiraProjectKey}
        {replay && source.currentVersion ? ` ${source.currentVersion} replay` : ''}
      </Link>
      <span className="text-[#9cc4ff]/70">
        · {replay ? source.host : source.lastSyncStatus === 'error' ? 'last sync failed' : ago(source.lastSyncedAt)}
      </span>
      {!replay && canSync && (
        <button
          type="button"
          onClick={sync}
          disabled={pending}
          aria-label="Sync from Jira now"
          className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded hover:bg-white/10 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#9cc4ff]"
        >
          {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
        </button>
      )}
      {message && <span className="text-neutral-300" role="status">{message}</span>}
    </span>
  )
}
