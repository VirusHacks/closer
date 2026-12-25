'use client'

import React, { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft, Check, Copy, FlaskConical, Terminal, Trash2 } from 'lucide-react'
import { dismissWork, type WorkBriefDetail } from '../_actions'
import CriteriaList from './criteria-list'
import SourcesChips from './sources-chips'
import ActivityLog from './activity'

interface BriefViewProps {
  brief: WorkBriefDetail
  hasEditorToken: boolean
  onCheckWork?: (
    id: string,
    diff: string,
    testOutput: string,
  ) => Promise<{ summary: string }>
  onSuggestTests?: (
    id: string,
  ) => Promise<{ criterionId: string; testName: string; code: string }[]>
  closePanel?: React.ReactNode
}

const STATUS_LABELS: Record<string, string> = {
  new: 'New',
  in_progress: 'In progress',
  checking: 'Checking',
  done: 'Done',
  dismissed: 'Dismissed',
}

export default function BriefView({
  brief,
  hasEditorToken,
  onCheckWork,
  onSuggestTests,
  closePanel,
}: BriefViewProps) {
  const router = useRouter()
  const [copiedPrompt, setCopiedPrompt] = useState(false)
  const [diffText, setDiffText] = useState('')
  const [testOutput, setTestOutput] = useState('')
  const [checkSummary, setCheckSummary] = useState<string | null>(null)
  const [suggestedTests, setSuggestedTests] = useState<
    { criterionId: string; testName: string; code: string }[]
  >([])
  const [actionError, setActionError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const editorPrompt = `Get my Commando brief ${brief.id} and work on it`

  const handleOpenInEditor = async () => {
    try {
      await navigator.clipboard.writeText(editorPrompt)
      setCopiedPrompt(true)
      setTimeout(() => setCopiedPrompt(false), 2500)
    } catch {
      // Clipboard API unavailable
    }
  }

  const handleCheck = () => {
    if (!onCheckWork) return
    setActionError(null)
    setCheckSummary(null)
    startTransition(async () => {
      try {
        const res = await onCheckWork(brief.id, diffText, testOutput)
        setCheckSummary(res.summary)
        router.refresh()
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Check failed')
      }
    })
  }

  const handleSuggestTests = () => {
    if (!onSuggestTests) return
    setActionError(null)
    startTransition(async () => {
      try {
        const tests = await onSuggestTests(brief.id)
        setSuggestedTests(tests)
        router.refresh()
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Could not suggest tests')
      }
    })
  }

  const handleDismiss = () => {
    startTransition(async () => {
      const res = await dismissWork(brief.id)
      if (res.ok) router.push('/work')
    })
  }

  const doneCount = brief.criteria.filter((c) => c.status === 'met').length

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <Link
            href="/work"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Work
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold">{brief.title}</h1>
            <Badge variant="secondary">
              {STATUS_LABELS[brief.status] ?? brief.status}
            </Badge>
            {brief.jiraKey && (
              <Badge variant="outline" className="font-mono">
                {brief.jiraKey}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Requested by <span className="text-foreground">{brief.requesterName}</span>
            {brief.requesterAddress ? ` (${brief.requesterAddress})` : ''}
            {brief.dueAt
              ? ` · Due ${new Date(brief.dueAt).toLocaleString()}`
              : ''}
            {brief.criteria.length > 0
              ? ` · ${doneCount}/${brief.criteria.length} done`
              : ''}
          </p>
          <SourcesChips sources={brief.sources} />
        </div>

        {brief.status !== 'done' && brief.status !== 'dismissed' && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            disabled={isPending}
            className="text-muted-foreground hover:text-red-500 gap-1.5"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Dismiss
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">The ask</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm leading-relaxed whitespace-pre-line">{brief.ask}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Done when</CardTitle>
          <CardDescription>
            Every requirement quotes the requester&apos;s own words.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CriteriaList criteria={brief.criteria} />
        </CardContent>
      </Card>

      {brief.decisions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Decisions so far</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5">
              {brief.decisions.map((d, idx) => (
                <li key={idx} className="text-sm">
                  <p className="font-medium">{d.text}</p>
                  <p className="text-xs text-muted-foreground">“{d.sourceQuote}”</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Work on it</CardTitle>
          <CardDescription>
            Send this brief to your editor AI, or check a diff directly here.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={handleOpenInEditor}
              className="gap-2"
            >
              {copiedPrompt ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Terminal className="h-4 w-4" />
              )}
              {copiedPrompt ? 'Copied editor prompt' : 'Open in editor'}
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={handleSuggestTests}
              disabled={isPending || !onSuggestTests}
              className="gap-2"
            >
              <FlaskConical className="h-4 w-4" />
              Suggest tests
            </Button>

            {!hasEditorToken && (
              <Link
                href="/settings/editor"
                className="text-xs text-primary underline underline-offset-4"
              >
                Set up editor connection →
              </Link>
            )}
          </div>

          <div className="rounded-md border bg-muted/40 px-3 py-2 font-mono text-xs flex items-center justify-between gap-2">
            <span className="truncate">{editorPrompt}</span>
            <button
              type="button"
              onClick={handleOpenInEditor}
              className="text-muted-foreground hover:text-foreground shrink-0"
              aria-label="Copy prompt"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t">
            <label className="text-sm font-medium">Check my work</label>
            <Textarea
              value={diffText}
              onChange={(e) => setDiffText(e.target.value)}
              placeholder="Paste your git diff here..."
              rows={5}
              className="font-mono text-xs"
            />
            <Textarea
              value={testOutput}
              onChange={(e) => setTestOutput(e.target.value)}
              placeholder="Optional: paste test output..."
              rows={2}
              className="font-mono text-xs"
            />
            <div className="flex items-center gap-3">
              <Button
                type="button"
                size="sm"
                onClick={handleCheck}
                disabled={isPending || !diffText.trim() || !onCheckWork}
              >
                {isPending ? 'Checking...' : 'Check my work'}
              </Button>
              {checkSummary && (
                <span className="text-xs text-muted-foreground">{checkSummary}</span>
              )}
            </div>
          </div>

          {actionError && <p className="text-xs text-red-500">{actionError}</p>}

          {suggestedTests.length > 0 && (
            <div className="space-y-3 pt-2 border-t">
              <h4 className="text-sm font-medium">Suggested tests</h4>
              {suggestedTests.map((t) => (
                <div key={t.criterionId} className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t.criterionId}: {t.testName}
                  </p>
                  <pre className="overflow-x-auto rounded-md border bg-muted/50 p-3 text-xs font-mono">
                    <code>{t.code}</code>
                  </pre>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Close the loop</CardTitle>
          <CardDescription>
            Draft a PR, Jira update, and threaded reply. Nothing is sent until you confirm.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {closePanel ?? (
            <p className="text-sm text-muted-foreground">
              Close-the-loop drafts appear here once ready.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ActivityLog events={brief.events} />
        </CardContent>
      </Card>
    </div>
  )
}
