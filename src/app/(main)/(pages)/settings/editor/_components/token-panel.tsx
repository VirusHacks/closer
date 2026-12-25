'use client'

import React, { useMemo, useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Check, Copy, KeyRound, Trash2 } from 'lucide-react'
import { editorConfigs } from '@/lib/work/editor-config'
import { createEditorToken, revokeEditorToken } from '../_actions'

export interface SerializedToken {
  id: string
  name: string
  prefix: string
  lastUsedAt: string | null
  createdAt: string
  revokedAt: string | null
}

interface TokenPanelProps {
  initialTokens: SerializedToken[]
  baseUrl: string
  localPath?: string
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Never'
  return new Date(iso).toLocaleString()
}

function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={handleCopy} className="gap-1.5">
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? 'Copied' : label}
    </Button>
  )
}

export default function TokenPanel({ initialTokens, baseUrl, localPath }: TokenPanelProps) {
  const [tokens, setTokens] = useState<SerializedToken[]>(initialTokens)
  const [name, setName] = useState('')
  const [createdToken, setCreatedToken] = useState<string | null>(null)
  const [useLocalPath, setUseLocalPath] = useState(Boolean(localPath))
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const snippets = useMemo(() => {
    if (!createdToken) return null
    return editorConfigs(baseUrl, createdToken, {
      localPath: useLocalPath ? localPath : undefined,
    })
  }, [baseUrl, createdToken, localPath, useLocalPath])

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        const res = await createEditorToken(name || 'Editor token')
        setCreatedToken(res.token)
        setTokens((prev) => [
          {
            id: res.id,
            name: name.trim() || 'Editor token',
            prefix: res.prefix,
            lastUsedAt: null,
            createdAt: new Date().toISOString(),
            revokedAt: null,
          },
          ...prev,
        ])
        setName('')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to create token')
      }
    })
  }

  const handleRevoke = (id: string) => {
    setError(null)
    startTransition(async () => {
      try {
        const res = await revokeEditorToken(id)
        if (res.ok) {
          const now = new Date().toISOString()
          setTokens((prev) =>
            prev.map((t) => (t.id === id ? { ...t, revokedAt: now } : t)),
          )
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to revoke token')
      }
    })
  }

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <KeyRound className="h-5 w-5" />
            Create a personal access token
          </CardTitle>
          <CardDescription>
            Use a personal access token to read your briefs and check your work from VS Code, Cursor or Claude Code.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-3">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Token name (e.g. VS Code laptop)"
              disabled={isPending}
              className="flex-1"
            />
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Creating...' : 'Create token'}
            </Button>
          </form>
          {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
        </CardContent>
      </Card>

      {createdToken && snippets && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader>
            <CardTitle className="text-lg">Your new token</CardTitle>
            <CardDescription className="text-amber-600 dark:text-amber-400">
              This token is shown once. Anyone with it can read your briefs.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex items-center gap-2 rounded-md border bg-background p-3 font-mono text-xs break-all">
              <span className="flex-1 select-all">{createdToken}</span>
              <CopyButton value={createdToken} label="Copy token" />
            </div>

            {localPath && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={useLocalPath}
                  onChange={(e) => setUseLocalPath(e.target.checked)}
                />
                Use local MCP server path ({localPath})
              </label>
            )}

            <Tabs defaultValue="vscode">
              <TabsList>
                <TabsTrigger value="vscode">VS Code (.vscode/mcp.json)</TabsTrigger>
                <TabsTrigger value="cursor">Cursor (~/.cursor/mcp.json)</TabsTrigger>
                <TabsTrigger value="claude">Claude Code</TabsTrigger>
              </TabsList>

              <TabsContent value="vscode" className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Add this to .vscode/mcp.json in your workspace:</span>
                  <CopyButton value={snippets.vscode} />
                </div>
                <pre className="overflow-x-auto rounded-md border bg-background p-3 text-xs">
                  <code>{snippets.vscode}</code>
                </pre>
              </TabsContent>

              <TabsContent value="cursor" className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Add this to ~/.cursor/mcp.json:</span>
                  <CopyButton value={snippets.cursor} />
                </div>
                <pre className="overflow-x-auto rounded-md border bg-background p-3 text-xs">
                  <code>{snippets.cursor}</code>
                </pre>
              </TabsContent>

              <TabsContent value="claude" className="mt-3 space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Run this in your terminal:</span>
                  <CopyButton value={snippets.claudeCode} />
                </div>
                <pre className="overflow-x-auto rounded-md border bg-background p-3 text-xs whitespace-pre-wrap break-all">
                  <code>{snippets.claudeCode}</code>
                </pre>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Active and revoked tokens</CardTitle>
          <CardDescription>
            Revoking a token immediately stops any editor using it from accessing your briefs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {tokens.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No tokens yet. Create one above to connect your editor.
            </p>
          ) : (
            <div className="divide-y">
              {tokens.map((t) => {
                const revoked = Boolean(t.revokedAt)
                return (
                  <div
                    key={t.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm">{t.name}</span>
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                          {t.prefix}…
                        </code>
                        {revoked && <Badge variant="secondary">Revoked</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Created {formatDate(t.createdAt)} · Last used {formatDate(t.lastUsedAt)}
                      </p>
                    </div>
                    {!revoked && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isPending}
                        onClick={() => handleRevoke(t.id)}
                        className="text-red-500 hover:text-red-600 gap-1.5 self-start sm:self-center"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Revoke
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
