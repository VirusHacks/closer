import Link from 'next/link'
import { db } from '@/lib/db'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/** Jira connects per project (site, project key and token), so it has its own card and setup page. */
export default async function JiraCard({ userId }: { userId: string }) {
  const connections = await db.jiraConnection.findMany({
    where: { project: { ownerId: userId } },
    select: { projectId: true, baseUrl: true, jiraProjectKey: true, lastSyncedAt: true },
    orderBy: { createdAt: 'asc' },
  })
  return (
    <Card className="flex w-full flex-col gap-4 p-1">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <CardTitle className="text-lg">Jira</CardTitle>
          <CardDescription>
            Read tickets assigned to you, and move them to In Review with the pull request link when work is sent.
          </CardDescription>
          {connections.map((c) => (
            <Link key={c.projectId} href={`/connections/jira/${c.projectId}`} className="mt-1 text-sm text-foreground underline-offset-4 hover:underline">
              {c.jiraProjectKey} · {new URL(c.baseUrl).host}
              {c.lastSyncedAt ? ` · synced ${c.lastSyncedAt.toLocaleString()}` : ''}
            </Link>
          ))}
        </div>
        <Link
          href="/connections/jira"
          className="inline-flex h-9 shrink-0 items-center rounded-md border px-3 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {connections.length ? 'Add another' : 'Connect'}
        </Link>
      </CardHeader>
    </Card>
  )
}
