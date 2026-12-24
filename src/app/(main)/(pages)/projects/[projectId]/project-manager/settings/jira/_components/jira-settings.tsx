'use client'

import React, { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Copy, ExternalLink, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  disconnectJiraAction,
  syncJiraNowAction,
  updateJiraSettingsAction,
  type JiraConnectionView,
} from '@/app/(main)/(pages)/projects/_actions/jira-actions'

export function JiraSettings({
  projectId,
  connection,
  canEdit,
}: {
  projectId: string
  connection: JiraConnectionView | null
  canEdit: boolean
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [token, setToken] = useState('')
  const [email, setEmail] = useState(connection?.email ?? '')
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)

  if (!connection) {
    return (
      <div className="max-w-2xl rounded-xl border bg-card p-6">
        <h2 className="text-lg font-semibold">Not connected</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This project&apos;s tickets live in Commando. To forecast a Jira project, import it as a new project.
        </p>
        <Link href="/projects/import-jira" className="mt-4 inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-muted">
          Import from Jira
        </Link>
      </div>
    )
  }

  const run = (fn: () => Promise<{ success: boolean; error?: string }>, ok: string) => {
    setError(null)
    setMessage(null)
    start(async () => {
      const res = await fn()
      if (!res.success) setError(res.error ?? 'Failed')
      else {
        setMessage(ok)
        router.refresh()
      }
    })
  }

  const stats = connection.lastSyncStats
  const live = connection.mode === 'live'

  return (
    <div className="grid max-w-3xl gap-6">
      <section className="rounded-xl border bg-card p-6" aria-labelledby="source">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="source" className="text-lg font-semibold">
              {connection.jiraProjectKey} on {new URL(connection.baseUrl).host}
            </h2>
            <p className="text-sm text-muted-foreground">
              Jira {connection.deployment === 'cloud' ? 'Cloud' : 'Server'} ·{' '}
              {live ? 'kept in sync' : `replay of ${connection.currentVersion} (read-only)`} ·{' '}
              {connection.hasToken ? `signed in${connection.email ? ` as ${connection.email}` : ''}` : 'public access'}
            </p>
          </div>
          <a
            href={`${connection.baseUrl}/projects/${connection.jiraProjectKey}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm underline"
          >
            Open in Jira <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Last sync</dt>
            <dd className="font-medium">
              {connection.lastSyncStatus === 'error'
                ? 'Failed'
                : connection.lastSyncedAt
                  ? new Date(connection.lastSyncedAt).toLocaleString()
                  : 'Never'}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Issues read</dt>
            <dd className="font-medium">{stats?.fetched?.toLocaleString() ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Releases</dt>
            <dd className="font-medium">{stats?.sprints ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">People</dt>
            <dd className="font-medium">{stats?.people ?? '—'}</dd>
          </div>
        </dl>
        {connection.lastSyncError && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {connection.lastSyncError}
          </p>
        )}
        <p className="mt-3 break-words text-xs text-muted-foreground">Filter: {connection.jql}</p>

        {live && canEdit && (
          <Button className="mt-4" variant="outline" disabled={pending} onClick={() => run(async () => syncJiraNowAction(projectId), 'Synced')}>
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Sync now
          </Button>
        )}
      </section>

      {live && canEdit && (
        <section className="rounded-xl border bg-card p-6" aria-labelledby="writeback">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="writeback" className="text-lg font-semibold">Write approved changes back to Jira</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                When the PM approves a scope cut in the Agent network, the tickets move to the &ldquo;{connection.deferVersionName}&rdquo; fixVersion in
                Jira (created if needed). Undo moves them back. Needs a token with edit rights.
              </p>
            </div>
            <Switch
              aria-labelledby="writeback"
              checked={connection.writeBack}
              disabled={pending}
              onCheckedChange={(v) => run(async () => updateJiraSettingsAction(projectId, { writeBack: v }), v ? 'Write-back on' : 'Write-back off')}
            />
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div className="grid gap-1.5">
              <Label htmlFor="email">Atlassian email (Cloud)</Label>
              <Input id="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="token">{connection.hasToken ? 'Replace token' : 'API token'}</Label>
              <Input id="token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
            </div>
            <Button
              variant="outline"
              disabled={pending || !token}
              onClick={() =>
                run(async () => {
                  const r = await updateJiraSettingsAction(projectId, { token, email: email || undefined })
                  if (r.success) setToken('')
                  return r
                }, 'Token saved')
              }
            >
              Save token
            </Button>
          </div>
        </section>
      )}

      {live && canEdit && connection.webhookUrl && (
        <section className="rounded-xl border bg-card p-6" aria-labelledby="webhook">
          <h2 id="webhook" className="text-lg font-semibold">Instant updates (optional)</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Commando syncs every 15 minutes. For instant updates, a Jira admin adds this URL under System → WebHooks, for issue and version events.
            Keep it private: it contains a secret.
          </p>
          <div className="mt-3 flex gap-2">
            <Input readOnly value={connection.webhookUrl} aria-label="Webhook URL" className="font-mono text-xs" />
            <Button
              variant="outline"
              size="icon"
              aria-label="Copy webhook URL"
              onClick={() => navigator.clipboard.writeText(connection.webhookUrl).then(() => setMessage('Copied'))}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
        </section>
      )}

      {canEdit && (
        <section className="rounded-xl border border-destructive/30 bg-card p-6" aria-labelledby="disconnect">
          <h2 id="disconnect" className="text-lg font-semibold">Disconnect</h2>
          <p className="mt-1 text-sm text-muted-foreground">Stops syncing. Imported tickets stay in this project and nothing changes in Jira.</p>
          {confirmDisconnect ? (
            <div className="mt-4 flex gap-2">
              <Button variant="destructive" disabled={pending} onClick={() => run(async () => disconnectJiraAction(projectId), 'Disconnected')}>
                Disconnect from Jira
              </Button>
              <Button variant="ghost" onClick={() => setConfirmDisconnect(false)}>
                Keep connected
              </Button>
            </div>
          ) : (
            <Button className="mt-4" variant="outline" onClick={() => setConfirmDisconnect(true)}>
              Disconnect…
            </Button>
          )}
        </section>
      )}

      {(message || error) && (
        <p role={error ? 'alert' : 'status'} className={`text-sm ${error ? 'text-destructive' : 'text-muted-foreground'}`}>
          {error ?? message}
        </p>
      )}
    </div>
  )
}
