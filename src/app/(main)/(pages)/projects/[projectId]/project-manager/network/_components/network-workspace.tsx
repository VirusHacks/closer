'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  Loader2,
  Network,
  Play,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { LLMProviderBadge, type LLMHealthData } from '@/components/llm/provider-health-card'
import { JiraSourceBadge, type JiraSourceSummary } from '@/components/jira/jira-source-badge'
import type { NetworkSnapshot } from '@/lib/network/runner'
import type { StoredNetworkEvent } from '@/lib/network/events'
import {
  approveDecisionAction,
  getNetworkSnapshotAction,
  rejectDecisionAction,
  runNetworkCheckAction,
  undoDecisionAction,
} from '../../_actions/network-actions'
import { NetworkGraph, type GraphNodeKey } from './network-graph'
import { ChainTimeline } from './chain-timeline'
import { DecisionsPanel } from './decisions-panel'
import { NodeInspector } from './node-inspector'
import { SimpleNetworkView } from './simple-network-view'

export function NetworkWorkspace({
  projectId,
  initialSnapshot,
  initialCanAct,
  latestWorkChanged,
  jiraSource = null,
}: {
  projectId: string
  initialSnapshot: NetworkSnapshot
  initialCanAct: boolean
  latestWorkChanged: StoredNetworkEvent<'WORK_CHANGED'> | null
  jiraSource?: JiraSourceSummary | null
}) {
  const [snapshot, setSnapshot] = useState<NetworkSnapshot>(initialSnapshot)
  const [canAct, setCanAct] = useState<boolean>(initialCanAct)
  const [selectedNode, setSelectedNode] = useState<GraphNodeKey>('DELIVERY')
  const [running, setRunning] = useState(false)
  const [busyDecisionId, setBusyDecisionId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [health, setHealth] = useState<LLMHealthData | null>(null)
  const [showDetails, setShowDetails] = useState(false)

  useEffect(() => {
    fetch('/api/llm/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setHealth(d)
      })
      .catch(() => {})
  }, [])

  const handleSelectChain = useCallback(
    async (chainId: string) => {
      setError(null)
      const res = await getNetworkSnapshotAction(projectId, chainId)
      if (!res.success) {
        setError(res.error)
        return
      }
      setSnapshot(res.snapshot)
      setCanAct(res.canAct)
    },
    [projectId]
  )

  const handleRunCheck = useCallback(async () => {
    if (running) return
    setRunning(true)
    setError(null)
    setNotice(null)
    try {
      const res = await runNetworkCheckAction(projectId)
      if (!res.success) {
        setError(res.error)
        return
      }
      setSnapshot(res.snapshot)
      if (res.skipped) {
        setNotice(
          `No project changes since the last run (${res.skipReason ?? 'within debounce window'}). Showing latest chain.`
        )
      } else {
        setNotice(`Check finished in ${(res.durationMs / 1000).toFixed(1)}s.`)
      }
    } finally {
      setRunning(false)
    }
  }, [projectId, running])

  const handleApprove = useCallback(
    async (decisionId: string) => {
      if (busyDecisionId) return
      setBusyDecisionId(decisionId)
      setError(null)
      setNotice(null)
      try {
        const res = await approveDecisionAction(projectId, decisionId)
        if (!res.success) {
          setError(res.error)
          return
        }
        setSnapshot(res.snapshot)
        setNotice('Decision applied. Forecast and every role feed have been updated.')
      } finally {
        setBusyDecisionId(null)
      }
    },
    [busyDecisionId, projectId]
  )

  const handleReject = useCallback(
    async (decisionId: string, note?: string) => {
      if (busyDecisionId) return
      setBusyDecisionId(decisionId)
      setError(null)
      setNotice(null)
      try {
        const res = await rejectDecisionAction(projectId, decisionId, note)
        if (!res.success) {
          setError(res.error)
          return
        }
        setSnapshot(res.snapshot)
        setNotice('Proposal rejected and recorded for learning.')
      } finally {
        setBusyDecisionId(null)
      }
    },
    [busyDecisionId, projectId]
  )

  const handleUndo = useCallback(
    async (decisionId: string) => {
      if (busyDecisionId) return
      setBusyDecisionId(decisionId)
      setError(null)
      setNotice(null)
      try {
        const res = await undoDecisionAction(projectId, decisionId)
        if (!res.success) {
          setError(res.error)
          return
        }
        setSnapshot(res.snapshot)
        setNotice('Change undone. Issues and forecast restored to their previous state.')
      } finally {
        setBusyDecisionId(null)
      }
    },
    [busyDecisionId, projectId]
  )

  const hasEvents = snapshot.chains.length > 0
  const insufficientData =
    snapshot.latestForecast?.payload.status === 'INSUFFICIENT_DATA'

  const statusHeadline =
    snapshot.latestStatus?.payload.headline ??
    'No network check has run yet. Run your first check to evaluate schedule, options, cost, and commitments.'

  return (
    <div className="flex min-h-screen flex-col bg-[#0A0A0A] text-white">
      {/* Sticky header */}
      <header className="sticky top-0 z-10 border-b border-[#222222] bg-[#0A0A0A]/85 px-6 py-4 backdrop-blur-lg">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Link
              href={`/projects/${projectId}/project-manager`}
              aria-label="Back to project"
              className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#111111] text-neutral-300 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
                  <Network className="h-5 w-5 text-[#338ced]" />
                  Agent network
                </h1>
                <Badge variant="outline" className="border-white/15 bg-white/5 text-xs text-neutral-300">
                  {snapshot.projectName}
                </Badge>
                {showDetails && (
                  <Badge variant="outline" className="border-white/15 bg-white/5 text-[11px] text-neutral-400">
                    Autonomy: {snapshot.autonomyLevel}
                  </Badge>
                )}
                <LLMProviderBadge health={health} />
                {jiraSource && <JiraSourceBadge projectId={projectId} source={jiraSource} canSync={canAct} />}
              </div>
              {(showDetails || !hasEvents) && <p className="mt-1 text-sm text-neutral-300">{statusHeadline}</p>}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {snapshot.lastRunAt && (
              <span className="text-xs text-neutral-400">
                Last run {new Date(snapshot.lastRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <Link
              href={`/projects/${projectId}/project-manager/delivery-engine`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/15 bg-[#111111] px-3 text-xs font-medium text-neutral-200 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              Delivery forecast
            </Link>
            <Button
              size="sm"
              disabled={!canAct || running}
              onClick={handleRunCheck}
              className="bg-white text-black hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-[#338ced]"
            >
              {running ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              )}
              Run check now
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-5 p-6">
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            <span>{error}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleRunCheck()}
              className="border-amber-400/40 bg-transparent text-xs text-amber-100 hover:bg-amber-500/20"
            >
              Retry
            </Button>
          </div>
        )}

        {notice && (
          <div className="rounded-lg border border-[#338ced]/30 bg-[#338ced]/10 px-4 py-2.5 text-xs text-[#a5ceff]">
            {notice}
          </div>
        )}

        {insufficientData && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 text-sm text-amber-200">
            Not enough completion history yet to forecast dates reliably. Complete a few issues over 2+ weeks (or import GitHub history) and run a check again.
          </div>
        )}

        {!hasEvents ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-[#222222] bg-[#111111] px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#338ced]/15 text-[#338ced]">
              <Network className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-white">Run your first check</h2>
            <p className="mt-1.5 max-w-md text-sm text-neutral-400">
              Commando’s agents will check the date, test the usual fixes, and recommend one plan for you to approve.
            </p>
            <Button
              onClick={handleRunCheck}
              disabled={!canAct || running}
              className="mt-5 bg-white text-black hover:bg-white/90 focus-visible:ring-2 focus-visible:ring-[#338ced]"
            >
              {running ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Play className="mr-2 h-4 w-4" />
              )}
              Run check now
            </Button>
          </div>
        ) : !showDetails ? (
          <SimpleNetworkView
            projectId={projectId}
            snapshot={snapshot}
            canAct={canAct}
            busyDecisionId={busyDecisionId}
            onApprove={handleApprove}
            onUndo={handleUndo}
            onShowDetails={() => setShowDetails(true)}
          />
        ) : (
          <>
            <button
              type="button"
              onClick={() => setShowDetails(false)}
              className="inline-flex items-center gap-1.5 text-sm text-neutral-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Back to the simple view
            </button>
            {/* Top grid: Graph + Node Inspector on left, Chain Timeline on right */}
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(340px,1fr)]">
              <div className="space-y-5">
                <NetworkGraph
                  events={snapshot.events}
                  latestWorkChanged={latestWorkChanged}
                  selectedNode={selectedNode}
                  onSelectNode={setSelectedNode}
                />
                <NodeInspector
                  nodeKey={selectedNode}
                  events={snapshot.events}
                  latestWorkChanged={latestWorkChanged}
                />
              </div>

              <div className="xl:max-h-[680px]">
                <ChainTimeline
                  chains={snapshot.chains}
                  selectedChainId={snapshot.selectedChainId}
                  events={snapshot.events}
                  onSelectChain={handleSelectChain}
                  onSelectNode={setSelectedNode}
                />
              </div>
            </div>

            {/* Bottom: Pending & Applied Decisions */}
            <DecisionsPanel
              pendingDecisions={snapshot.pendingDecisions}
              appliedDecisions={snapshot.appliedDecisions}
              canAct={canAct}
              busyDecisionId={busyDecisionId}
              onApprove={handleApprove}
              onReject={handleReject}
              onUndo={handleUndo}
            />
          </>
        )}
      </main>
    </div>
  )
}
