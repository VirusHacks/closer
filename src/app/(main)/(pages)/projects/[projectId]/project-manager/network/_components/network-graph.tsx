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
  RISK_COLOR,
} from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'

export type GraphNodeKey =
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
  if (tone === 'good') return RISK_COLOR.good
  if (tone === 'warning') return RISK_COLOR.warning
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
    const costEv = findLatest(events, 'COST_ASSESSED')
    const commitEv = findLatest(events, 'COMMITMENT_ASSESSED')
    const statusEv = findLatest(events, 'STATUS_PUBLISHED')
    const workEv = findLatest(events, 'WORK_CHANGED') ?? latestWorkChanged ?? undefined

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
    const bestOpt =
      actionableOptions.find((o) => o.payload.recommended) ?? actionableOptions[0]
    const optionsMetric =
      actionableOptions.length > 0
        ? `${actionableOptions.length} option${actionableOptions.length === 1 ? '' : 's'} ready`
        : null

    const costMetric = costEv
      ? costEv.payload.overBudgetProbability !== null
        ? `${formatPercent(costEv.payload.overBudgetProbability)} over budget`
        : `P85 ${formatMoney(costEv.payload.totalCostP85, { compact: true })}`
      : null

    const commitMetric = commitEv
      ? `Safe ${formatDay(commitEv.payload.safeDate)}`
      : null

    const statusMetric = statusEv
      ? statusEv.payload.riskBand === 'safe' ||
        (statusEv.payload.onTimeProbability !== null &&
          statusEv.payload.onTimeProbability >= 0.8)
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

    const builtNodes: Node<NetworkNodeData>[] = [
      {
        id: 'DELIVERY',
        type: 'networkNode',
        position: { x: 20, y: 40 },
        draggable: false,
        data: {
          key: 'DELIVERY',
          label: 'Delivery',
          subtitle: 'Monte Carlo forecast',
          metric: deliveryMetric,
          kind: 'agent',
          active: Boolean(forecastEv),
          selected: selectedNode === 'DELIVERY',
          tone: deliveryTone,
        },
      },
      {
        id: 'OPTIONS',
        type: 'networkNode',
        position: { x: 250, y: 40 },
        draggable: false,
        data: {
          key: 'OPTIONS',
          label: 'Options',
          subtitle: 'Scenario comparison',
          metric: optionsMetric,
          kind: 'agent',
          active: optionEvs.length > 0,
          selected: selectedNode === 'OPTIONS',
          tone: optionEvs.length > 0 ? 'blue' : 'neutral',
        },
      },
      {
        id: 'COST',
        type: 'networkNode',
        position: { x: 495, y: 0 },
        draggable: false,
        data: {
          key: 'COST',
          label: 'Cost',
          subtitle: 'Budget & margin model',
          metric: costMetric,
          kind: 'agent',
          active: Boolean(costEv),
          selected: selectedNode === 'COST',
          tone:
            costEv && (costEv.payload.overBudgetProbability ?? 0) >= 0.25
              ? 'warning'
              : costEv
                ? 'blue'
                : 'neutral',
        },
      },
      {
        id: 'COMMITMENT',
        type: 'networkNode',
        position: { x: 495, y: 120 },
        draggable: false,
        data: {
          key: 'COMMITMENT',
          label: 'Commitment',
          subtitle: 'Promise dates & odds',
          metric: commitMetric,
          kind: 'agent',
          active: Boolean(commitEv),
          selected: selectedNode === 'COMMITMENT',
          tone: commitEv?.payload.targetAtRisk ? 'warning' : commitEv ? 'good' : 'neutral',
        },
      },
      {
        id: 'STATUS',
        type: 'networkNode',
        position: { x: 740, y: 55 },
        draggable: false,
        data: {
          key: 'STATUS',
          label: 'Status',
          subtitle: 'Executive summary',
          metric: statusMetric,
          kind: 'agent',
          active: Boolean(statusEv),
          selected: selectedNode === 'STATUS',
          tone: deliveryTone,
        },
      },
      // Role feeds row
      {
        id: 'ROLE_PM',
        type: 'networkNode',
        position: { x: 20, y: 260 },
        draggable: false,
        data: {
          key: 'ROLE_PM',
          label: 'PM',
          subtitle: 'Approvals & plan',
          metric:
            actionableOptions.length > 0
              ? `${actionableOptions.length} waiting`
              : forecastEv
                ? 'Updated'
                : null,
          kind: 'role',
          active: Boolean(forecastEv || optionEvs.length > 0),
          selected: selectedNode === 'ROLE_PM',
          tone: actionableOptions.length > 0 ? 'blue' : deliveryTone,
        },
      },
      {
        id: 'ROLE_DEVELOPERS',
        type: 'networkNode',
        position: { x: 215, y: 260 },
        draggable: false,
        data: {
          key: 'ROLE_DEVELOPERS',
          label: 'Developers',
          subtitle: 'Scope & ticket moves',
          metric: devMetric,
          kind: 'role',
          active: Boolean(workEv),
          selected: selectedNode === 'ROLE_DEVELOPERS',
          tone: workEv ? 'blue' : 'neutral',
        },
      },
      {
        id: 'ROLE_FINANCE',
        type: 'networkNode',
        position: { x: 410, y: 260 },
        draggable: false,
        data: {
          key: 'ROLE_FINANCE',
          label: 'Finance',
          subtitle: 'Cost of decisions',
          metric: costMetric,
          kind: 'role',
          active: Boolean(costEv),
          selected: selectedNode === 'ROLE_FINANCE',
          tone: costEv ? 'blue' : 'neutral',
        },
      },
      {
        id: 'ROLE_SALES',
        type: 'networkNode',
        position: { x: 605, y: 260 },
        draggable: false,
        data: {
          key: 'ROLE_SALES',
          label: 'Sales / Account',
          subtitle: 'Delivery promises',
          metric: commitMetric,
          kind: 'role',
          active: Boolean(commitEv),
          selected: selectedNode === 'ROLE_SALES',
          tone: commitEv?.payload.targetAtRisk ? 'warning' : commitEv ? 'good' : 'neutral',
        },
      },
      {
        id: 'ROLE_LEADERSHIP',
        type: 'networkNode',
        position: { x: 800, y: 260 },
        draggable: false,
        data: {
          key: 'ROLE_LEADERSHIP',
          label: 'Leadership',
          subtitle: 'One-line status',
          metric: statusMetric,
          kind: 'role',
          active: Boolean(statusEv),
          selected: selectedNode === 'ROLE_LEADERSHIP',
          tone: deliveryTone,
        },
      },
    ]

    const makeEdge = (
      id: string,
      source: GraphNodeKey,
      target: GraphNodeKey,
      active: boolean,
      label?: string,
      opts?: { sourceHandle?: string; targetHandle?: string; color?: string }
    ): Edge => {
      const stroke = active ? opts?.color ?? INK.series : '#2b2b2b'
      return {
        id,
        source,
        target,
        sourceHandle: opts?.sourceHandle,
        targetHandle: opts?.targetHandle,
        animated: active,
        label: active ? label : undefined,
        labelStyle: { fill: '#e5e5e5', fontSize: 11, fontWeight: 500 },
        labelBgStyle: { fill: '#111111', fillOpacity: 0.92, stroke: '#2c2c2c' },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
        markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 16, height: 16 },
        style: { stroke, strokeWidth: active ? 2 : 1.25 },
      }
    }

    const bestSavingsLabel = bestOpt
      ? bestOpt.payload.marginDelta != null
        ? `${formatMoney(bestOpt.payload.marginDelta, { signed: true, compact: true })} margin`
        : bestOpt.payload.costDelta > 0
          ? `saves ${formatMoney(bestOpt.payload.costDelta, { compact: true })}`
          : bestOpt.payload.costDelta < 0
            ? `costs ${formatMoney(-bestOpt.payload.costDelta, { compact: true })}`
            : undefined
      : undefined

    const deliveryToOptionsActive = Boolean(riskEv || optionEvs.length > 0)
    const optionsToCostActive = Boolean(optionEvs.length > 0 && costEv)
    const deliveryToCostActive = Boolean(!optionsToCostActive && forecastEv && costEv)
    const deliveryToCommitActive = Boolean(forecastEv && commitEv)
    const costToStatusActive = Boolean(costEv && statusEv)
    const commitToStatusActive = Boolean(commitEv && statusEv)

    const builtEdges: Edge[] = [
      makeEdge(
        'e-del-opt',
        'DELIVERY',
        'OPTIONS',
        deliveryToOptionsActive,
        deliveryMetric ?? undefined,
        { color: riskEv ? RISK_COLOR.warning : INK.series }
      ),
      makeEdge('e-opt-cost', 'OPTIONS', 'COST', optionsToCostActive, bestSavingsLabel),
      makeEdge('e-del-cost', 'DELIVERY', 'COST', deliveryToCostActive, costMetric ?? undefined),
      makeEdge(
        'e-del-commit',
        'DELIVERY',
        'COMMITMENT',
        deliveryToCommitActive,
        commitMetric ?? undefined,
        { color: commitEv?.payload.targetAtRisk ? RISK_COLOR.warning : RISK_COLOR.good }
      ),
      makeEdge('e-cost-status', 'COST', 'STATUS', costToStatusActive),
      makeEdge('e-commit-status', 'COMMITMENT', 'STATUS', commitToStatusActive),

      // Agent -> Role edges (top-to-bottom)
      makeEdge('e-del-pm', 'DELIVERY', 'ROLE_PM', Boolean(forecastEv), undefined, {
        sourceHandle: 'bottom',
        targetHandle: 'top',
      }),
      makeEdge(
        'e-opt-dev',
        'OPTIONS',
        'ROLE_DEVELOPERS',
        Boolean(workEv),
        devMetric ?? undefined,
        { sourceHandle: 'bottom', targetHandle: 'top' }
      ),
      makeEdge('e-cost-fin', 'COST', 'ROLE_FINANCE', Boolean(costEv), undefined, {
        sourceHandle: 'bottom',
        targetHandle: 'top',
      }),
      makeEdge(
        'e-commit-sales',
        'COMMITMENT',
        'ROLE_SALES',
        Boolean(commitEv),
        undefined,
        {
          sourceHandle: 'bottom',
          targetHandle: 'top',
          color: commitEv?.payload.targetAtRisk ? RISK_COLOR.warning : RISK_COLOR.good,
        }
      ),
      makeEdge(
        'e-status-exec',
        'STATUS',
        'ROLE_LEADERSHIP',
        Boolean(statusEv),
        undefined,
        { sourceHandle: 'bottom', targetHandle: 'top' }
      ),
    ]

    return { nodes: builtNodes, edges: builtEdges }
  }, [events, latestWorkChanged, selectedNode])

  const roleNodeShortcuts: Array<{ key: GraphNodeKey; label: string }> = [
    { key: 'DELIVERY', label: 'Delivery' },
    { key: 'OPTIONS', label: 'Options' },
    { key: 'COST', label: 'Cost' },
    { key: 'COMMITMENT', label: 'Commitment' },
    { key: 'STATUS', label: 'Status' },
    { key: 'ROLE_DEVELOPERS', label: 'Developers' },
  ]

  return (
    <div className="rounded-xl border border-[#222222] bg-[#0d0d0d]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222222] px-4 py-2.5">
        <div>
          <h2 className="text-sm font-semibold text-white">Agent &amp; role graph</h2>
          <p className="text-xs text-neutral-400">
            Click any node to inspect its outputs and engine inputs. Only edges carrying real events highlight.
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

      <div className="h-[380px] w-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodeClick={(_e, node) => onSelectNode(node.id as GraphNodeKey)}
          fitView
          fitViewOptions={{ padding: 0.16 }}
          proOptions={{ hideAttribution: true }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={true}
          minZoom={0.5}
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
    case 'ROLE_PM':
      return 'DELIVERY'
    default:
      return null
  }
}
