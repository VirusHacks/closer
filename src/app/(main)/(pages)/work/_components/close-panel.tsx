'use client'

import React, { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Check, Send, Sparkles } from 'lucide-react'
import type { CloseChoices, CloseDraft, CloseResult } from '@/lib/work/close'
import { draftCloseAction, sendCloseAction } from '../_actions'

interface ClosePanelProps {
  itemId: string
  initialPrUrl: string | null
  initialStatus: string
}

export default function ClosePanel({
  itemId,
  initialPrUrl,
  initialStatus,
}: ClosePanelProps) {
  const router = useRouter()
  const [draft, setDraft] = useState<CloseDraft | null>(null)
  const [usePr, setUsePr] = useState(false)
  const [useJira, setUseJira] = useState(false)
  const [useReply, setUseReply] = useState(false)

  const [prTitle, setPrTitle] = useState('')
  const [prBodyText, setPrBodyText] = useState('')
  const [replyBodyText, setReplyBodyText] = useState('')

  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState<CloseResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const handleLoadDraft = () => {
    setError(null)
    setResult(null)
    setConfirming(false)
    startTransition(async () => {
      try {
        const d = await draftCloseAction(itemId)
        setDraft(d)
        setUsePr(d.pr.ready)
        setUseJira(d.jira.ready)
        setUseReply(d.reply.ready)
        if (d.pr.ready) {
          setPrTitle(d.pr.draft.title)
          setPrBodyText(d.pr.draft.body)
        }
        if (d.reply.ready) {
          setReplyBodyText(d.reply.draft.body)
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to prepare drafts')
      }
    })
  }

  const handleConfirmSend = () => {
    setError(null)
    const choices: CloseChoices = {
      confirm: true,
      pr: usePr,
      jira: useJira,
      reply: useReply,
      prTitle,
      prBody: prBodyText,
      replyBody: replyBodyText,
    }
    startTransition(async () => {
      try {
        const res = await sendCloseAction(itemId, choices)
        setResult(res)
        setConfirming(false)
        router.refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to send')
      }
    })
  }

  const replyProviderLabel =
    draft && draft.reply.ready
      ? draft.reply.draft.provider === 'gmail'
        ? 'Gmail'
        : 'Slack'
      : 'requester'

  const anySelected = usePr || useJira || useReply

  return (
    <div className="space-y-4">
      {initialPrUrl && (
        <p className="text-xs text-muted-foreground">
          Pull request:{' '}
          <a
            href={initialPrUrl}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline underline-offset-4"
          >
            {initialPrUrl}
          </a>
        </p>
      )}

      {!draft ? (
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={handleLoadDraft}
            disabled={isPending}
            className="gap-2"
          >
            <Sparkles className="h-4 w-4" />
            {isPending ? 'Preparing drafts...' : 'Prepare close drafts'}
          </Button>
          {initialStatus === 'done' && (
            <Badge variant="secondary" className="gap-1">
              <Check className="h-3 w-3" />
              Done
            </Badge>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* 1. Open PR */}
          <div className="rounded-lg border p-3.5 space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={usePr}
                  disabled={!draft.pr.ready || isPending}
                  onChange={(e) => setUsePr(e.target.checked)}
                />
                Open PR
              </span>
              {draft.pr.ready ? (
                <span className="text-xs font-mono text-muted-foreground">
                  {draft.pr.draft.repoFullName} ({draft.pr.draft.head})
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">{draft.pr.reason}</span>
              )}
            </label>
            {draft.pr.ready && usePr && (
              <div className="space-y-2 pt-1">
                <Input
                  value={prTitle}
                  onChange={(e) => setPrTitle(e.target.value)}
                  placeholder="PR title"
                  className="text-sm"
                />
                <Textarea
                  value={prBodyText}
                  onChange={(e) => setPrBodyText(e.target.value)}
                  rows={4}
                  className="text-xs font-mono"
                />
              </div>
            )}
          </div>

          {/* 2. Move Jira to In Review */}
          <div className="rounded-lg border p-3.5 space-y-1.5">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={useJira}
                  disabled={!draft.jira.ready || isPending}
                  onChange={(e) => setUseJira(e.target.checked)}
                />
                Move Jira to In Review
              </span>
              {draft.jira.ready ? (
                <Badge variant="outline" className="font-mono text-xs">
                  {draft.jira.draft.key}
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">{draft.jira.reason}</span>
              )}
            </label>
            {draft.jira.ready && useJira && (
              <p className="text-xs text-muted-foreground pl-6">
                Transition {draft.jira.draft.key} → In Review and comment: “{draft.jira.draft.comment}”
              </p>
            )}
          </div>

          {/* 3. Reply to requester */}
          <div className="rounded-lg border p-3.5 space-y-2">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={useReply}
                  disabled={!draft.reply.ready || isPending}
                  onChange={(e) => setUseReply(e.target.checked)}
                />
                Reply to requester
              </span>
              {draft.reply.ready ? (
                <span className="text-xs text-muted-foreground">
                  {replyProviderLabel} · {/^[UWB][A-Z0-9]{6,}$/.test(draft.reply.draft.to) ? 'direct message' : draft.reply.draft.to}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">{draft.reply.reason}</span>
              )}
            </label>
            {draft.reply.ready && useReply && (
              <Textarea
                value={replyBodyText}
                onChange={(e) => setReplyBodyText(e.target.value)}
                rows={3}
                className="text-sm"
              />
            )}
          </div>

          {!confirming ? (
            <div className="flex items-center gap-3">
              <Button
                type="button"
                disabled={isPending || !anySelected}
                onClick={() => setConfirming(true)}
                className="gap-2"
              >
                <Send className="h-4 w-4" />
                Send
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isPending}
                onClick={handleLoadDraft}
              >
                Refresh drafts
              </Button>
            </div>
          ) : (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3.5 space-y-3">
              <p className="text-sm">
                Send these now? This posts to GitHub, Jira and {replyProviderLabel}.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending}
                  onClick={handleConfirmSend}
                >
                  {isPending ? 'Sending...' : 'Confirm & Send'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isPending}
                  onClick={() => setConfirming(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && <p className="text-xs text-red-500">{error}</p>}

      {result && (
        <div className="rounded-lg border bg-muted/30 p-3 space-y-1 text-xs">
          {result.pr && (
            <p className={result.pr.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}>
              PR: {result.pr.ok ? `Opened ${result.pr.url}` : result.pr.error}
            </p>
          )}
          {result.jira && (
            <p className={result.jira.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}>
              Jira: {result.jira.ok ? 'Moved to In Review with comment' : result.jira.error}
            </p>
          )}
          {result.reply && (
            <p className={result.reply.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}>
              Reply: {result.reply.ok ? 'Sent in thread' : result.reply.error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
