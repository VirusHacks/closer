'use client'

import React, { useMemo } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { NetworkEventType, NetworkRole } from '@prisma/client'
import type { StoredNetworkEvent } from '@/lib/network/events'
import {
  formatDay,
  formatMoney,
  formatPercent,
  INK,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'

const GRAPH_COLOR = {
  good: '#0aac23',
  warning: '#fbb315',
} as const

export type GraphNodeKey =
  | 'ROUTER'
  | 'CAPACITY'
  | 'QUALITY'
  | 'ARBITER'
  | 'DELIVERY'
  | 'OPTIONS'
  | 'COST'
  | 'COMMITMENT'
  | 'STATUS'
  | 'ROLE_PM'
  | 'ROLE_DEVELOPERS'
  | 'ROLE_FINANCE'
  | 'ROLE_SALES'
  | 'ROLE_LEADERSHIP'

interface NetworkNodeData extends Record<string, unknown> {
  key: GraphNodeKey
  label: string
  subtitle: string
  metric: string | null
  kind: 'agent' | 'role'
  active: boolean
  selected: boolean
  tone: 'neutral' | 'blue' | 'good' | 'warning'
}

function toneBorder(tone: NetworkNodeData['tone'], selected: boolean, active: boolean): string {
  if (selected) return 'border-[#338ced] ring-2 ring-[#338ced]/40'
  if (!active) return 'border-[#262626] opacity-70'
  if (tone === 'good') return 'border-[#0aac23]/60'
  if (tone === 'warning') return 'border-[#fbb315]/70'
  if (tone === 'blue') return 'border-[#338ced]/70'
  return 'border-white/25'
}

function toneDot(tone: NetworkNodeData['tone'], active: boolean): string {
  if (!active) return '#474747'
  if (tone === 'good') return GRAPH_COLOR.good
  if (tone === 'warning') return GRAPH_COLOR.warning
  if (tone === 'blue') return INK.series
  return '#efefef'
}

function NetworkNodeCard({ data }: NodeProps<Node<NetworkNodeData>>) {
  const isAgent = data.kind === 'agent'
  return (
    <div
      className={`min-w-[168px] max-w-[196px] rounded-xl border bg-[#111111] px-3.5 py-2.5 text-left shadow-sm transition-all ${toneBorder(
        data.tone,
        data.selected,
        data.active
      )}`}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-[#474747]" />
      <Handle type="target" id="top" position={Position.Top} className="!h-2 !w-2 !border-0 !bg-[#474747]" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400">
          {isAgent ? 'Agent' : 'Role feed'}
        </span>
        <span
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: toneDot(data.tone, data.active) }}
        />
      </div>
      <div className="mt-0.5 text-sm font-semibold text-white">{data.label}</div>
      <div className="truncate text-xs text-neutral-400" title={data.subtitle}>
        {data.subtitle}
      </div>
      {data.metric && (
        <div className="mt-1.5 truncate rounded bg-white/5 px-2 py-0.5 text-[11px] font-medium tabular-nums text-neutral-100">
          {data.metric}
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-[#474747]" />
      <Handle type="source" id="bottom" position={Position.Bottom} className="!h-2 !w-2 !border-0 !bg-[#474747]" />
    </div>
  )
}

const nodeTypes = { networkNode: NetworkNodeCard }

function findLatest<T extends NetworkEventType>(
  events: StoredNetworkEvent[],
  type: T
): StoredNetworkEvent<T> | undefined {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].type === type) return events[i] as StoredNetworkEvent<T>
  }
  return undefined
}

