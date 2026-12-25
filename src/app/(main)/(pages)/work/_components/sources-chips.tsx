'use client'

import React from 'react'
import { ExternalLink, Mail, MessageSquare, Ticket } from 'lucide-react'

export interface SourceChipItem {
  id: string
  provider: string
  author: string
  sentAt: string
  excerpt: string
  url: string | null
}

function ProviderIcon({ provider }: { provider: string }) {
  if (provider === 'gmail') return <Mail className="h-3.5 w-3.5 text-red-500" />
  if (provider === 'slack') return <MessageSquare className="h-3.5 w-3.5 text-purple-500" />
  return <Ticket className="h-3.5 w-3.5 text-blue-500" />
}

function providerLabel(provider: string): string {
  if (provider === 'gmail') return 'Gmail'
  if (provider === 'slack') return 'Slack'
  if (provider === 'jira') return 'Jira'
  return provider
}

export function ProviderBadges({ providers }: { providers: string[] }) {
  return (
    <div className="flex items-center gap-1.5">
      {providers.map((p) => (
        <span
          key={p}
          title={providerLabel(p)}
          className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground"
        >
          <ProviderIcon provider={p} />
          <span>{providerLabel(p)}</span>
        </span>
      ))}
    </div>
  )
}

export default function SourcesChips({ sources }: { sources: SourceChipItem[] }) {
  if (sources.length === 0) return null

  return (
    <div className="flex flex-wrap gap-2">
      {sources.map((s) => {
        const inner = (
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs hover:bg-muted/60 transition-colors">
            <ProviderIcon provider={s.provider} />
            <span className="font-medium">{providerLabel(s.provider)}</span>
            <span className="text-muted-foreground">· {s.author}</span>
            {s.url && <ExternalLink className="h-3 w-3 text-muted-foreground" />}
          </span>
        )

        if (s.url) {
          return (
            <a
              key={s.id}
              href={s.url}
              target="_blank"
              rel="noreferrer"
              title={s.excerpt}
            >
              {inner}
            </a>
          )
        }
        return (
          <span key={s.id} title={s.excerpt}>
            {inner}
          </span>
        )
      })}
    </div>
  )
}
