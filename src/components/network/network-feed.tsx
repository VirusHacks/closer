import React from 'react'
import Link from 'next/link'
import { ArrowUpRight, Network } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { StoredNetworkEvent } from '@/lib/network/events'

export function NetworkFeed({
  projectId,
  events,
  title = 'Agent network feed',
  emptyText = 'No network events for this role yet. Run a check from the Agent network view.',
}: {
  projectId: string
  events: StoredNetworkEvent[]
  title?: string
  emptyText?: string
}) {
  return (
    <div className="rounded-xl border border-[#222222] bg-[#111111] p-4">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <Network className="h-4 w-4 text-[#338ced]" />
          <h3 className="text-sm font-semibold text-white">{title}</h3>
        </div>
        <Link
          href={`/projects/${projectId}/project-manager/network`}
          className="inline-flex items-center gap-1 text-xs text-[#7ab8ff] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
        >
          Open network
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {events.length === 0 ? (
        <p className="mt-3 text-xs text-neutral-400">{emptyText}</p>
      ) : (
        <ul className="mt-3 divide-y divide-white/10">
          {events.map((ev) => (
            <li key={ev.id} className="py-2.5 first:pt-0 last:pb-0">
              <Link
                href={`/projects/${projectId}/project-manager/network?chain=${ev.chainId}`}
                className="group block rounded-md p-1.5 -m-1.5 transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#338ced]"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant="outline"
                    className="border-white/15 bg-white/5 text-[10px] font-medium text-neutral-300"
                  >
                    {ev.source}
                  </Badge>
                  <span className="font-mono text-[10px] text-neutral-500">
                    {new Date(ev.createdAt).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-neutral-100 group-hover:text-white">
                  {ev.title}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
