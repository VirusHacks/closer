'use client'
import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, CircleDashed, History, Loader2, Rocket, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'

type RunStep = { nodeId: string; type: string; title: string; status: 'completed' | 'error'; ms: number; summary: string }
type Run = {
  id: string
  trigger: string
  status: string
  error?: string | null
  startedAt: string
  durationMs: number
  steps: RunStep[]
  output: unknown
}

const TRIGGER_LABEL: Record<string, string> = { manual: 'Run now', schedule: 'On schedule', drive: 'Drive change' }

function when(iso: string) {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return `${today ? 'Today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`
}

function outputText(output: unknown): string | null {
  if (typeof output === 'string') return output
  if (output && typeof output === 'object' && 'message' in output && typeof (output as any).message === 'string') {
    return (output as any).message
  }
  return null
}

type Props = {
  workflowId: string
  disabled?: boolean
  /** Saves the canvas first so the run uses what is on screen. */
  onBeforeRun: () => Promise<void>
  /** Step titles in the order they will run, for the progress list while running. */
  plannedSteps: { id: string; title: string }[]
}

export default function RunNow({ workflowId, disabled, onBeforeRun, plannedSteps }: Props) {
  const [open, setOpen] = useState(false)
  const [running, setRunning] = useState(false)
  const [current, setCurrent] = useState<Run | null>(null)
  const [history, setHistory] = useState<Run[]>([])

  const loadHistory = useCallback(async () => {
    const res = await fetch(`/api/workflow/runs?workflowId=${workflowId}`, { cache: 'no-store' })
    if (res.ok) setHistory(((await res.json()) as { runs: Run[] }).runs)
  }, [workflowId])

  useEffect(() => {
    loadHistory().catch(() => undefined)
  }, [loadHistory])

  const run = useCallback(async () => {
    setOpen(true)
    setRunning(true)
    setCurrent(null)
    try {
      await onBeforeRun()
      const res = await fetch('/api/workflow/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workflowId }),
      })
      const data = await res.json()
      if (!res.ok && !data.steps) throw new Error(data.error || 'Run failed')
      setCurrent({
        id: data.runId,
        trigger: 'manual',
        status: data.success ? 'success' : 'error',
        error: data.error,
        startedAt: new Date().toISOString(),
        durationMs: data.durationMs ?? 0,
        steps: data.steps ?? [],
        output: data.output,
      })
      if (data.success) toast.success('Workflow ran')
      else toast.error(data.error || 'A step failed')
      loadHistory().catch(() => undefined)
    } catch (e) {
      toast.error((e as Error).message)
      setCurrent({ id: 'failed', trigger: 'manual', status: 'error', error: (e as Error).message, startedAt: new Date().toISOString(), durationMs: 0, steps: [], output: null })
    } finally {
      setRunning(false)
    }
  }, [onBeforeRun, workflowId, loadHistory])

  const shown = current
  const text = shown ? outputText(shown.output) : null

  return (
    <>
      <Button onClick={run} disabled={disabled || running} className="gap-2 bg-indigo-600 text-white hover:bg-indigo-500" data-testid="run-now">
        {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
        {running ? 'Running…' : 'Run now'}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        className="relative shrink-0 text-neutral-400"
        title="Run history"
        aria-label="Run history"
        data-testid="run-history"
      >
        <History className="h-4 w-4" />
        {history.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 rounded-full bg-indigo-600 px-1 text-[10px] leading-4 text-white">
            {history.length}
          </span>
        )}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col overflow-hidden" data-testid="run-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {running ? (
                <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
              ) : shown?.status === 'success' ? (
                <CheckCircle2 className="h-5 w-5 text-green-500" />
              ) : shown ? (
                <XCircle className="h-5 w-5 text-red-500" />
              ) : (
                <History className="h-5 w-5 text-neutral-400" />
              )}
              {running ? 'Running with your accounts…' : shown ? (shown.status === 'success' ? 'Done' : 'Stopped at a step') : 'Runs'}
            </DialogTitle>
            <DialogDescription>
              {running
                ? 'Each step reads or sends with the accounts you connected. Nothing here is simulated.'
                : shown
                  ? `Finished in ${(shown.durationMs / 1000).toFixed(1)} s`
                  : 'Every real run of this workflow, newest first.'}
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="flex-1 pr-2">
            {(running || shown) && (
              <ol className="space-y-2" data-testid="run-steps">
                {(running ? plannedSteps.map((p) => ({ nodeId: p.id, title: p.title })) : shown!.steps).map((s: any) => (
                  <li key={s.nodeId} className="flex items-start gap-3 rounded-lg border border-neutral-800 bg-neutral-900/60 px-3 py-2.5">
                    {running ? (
                      <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-neutral-500" />
                    ) : s.status === 'completed' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-neutral-100">{s.title}</p>
                      {!running && <p className="text-xs text-neutral-400">{s.summary}</p>}
                    </div>
                    {!running && <span className="shrink-0 text-xs tabular-nums text-neutral-500">{(s.ms / 1000).toFixed(1)} s</span>}
                  </li>
                ))}
              </ol>
            )}

            {text && !running && (
              <div className="mt-4 rounded-lg border border-indigo-500/30 bg-indigo-500/5 p-4" data-testid="run-output">
                <p className="mb-2 text-xs font-medium text-indigo-300">What it produced</p>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-200">{text}</p>
              </div>
            )}

            {!running && history.length > 0 && (
              <div className="mt-5">
                <p className="mb-2 text-xs font-medium text-neutral-400">Recent runs</p>
                <ul className="divide-y divide-neutral-800 rounded-lg border border-neutral-800" data-testid="run-history-list">
                  {history.slice(0, 8).map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setCurrent(r)}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-neutral-900"
                      >
                        {r.status === 'success' ? (
                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-500" />
                        )}
                        <span className="flex-1 text-neutral-200">{when(r.startedAt)}</span>
                        <span className="text-xs text-neutral-500">{TRIGGER_LABEL[r.trigger] ?? r.trigger}</span>
                        <span className="w-12 text-right text-xs tabular-nums text-neutral-500">{(r.durationMs / 1000).toFixed(1)} s</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  )
}
