'use client'

import React from 'react'
import type { NetworkChainSummary } from '@/lib/network/runner'
import type { StoredNetworkEvent } from '@/lib/network/events'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatPercent } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'
import type { GraphNodeKey } from './network-graph'

const ROLE_BADGE_STYLES: Record<string, string> = {
  DELIVERY: 'border-[#338ced]/40 bg-[#338ced]/10 text-[#7ab8ff]',
  OPTIONS: 'border-white/20 bg-white/10 text-white',
  COST: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  COMMITMENT: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  STATUS: 'border-white/25 bg-white/10 text-white',
  DEVELOPER: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
  HUMAN: 'border-[#338ced]/50 bg-[#338ced]/15 text-[#7ab8ff]',
}

function sourceToNodeKey(source: string): GraphNodeKey {
  if (source === 'DELIVERY') return 'DELIVERY'
  if (source === 'OPTIONS') return 'OPTIONS'
  if (source === 'COST') return 'COST'
  if (source === 'COMMITMENT') return 'COMMITMENT'
  if (source === 'STATUS') return 'STATUS'
  if (source === 'DEVELOPER') return 'ROLE_DEVELOPERS'
  return 'ROLE_PM'
}

export function ChainTimeline({
  chains,
  selectedChainId,
  events,
  onSelectChain,
  onSelectNode,
}: {
  chains: NetworkChainSummary[]
  selectedChainId: string | null
  events: StoredNetworkEvent[]
  onSelectChain: (chainId: string) => void
  onSelectNode: (key: GraphNodeKey) => void
}) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-[#222222] bg-[#111111]">
      <div className="border-b border-[#222222] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Event chain</h2>
          <span className="text-xs text-neutral-400">{events.length} events</span>
        </div>

        {chains.length > 0 && (
          <div className="mt-2.5">
            <Select
              value={selectedChainId ?? chains[0].chainId}
              onValueChange={onSelectChain}
            >
              <SelectTrigger
                aria-label="Select event chain"
                className="h-9 border-white/15 bg-[#0A0A0A] text-xs text-neutral-200 focus:ring-[#338ced]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {chains.map((c, idx) => (
                  <SelectItem key={c.chainId} value={c.chainId} className="text-xs">
                    <span className="font-medium">
                      {idx === 0 ? 'Latest · ' : ''}
                      {new Date(c.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                    {c.onTimeProbability !== null
                      ? ` · ${formatPercent(c.onTimeProbability)} on time`
                      : ''}
                    {` (${c.eventCount} events)`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {events.length === 0 ? (
          <p className="text-xs text-neutral-400">
            No events recorded yet. Run a check to see how each role agent responds.
          </p>
        ) : (
          <ol className="relative space-y-3 border-l border-white/10 pl-4">
            {events.map((ev) => (
              <li key={ev.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[#111111] bg-[#338ced]"
                />
                <button
                  type="button"
                  onClick={() => onSelectNode(sourceToNodeKey(ev.source))}
                  className="w-full rounded-lg border border-white/10 bg-[#0A0A0A] p-3 text-left transition-colors hover:border-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-medium ${
                        ROLE_BADGE_STYLES[ev.source] ?? 'border-white/15 text-neutral-300'
                      }`}
                    >
                      {ev.source}
                    </Badge>
                    <span className="font-mono text-[10px] text-neutral-500">
                      {new Date(ev.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium leading-relaxed text-neutral-100">
                    {ev.title}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-neutral-500">
                    <span>{ev.type.replace(/_/g, ' ').toLowerCase()}</span>
                    <span>→ {ev.audience.map((a) => a.replace('_', ' ').toLowerCase()).join(', ')}</span>
                  </div>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
