import path from 'node:path'
import Link from 'next/link'
import { auth } from '@clerk/nextjs/server'
import { listTokens } from '@/lib/pat'
import TokenPanel, { type SerializedToken } from './_components/token-panel'
import { ArrowLeft } from 'lucide-react'

export const dynamic = 'force-dynamic'

export default async function EditorSettingsPage() {
  const { userId } = await auth()
  if (!userId) return null

  const rows = await listTokens(userId)
  const serialized: SerializedToken[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    prefix: r.prefix,
    lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
  }))

  const baseUrl = process.env.NEXT_PUBLIC_URL || 'https://localhost:3000'
  const localPath =
    process.env.NODE_ENV === 'development'
      ? path.resolve(process.cwd(), 'mcp-server/dist/index.js')
      : undefined

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-[10] flex items-center justify-between border-b bg-background/50 p-6 backdrop-blur-lg">
        <div className="flex items-center gap-3">
          <Link
            href="/settings"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Settings
          </Link>
          <span className="text-muted-foreground">/</span>
          <h1 className="text-3xl font-semibold">Connect your editor</h1>
        </div>
      </div>

      <div className="p-6">
        <TokenPanel initialTokens={serialized} baseUrl={baseUrl} localPath={localPath} />
      </div>
    </div>
  )
}
