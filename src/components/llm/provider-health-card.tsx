'use client'

import React, { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Cpu, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface ProviderHealthEntry {
  name: 'groq' | 'openrouter' | 'gemini' | 'openai'
  configured: boolean
  defaultModel: string
  lastOk: string | null
  lastError: string | null
}

export interface LLMHealthData {
  configuredCount: number
  activeProvider: string | null
  providers: ProviderHealthEntry[]
}

const PROVIDER_LABELS: Record<string, string> = {
  groq: 'Groq',
  openrouter: 'OpenRouter',
  gemini: 'Gemini',
  openai: 'OpenAI',
}

export function LLMProviderBadge({ health }: { health: LLMHealthData | null }) {
  if (!health) {
    return (
      <Badge variant="outline" className="border-white/15 bg-white/5 text-xs text-neutral-400">
        AI: checking…
      </Badge>
    )
  }

  if (health.configuredCount === 0) {
    return (
      <Badge variant="outline" className="border-white/15 bg-white/5 text-xs text-neutral-300">
        AI: Templates only (no key)
      </Badge>
    )
  }

  const label = health.activeProvider ? PROVIDER_LABELS[health.activeProvider] ?? health.activeProvider : 'Configured'
  return (
    <Badge variant="outline" className="border-[#338ced]/40 bg-[#338ced]/10 text-xs text-[#7ab8ff]">
      AI: {label}
      {health.configuredCount > 1 ? ` +${health.configuredCount - 1} fallback` : ''}
    </Badge>
  )
}

export function LLMProviderHealthCard() {
  const [health, setHealth] = useState<LLMHealthData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/llm/health', { cache: 'no-store' })
      if (!res.ok) throw new Error(`Status ${res.status}`)
      const data = (await res.json()) as LLMHealthData
      setHealth(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check AI providers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <Card className="border-[#222222] bg-[#111111]">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base text-white">
            <Cpu className="h-4 w-4 text-[#338ced]" />
            AI Provider Chain
          </CardTitle>
          <CardDescription className="text-xs text-neutral-400">
            Fallback order for optional phrasing and assistants. The Agent Network runs deterministically even with no AI key.
          </CardDescription>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={load}
          disabled={loading}
          className="border-white/15 bg-transparent text-xs text-neutral-300 hover:bg-white/5"
        >
          <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </CardHeader>
      <CardContent>
        {error ? (
          <p className="text-xs text-amber-400">{error}</p>
        ) : !health ? (
          <p className="text-xs text-neutral-400">Checking configured providers…</p>
        ) : (
          <div className="space-y-2">
            {health.configuredCount === 0 && (
              <p className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-xs text-neutral-300">
                No AI provider key configured. Set <code className="text-white">GROQ_API_KEY</code>,{' '}
                <code className="text-white">OPENROUTER_API_KEY</code>, or{' '}
                <code className="text-white">GEMINI_API_KEY</code> in <code className="text-white">.env.local</code> for AI phrasing and chat assistants.
              </p>
            )}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {health.providers.map((p, idx) => (
                <div
                  key={p.name}
                  className="rounded-lg border border-white/10 bg-[#0A0A0A] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-white">
                      {idx + 1}. {PROVIDER_LABELS[p.name] ?? p.name}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        p.configured
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-white/5 text-neutral-500'
                      }`}
                    >
                      {p.configured ? 'Configured' : 'Not set'}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-[11px] text-neutral-400" title={p.defaultModel}>
                    {p.defaultModel}
                  </p>
                  {p.lastOk && (
                    <p className="mt-1 text-[10px] text-emerald-400/80">
                      Last OK: {new Date(p.lastOk).toLocaleTimeString()}
                    </p>
                  )}
                  {p.lastError && (
                    <p className="mt-1 truncate text-[10px] text-amber-400/90" title={p.lastError}>
                      Last error: {p.lastError}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