export function NetworkGraph({
  events,
  latestWorkChanged,
  selectedNode,
  onSelectNode,
}: {
  events: StoredNetworkEvent[]
  latestWorkChanged?: StoredNetworkEvent<'WORK_CHANGED'> | null
  selectedNode: GraphNodeKey
  onSelectNode: (key: GraphNodeKey) => void
}) {
  const { nodes, edges } = useMemo(() => {
    const forecastEv = findLatest(events, 'FORECAST_UPDATED')
    const riskEv = findLatest(events, 'RISK_RAISED')
    const optionEvs = events.filter(
      (e): e is StoredNetworkEvent<'OPTION_PROPOSED'> => e.type === 'OPTION_PROPOSED'
    )
    const counterEvs = events.filter(
      (e): e is StoredNetworkEvent<'COUNTER_PROPOSED'> => e.type === 'COUNTER_PROPOSED'
    )
    const costEv = findLatest(events, 'COST_ASSESSED')
    const commitEv = findLatest(events, 'COMMITMENT_ASSESSED')
    const statusEv = findLatest(events, 'STATUS_PUBLISHED')
    const routedEv = findLatest(events, 'ROUTED')
    const arbiterEv = findLatest(events, 'ARBITRATED')
    const critiqueEvs = events.filter(
      (e): e is StoredNetworkEvent<'CRITIQUE_POSTED'> => e.type === 'CRITIQUE_POSTED'
    )
    const workEv = findLatest(events, 'WORK_CHANGED') ?? latestWorkChanged ?? undefined
    const critiqueOf = (role: string) => critiqueEvs.find((c) => c.payload.role === role)
    const winnerId = arbiterEv?.payload.winnerPlanId ?? null
    const stanceOnWinner = (role: string) =>
      critiqueOf(role)?.payload.critiques.find((c) => c.planId === winnerId)?.stance ?? null
    const routedRoles = new Set<string>(routedEv?.payload.experts.map((e) => e.role) ?? [])
    const skippedReason = (role: string) => routedEv?.payload.skipped.find((s) => s.role === role)?.reason

    const stanceSummary = (role: string): string | null => {
      const c = critiqueOf(role)
      if (!c) return null
      const sup = c.payload.critiques.filter((x) => x.stance === 'support').length
      const obj = c.payload.critiques.filter((x) => x.stance === 'object').length
      return `${sup} support · ${obj} object`
    }

    const fp = forecastEv?.payload
    const deliveryOnTrack =
      Boolean(fp) &&
      (fp!.riskBand === 'safe' ||
        (fp!.onTimeProbability !== null && fp!.onTimeProbability >= 0.8))
    const deliveryTone: NetworkNodeData['tone'] = !fp
      ? 'neutral'
      : deliveryOnTrack
        ? 'good'
        : fp.riskBand === 'at_risk'
          ? 'warning'
          : 'blue'

    const deliveryMetric = fp
      ? fp.targetDate && fp.onTimeProbability !== null
        ? `${formatDay(fp.targetDate)}: ${formatPercent(fp.onTimeProbability)}`
        : `Safe ${formatDay(fp.p85Date)}`
      : null

    const actionableOptions = optionEvs.filter((o) => !o.payload.isRiskCheck)
    const planCount = actionableOptions.length + counterEvs.length
    const optionsMetric =
      planCount > 0
        ? `${actionableOptions.length} plan${actionableOptions.length === 1 ? '' : 's'}${counterEvs.length ? ` + ${counterEvs.length} counter` : ''}`
        : null

    const costMetric = costEv
      ? costEv.payload.overBudgetProbability !== null
        ? `${formatPercent(costEv.payload.overBudgetProbability)} over budget`
        : `P85 ${formatMoney(costEv.payload.totalCostP85, { compact: true })}`
      : null
    const commitMetric = commitEv ? `Safe ${formatDay(commitEv.payload.safeDate)}` : null
    const statusMetric = statusEv
      ? statusEv.payload.riskBand === 'safe' ||
        (statusEv.payload.onTimeProbability !== null && statusEv.payload.onTimeProbability >= 0.8)
        ? 'On track'
        : statusEv.payload.riskBand === 'at_risk'
          ? 'Action needed'
          : 'Watch'
      : null
    const devMetric = workEv
      ? workEv.payload.totalAffectedIssues > 0
        ? `${workEv.payload.totalAffectedIssues} tickets updated`
        : 'Work updated'
      : null

    const winnerOption =
      [...optionEvs, ...counterEvs].find((o) => o.payload.optionId === winnerId) ?? null
    const winnerShort = winnerOption
      ? `${winnerOption.payload.name.replace(/ (lowest|lower)-priority items.*$/i, '')}${winnerOption.payload.onTimeAfter !== null ? ` · ${formatPercent(winnerOption.payload.onTimeAfter)}` : ''}`
      : null

    const toneFromStance = (stance: string | null): NetworkNodeData['tone'] =>
      stance === 'support' ? 'good' : stance === 'object' ? 'warning' : stance === 'neutral' ? 'blue' : 'neutral'

    const node = (
      key: GraphNodeKey,
      x: number,
      y: number,
      label: string,
      subtitle: string,
      metric: string | null,
      kind: 'agent' | 'role',
      active: boolean,
      tone: NetworkNodeData['tone']
    ): Node<NetworkNodeData> => ({
      id: key,
      type: 'networkNode',
      position: { x, y },
      draggable: false,
      data: { key, label, subtitle, metric, kind, active, selected: selectedNode === key, tone },
    })

    // Agents: router -> delivery -> options -> experts -> arbiter -> status; role feeds below.
    const EX = 720
    const builtNodes: Node<NetworkNodeData>[] = [
      node('ROUTER', 0, 150, 'Router', 'Decides who to consult', routedEv ? `${routedEv.payload.experts.length} of 5 consulted` : null, 'agent', Boolean(routedEv), routedEv ? 'blue' : 'neutral'),
      node('DELIVERY', 230, 150, 'Delivery', 'Monte Carlo forecast', deliveryMetric, 'agent', Boolean(forecastEv), deliveryTone),
      node('OPTIONS', 460, 150, 'Options', 'Scenario comparison', optionsMetric, 'agent', planCount > 0, planCount > 0 ? 'blue' : 'neutral'),
      node('COMMITMENT', EX, -30, 'Commitment', routedRoles.has('COMMITMENT') ? 'Promise dates & scope' : skippedReason('COMMITMENT') ?? 'Promise dates & scope', stanceSummary('COMMITMENT') ?? commitMetric, 'agent', Boolean(commitEv), toneFromStance(stanceOnWinner('COMMITMENT')) === 'neutral' && commitEv ? (commitEv.payload.targetAtRisk ? 'warning' : 'good') : toneFromStance(stanceOnWinner('COMMITMENT'))),
      node('QUALITY', EX, 90, 'Quality', routedRoles.has('QUALITY') ? 'Bugs & high-priority work' : skippedReason('QUALITY') ?? 'Bugs & high-priority work', stanceSummary('QUALITY'), 'agent', routedRoles.has('QUALITY'), toneFromStance(stanceOnWinner('QUALITY'))),
      node('CAPACITY', EX, 210, 'Capacity', routedRoles.has('CAPACITY') ? 'Team load & ramp-up' : skippedReason('CAPACITY') ?? 'Team load & ramp-up', stanceSummary('CAPACITY'), 'agent', routedRoles.has('CAPACITY'), toneFromStance(stanceOnWinner('CAPACITY'))),
      node('COST', EX, 330, 'Cost', 'Budget & margin model', stanceSummary('COST') ?? costMetric, 'agent', Boolean(costEv), costEv && !critiqueOf('COST') ? 'blue' : toneFromStance(stanceOnWinner('COST'))),
      node('ARBITER', 980, 150, 'Arbiter', 'Weighs experts, picks a plan', winnerShort, 'agent', Boolean(arbiterEv), arbiterEv?.payload.winnerPlanId ? 'good' : 'neutral'),
      node('STATUS', 1210, 150, 'Status', 'Executive summary', statusMetric, 'agent', Boolean(statusEv), statusMetric === 'On track' ? 'good' : statusMetric === 'Action needed' ? 'warning' : statusEv ? 'blue' : 'neutral'),
      node('ROLE_SALES', 1210, -70, 'Sales / Account', 'Delivery promises', commitMetric, 'role', Boolean(commitEv), commitEv?.payload.targetAtRisk ? 'warning' : commitEv ? 'good' : 'neutral'),
      node('ROLE_DEVELOPERS', 460, 500, 'Developers', 'Scope & ticket moves', devMetric, 'role', Boolean(workEv), workEv ? 'blue' : 'neutral'),
      node('ROLE_FINANCE', EX, 500, 'Finance', 'Cost of decisions', costMetric, 'role', Boolean(costEv), costEv?.payload.alerts.length ? 'warning' : costEv ? 'blue' : 'neutral'),
      node('ROLE_PM', 980, 500, 'PM', 'Approves or rejects', planCount > 0 ? `${planCount} waiting` : null, 'role', Boolean(arbiterEv || forecastEv), planCount > 0 ? 'warning' : 'blue'),
      node('ROLE_LEADERSHIP', 1210, 500, 'Leadership', 'One-line status', statusMetric, 'role', Boolean(statusEv), statusMetric === 'On track' ? 'good' : statusMetric === 'Action needed' ? 'warning' : statusEv ? 'blue' : 'neutral'),
    ]

    const makeEdge = (
      id: string,
      source: GraphNodeKey,
      target: GraphNodeKey,
      active: boolean,
      label?: string,
      opts?: { sourceHandle?: string; targetHandle?: string; color?: string; zIndex?: number }
    ): Edge => {
      const stroke = active ? opts?.color ?? INK.series : '#2b2b2b'
      return {
        id,
        source,
        target,
        sourceHandle: opts?.sourceHandle,
        targetHandle: opts?.targetHandle,
        animated: active,
        zIndex: opts?.zIndex,
        label: active ? label : undefined,
        labelStyle: { fill: '#e5e5e5', fontSize: 11, fontWeight: 500 },
        labelBgStyle: { fill: '#111111', fillOpacity: 0.92, stroke: '#2c2c2c' },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 16, height: 16 },
        style: { stroke, strokeWidth: active ? 2 : 1.25 },
      }
    }
    const stanceColor = (stance: string | null) =>
      stance === 'support' ? GRAPH_COLOR.good : stance === 'object' ? GRAPH_COLOR.warning : '#8a8a8a'

    const expertRoles = ['COMMITMENT', 'QUALITY', 'CAPACITY', 'COST'] as const
    const builtEdges: Edge[] = [
      makeEdge('e-router-del', 'ROUTER', 'DELIVERY', Boolean(routedEv), routedEv ? `${routedEv.payload.signals.length} signals` : undefined),
      makeEdge('e-del-opt', 'DELIVERY', 'OPTIONS', Boolean(riskEv || optionEvs.length > 0), deliveryMetric ?? undefined, {
        color: riskEv ? GRAPH_COLOR.warning : INK.series,
        zIndex: 1,
      }),
      // Options -> each consulted expert; each expert -> arbiter, coloured by its stance on the pick.
      ...expertRoles.map((role) =>
        makeEdge(`e-opt-${role}`, 'OPTIONS', role, routedRoles.has(role) && planCount > 0, undefined, { color: '#5a5a5a' })
      ),
      ...expertRoles.map((role) =>
        makeEdge(`e-${role}-arb`, role, 'ARBITER', Boolean(arbiterEv) && Boolean(critiqueOf(role)), undefined, {
          color: stanceColor(stanceOnWinner(role)),
        })
      ),
      makeEdge('e-arb-status', 'ARBITER', 'STATUS', Boolean(arbiterEv && statusEv)),
      makeEdge('e-arb-pm', 'ARBITER', 'ROLE_PM', Boolean(arbiterEv), winnerShort ? `pick: ${winnerShort}` : undefined, {
        sourceHandle: 'bottom',
        targetHandle: 'top',
        color: GRAPH_COLOR.good,
        zIndex: 1,
      }),
      makeEdge('e-opt-dev', 'OPTIONS', 'ROLE_DEVELOPERS', Boolean(workEv), devMetric ?? undefined, {
        sourceHandle: 'bottom',
        targetHandle: 'top',
      }),
      makeEdge('e-cost-fin', 'COST', 'ROLE_FINANCE', Boolean(costEv), undefined, { sourceHandle: 'bottom', targetHandle: 'top' }),
      makeEdge('e-commit-sales', 'COMMITMENT', 'ROLE_SALES', Boolean(commitEv), undefined, {
        color: commitEv?.payload.targetAtRisk ? GRAPH_COLOR.warning : GRAPH_COLOR.good,
      }),
      makeEdge('e-status-exec', 'STATUS', 'ROLE_LEADERSHIP', Boolean(statusEv), undefined, {
        sourceHandle: 'bottom',
        targetHandle: 'top',
      }),
    ]

    return { nodes: builtNodes, edges: builtEdges }
  }, [events, latestWorkChanged, selectedNode])

  const roleNodeShortcuts: Array<{ key: GraphNodeKey; label: string }> = [
    { key: 'ROUTER', label: 'Router' },
    { key: 'DELIVERY', label: 'Delivery' },
    { key: 'OPTIONS', label: 'Options' },
    { key: 'QUALITY', label: 'Quality' },
    { key: 'CAPACITY', label: 'Capacity' },
    { key: 'COST', label: 'Cost' },
    { key: 'COMMITMENT', label: 'Commitment' },
    { key: 'ARBITER', label: 'Arbiter' },
  ]

  return (
    <div className="rounded-xl border border-[#222222] bg-[#0d0d0d]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222222] px-4 py-2.5">
        <div>
          <h2 className="text-sm font-semibold text-white">Agent &amp; role graph</h2>
          <p className="text-xs text-neutral-400">
            The router consults the experts that matter, they argue over every plan, and the arbiter picks one for you to approve. Click a node to see its reasoning.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Inspect agent node">
          {roleNodeShortcuts.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={selectedNode === item.key}
              onClick={() => onSelectNode(item.key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced] ${
                selectedNode === item.key
                  ? 'bg-[#338ced]/20 text-[#7ab8ff] ring-1 ring-[#338ced]/50'
                  : 'text-neutral-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[540px] w-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodeClick={(_e, node) => onSelectNode(node.id as GraphNodeKey)}
          fitView
          fitViewOptions={{ padding: 0.08 }}
          proOptions={{ hideAttribution: true }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={true}
          minZoom={0.4}
          maxZoom={1.3}
        >
          <Background color="#222222" gap={20} size={1} />
          <Controls
            showInteractive={false}
            className="!border-[#222222] !bg-[#111111] [&>button]:!border-[#222222] [&>button]:!bg-[#111111] [&>button]:!text-neutral-300"
          />
        </ReactFlow>
      </div>
    </div>
  )
}

export function nodeKeyToSourceRole(key: GraphNodeKey): NetworkRole | null {
  switch (key) {
    case 'ROUTER':
      return 'ROUTER'
    case 'CAPACITY':
      return 'CAPACITY'
    case 'QUALITY':
      return 'QUALITY'
    case 'ARBITER':
    case 'ROLE_PM':
      return 'ARBITER'
    case 'DELIVERY':
      return 'DELIVERY'
    case 'OPTIONS':
      return 'OPTIONS'
    case 'COST':
    case 'ROLE_FINANCE':
      return 'COST'
    case 'COMMITMENT':
    case 'ROLE_SALES':
      return 'COMMITMENT'
    case 'STATUS':
    case 'ROLE_LEADERSHIP':
      return 'STATUS'
    case 'ROLE_DEVELOPERS':
      return 'DEVELOPER'
    default:
      return null
  }
}
