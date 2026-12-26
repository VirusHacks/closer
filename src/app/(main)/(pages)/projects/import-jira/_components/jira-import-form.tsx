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
} from '../../_actions/jira-actions'

type AuthType = 'none' | 'basic' | 'bearer'

const SAMPLE = {
  baseUrl: 'https://issues.apache.org/jira',
  projectKey: 'KAFKA',
  jql: 'project = KAFKA AND fixVersion in (3.4.0, 3.5.0, 3.6.0) ORDER BY created ASC',
  currentVersion: '3.6.0',
  projectName: 'Streaming platform 3.6',
}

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
  const [mode, setMode] = useState<'live' | 'replay'>('live')
  const [currentVersion, setCurrentVersion] = useState('')
  const [projectName, setProjectName] = useState('')
  const [hourlyRate, setHourlyRate] = useState('75')
  const [budget, setBudget] = useState('')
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

  const useSample = () => {
    setBaseUrl(SAMPLE.baseUrl)
    setProjectKey(SAMPLE.projectKey)
    setJql(SAMPLE.jql)
    setShowJql(true)
    setAuthType('none')
    setMode('replay')
    setCurrentVersion(SAMPLE.currentVersion)
    setProjectName(SAMPLE.projectName)
    check({ baseUrl: SAMPLE.baseUrl, projectKey: SAMPLE.projectKey, jql: SAMPLE.jql, authType: 'none', email: undefined, token: undefined })
  }

  const submit = () => {
    setError(null)
    startImport(async () => {
      const res = await createProjectFromJiraAction({
        ...connectInput(),
        projectName: projectName || undefined,
        mode,
        currentVersion: mode === 'replay' ? currentVersion : currentVersion || undefined,
        replayFraction: 0.5,
        hourlyRate: Number(hourlyRate) || 75,
        budget: budget ? Number(budget) : null,
        writeBack: mode === 'live' && authType !== 'none' && writeBack,
      })
      if (!res.success) {
        setError(res.error)
        return
      }
      router.push(`/projects/${res.projectId}/project-manager/network`)
    })
  }

  const released = preview?.versions.filter((v) => v.released) ?? []
  const unreleased = preview?.versions.filter((v) => !v.released) ?? []

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <section aria-labelledby="connect" className="rounded-xl border bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="connect" className="text-lg font-semibold">Connect a Jira project</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Commando reads your tickets and their status history. Jira stays the place your team works.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={useSample} disabled={checking || importing}>
            Try with Apache Kafka
          </Button>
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

          <fieldset className="mt-5 grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">How to import</legend>
            {(
              [
                ['live', 'Keep in sync', 'Mirror Jira as it is now and keep it updated (every 15 minutes, or instantly with a webhook).'],
                ['replay', 'Replay a past release', 'Rebuild a finished release as if today were halfway through it, then compare with what really happened.'],
              ] as const
            ).map(([value, title, hint]) => (
              <label
                key={value}
                className={`cursor-pointer rounded-lg border p-3 text-sm focus-within:ring-2 focus-within:ring-ring ${
                  mode === value ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                }`}
              >
                <input type="radio" name="mode" className="sr-only" checked={mode === value} onChange={() => setMode(value)} />
                <span className="block font-medium">{title}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
              </label>
            ))}
          </fieldset>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="release">{mode === 'replay' ? 'Release to replay' : 'Release you are working towards'}</Label>
              <select
                id="release"
                value={currentVersion}
                onChange={(e) => setCurrentVersion(e.target.value)}
                className="h-10 rounded-md border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">{mode === 'replay' ? 'Choose a released version' : 'First unreleased version (automatic)'}</option>
                {(mode === 'replay' ? released : unreleased).map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name}
                    {v.releaseDate ? ` · ${v.releaseDate}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="name">Project name in Commando</Label>
              <Input id="name" value={projectName} onChange={(e) => setProjectName(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="rate">Average cost per person (per hour)</Label>
              <Input id="rate" inputMode="numeric" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value.replace(/[^0-9]/g, ''))} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="budget">Budget (optional)</Label>
              <Input id="budget" inputMode="numeric" placeholder={mode === 'replay' ? 'Sized to the plan' : 'Not set'} value={budget} onChange={(e) => setBudget(e.target.value.replace(/[^0-9]/g, ''))} />
            </div>
          </div>

          {mode === 'live' && authType !== 'none' && (
            <div className="mt-5 flex items-start justify-between gap-4 rounded-lg border p-3">
              <div>
                <Label htmlFor="writeback" className="font-medium">Write approved changes back to Jira</Label>
                <p className="text-xs text-muted-foreground">
                  When you approve a scope cut, the tickets move to a &ldquo;Next release&rdquo; fixVersion in Jira. Undo moves them back.
                </p>
              </div>
              <Switch id="writeback" checked={writeBack} onCheckedChange={setWriteBack} />
            </div>
          )}

          <div className="mt-6 flex items-center gap-3">
            <Button type="button" onClick={submit} disabled={importing || (mode === 'replay' && !currentVersion)}>
              {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {importing ? `Importing ${preview.issueCount.toLocaleString()} issues…` : 'Import and run the network'}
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
