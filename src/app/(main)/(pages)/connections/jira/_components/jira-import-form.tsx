'use client'

import React, { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, ExternalLink, Loader2, Lock, Globe2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  createProjectFromJiraAction,
  testJiraConnectionAction,
  type JiraPreview,
} from '../_actions'

type AuthType = 'none' | 'basic' | 'bearer'

export function JiraImportForm() {
  const router = useRouter()
  const [baseUrl, setBaseUrl] = useState('')
  const [projectKey, setProjectKey] = useState('')
  const [jql, setJql] = useState('')
  const [showJql, setShowJql] = useState(false)
  const [authType, setAuthType] = useState<AuthType>('none')
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [preview, setPreview] = useState<JiraPreview | null>(null)
  const mode = 'live' as const
  const [projectName, setProjectName] = useState('')
  const [writeBack, setWriteBack] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checking, startCheck] = useTransition()
  const [importing, startImport] = useTransition()

  const connectInput = () => ({
    baseUrl,
    projectKey,
    jql: jql || undefined,
    authType,
    email: authType === 'basic' ? email : undefined,
    token: authType === 'none' ? undefined : token,
  })

  const check = (input = connectInput()) => {
    setError(null)
    setPreview(null)
    startCheck(async () => {
      const res = await testJiraConnectionAction(input)
      if (!res.success) {
        setError(res.error)
        return
      }
      setPreview(res.preview)
      setProjectName((n) => n || res.preview.projectName)
    })
  }

  const submit = () => {
    setError(null)
    startImport(async () => {
      const res = await createProjectFromJiraAction({
        ...connectInput(),
        projectName: projectName || undefined,
        mode,
        writeBack: mode === 'live' && authType !== 'none' && writeBack,
      })
      if (!res.success) {
        setError(res.error)
        return
      }
      router.push(`/connections/jira/${res.projectId}`)
    })
  }


  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <section aria-labelledby="connect" className="rounded-xl border bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="connect" className="text-lg font-semibold">Connect a Jira project</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Closer reads your tickets so requests in Jira, Gmail and Slack become one brief. Jira stays where your team works.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_160px]">
          <div className="grid gap-1.5">
            <Label htmlFor="jira-url">Jira address</Label>
            <Input
              id="jira-url"
              placeholder="https://yourteam.atlassian.net"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              autoComplete="url"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="jira-key">Project key</Label>
            <Input
              id="jira-key"
              placeholder="ABC"
              value={projectKey}
              onChange={(e) => setProjectKey(e.target.value.toUpperCase())}
            />
          </div>
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-medium">Access</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {(
              [
                ['none', 'Public Jira', 'No sign-in needed', Globe2],
                ['basic', 'Jira Cloud', 'Email + API token', Lock],
                ['bearer', 'Server / Data Center', 'Personal access token', Lock],
              ] as const
            ).map(([value, title, hint, Icon]) => (
              <label
                key={value}
                className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring ${
                  authType === value ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                }`}
              >
                <input
                  type="radio"
                  name="auth"
                  value={value}
                  checked={authType === value}
                  onChange={() => setAuthType(value)}
                  className="sr-only"
                />
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {authType !== 'none' && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {authType === 'basic' && (
              <div className="grid gap-1.5">
                <Label htmlFor="jira-email">Atlassian account email</Label>
                <Input id="jira-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="jira-token">{authType === 'basic' ? 'API token' : 'Personal access token'}</Label>
              <Input id="jira-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
              <p className="text-xs text-muted-foreground">
                Stored encrypted. Read access is enough; edit access lets approved changes flow back to Jira.
                {authType === 'basic' && (
                  <>
                    {' '}
                    <a
                      className="inline-flex items-center gap-0.5 underline"
                      href="https://id.atlassian.com/manage-profile/security/api-tokens"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Create a token <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  </>
                )}
              </p>
            </div>
          </div>
        )}

        <div className="mt-4">
          {showJql ? (
            <div className="grid gap-1.5">
              <Label htmlFor="jira-jql">Only import issues matching (JQL)</Label>
              <Textarea id="jira-jql" rows={2} value={jql} onChange={(e) => setJql(e.target.value)} placeholder='project = ABC AND fixVersion in (1.4, 1.5)' />
            </div>
          ) : (
            <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setShowJql(true)}>
              Filter with JQL (optional)
            </button>
          )}
        </div>

        <div className="mt-5 flex items-center gap-3">
          <Button type="button" onClick={() => check()} disabled={checking || importing || !baseUrl || !projectKey}>
            {checking && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Check connection
          </Button>
          {error && !preview && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      </section>

      {preview && (
        <section aria-labelledby="import" className="rounded-xl border bg-card p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-500" aria-hidden />
            <div>
              <h2 id="import" className="text-lg font-semibold">
                {preview.projectName} · {preview.issueCount.toLocaleString()} issues
              </h2>
              <p className="text-sm text-muted-foreground">
                {preview.siteTitle ?? new URL(preview.baseUrl).host} · Jira {preview.deployment === 'cloud' ? 'Cloud' : 'Server'}
                {preview.signedInAs ? ` · signed in as ${preview.signedInAs}` : ' · public access'}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="name">Name in Closer</Label>
              <Input id="name" value={projectName} onChange={(e) => setProjectName(e.target.value)} />
            </div>
          </div>

          {mode === 'live' && authType !== 'none' && (
            <div className="mt-5 flex items-start justify-between gap-4 rounded-lg border p-3">
              <div>
                <Label htmlFor="writeback" className="font-medium">Update tickets when work is sent</Label>
                <p className="text-xs text-muted-foreground">
                  When you send a finished request, Closer moves its ticket to In Review and comments with the pull request link.
                </p>
              </div>
              <Switch id="writeback" checked={writeBack} onCheckedChange={setWriteBack} />
            </div>
          )}

          <div className="mt-6 flex items-center gap-3">
            <Button type="button" onClick={submit} disabled={importing}>
              {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {importing ? `Importing ${preview.issueCount.toLocaleString()} issues…` : 'Connect Jira'}
            </Button>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
