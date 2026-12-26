import Link from 'next/link'
import { auth, clerkClient } from '@clerk/nextjs/server'
import { ArrowRight, CheckCircle2, Circle, Code2, Hash, Inbox, Mail, Ticket, GitPullRequest } from 'lucide-react'
import { db } from '@/lib/db'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { listWork } from '../work/_actions'
import CatchButton from './_components/catch-button'

export const dynamic = 'force-dynamic'

const EVENT_LABEL: Record<string, string> = {
  caught: 'Caught a request',
  merged: 'Merged a follow-up',
  briefed: 'Brief written',
  started: 'Started in the editor',
  checked: 'Checked work against the brief',
  tests_suggested: 'Suggested tests',
  pr_opened: 'Opened a pull request',
  jira_moved: 'Moved the Jira ticket',
  replied: 'Replied to the requester',
  dismissed: 'Dismissed',
  drafted: 'Drafted the close',
}

const PROVIDER_ICON: Record<string, typeof Mail> = { gmail: Mail, slack: Hash, jira: Ticket }

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function timeAgo(d: Date) {
  const m = Math.round((Date.now() - d.getTime()) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return `${Math.round(h / 24)} d ago`
}

async function connectionStatus(userId: string) {
  const [user, slack, jira, tokens] = await Promise.all([
    db.user.findUnique({ where: { clerkId: userId }, include: { connections: { include: { GitHub: true } } } }),
    db.slack.findFirst({ where: { userId }, select: { id: true } }),
    db.jiraConnection.findFirst({ where: { project: { ownerId: userId } }, select: { projectId: true } }),
    db.personalAccessToken.count({ where: { userId, revokedAt: null } }),
  ])
  let gmail = false
  try {
    const clerkUser = await (await clerkClient()).users.getUser(userId)
    gmail = Boolean(clerkUser.privateMetadata?.googleAccessToken)
  } catch {
    gmail = false
  }
  const github = Boolean(user?.connections.some((c) => c.type === 'GitHub' && c.GitHub))
  return [
    { name: 'Gmail', ok: gmail, note: 'catch requests, reply in thread', href: '/connections', Icon: Mail },
    { name: 'Slack', ok: Boolean(slack), note: 'catch DMs, reply in thread', href: '/connections', Icon: Hash },
    { name: 'Jira', ok: Boolean(jira), note: 'assigned tickets, move to In Review', href: jira ? `/connections/jira/${jira.projectId}` : '/connections/jira', Icon: Ticket },
    { name: 'GitHub', ok: github, note: 'open pull requests', href: '/connections', Icon: GitPullRequest },
    { name: 'Editor', ok: tokens > 0, note: 'Claude Code, VS Code or Cursor', href: '/settings/editor', Icon: Code2 },
  ]
}

export default async function DashboardPage() {
  const { userId } = await auth()
  if (!userId) return null

  const weekAgo = new Date(Date.now() - 7 * 86_400_000)
  const [open, connections, doneThisWeek, events] = await Promise.all([
    listWork('open'),
    connectionStatus(userId),
    db.workItem.count({ where: { userId, status: 'done', updatedAt: { gte: weekAgo } } }),
    db.workItemEvent.findMany({
      where: { workItem: { userId } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { workItem: { select: { id: true, title: true } } },
    }),
  ])

  const stats = [
    { label: 'Open requests', value: open.length, hint: 'waiting for you' },
    { label: 'In progress', value: open.filter((w) => w.status === 'in_progress' || w.status === 'checking').length, hint: 'started in the editor' },
    { label: 'Ready to close', value: open.filter((w) => w.totalCount > 0 && w.doneCount >= w.totalCount - 1 && w.doneCount > 0).length, hint: 'checked, nearly done' },
    { label: 'Closed this week', value: doneThisWeek, hint: 'requesters told' },
  ]
  const missing = connections.filter((c) => !c.ok)

  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-[10] flex flex-wrap items-center justify-between gap-4 border-b bg-background/60 p-6 backdrop-blur-lg">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{greeting()}</h1>
          <p className="mt-1 text-sm text-muted-foreground">What people asked you for, and where each request stands.</p>
        </div>
        <CatchButton />
      </div>

      <div className="grid max-w-6xl gap-6 p-6">
        {missing.length > 0 && (
          <Card className="border-emerald-500/30 bg-emerald-500/5">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
              <p className="text-sm">
                <span className="font-semibold">Finish setting up:</span>{' '}
                connect {missing.map((m) => m.name).join(', ')} so Closer can catch and close requests there.
              </p>
              <Link href={missing[0].href} className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-600 hover:underline dark:text-emerald-400">
                Connect {missing[0].name} <ArrowRight className="h-4 w-4" />
              </Link>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <Card key={s.label}>
              <CardContent className="p-5">
                <p className="text-sm text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">{s.value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{s.hint}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Needs you</CardTitle>
              <Link href="/work" className="text-sm text-muted-foreground hover:text-foreground">All work</Link>
            </CardHeader>
            <CardContent className="grid gap-2">
              {open.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                  <Inbox className="h-8 w-8 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">No open requests. Press Catch now to read Gmail, Slack and Jira.</p>
                </div>
              ) : (
                open.slice(0, 6).map((w) => (
                  <Link key={w.id} href={`/work/${w.id}`} className="group rounded-lg border p-3 transition-colors hover:bg-muted/50">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium group-hover:underline">{w.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          From {w.requesterName}
                          {w.jiraKey ? ` · ${w.jiraKey}` : ''}
                          {w.dueAt ? ` · due ${new Date(w.dueAt).toLocaleDateString()}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
                        {w.providers.map((p) => {
                          const Icon = PROVIDER_ICON[p] ?? Inbox
                          return <Icon key={p} className="h-4 w-4" aria-label={p} />
                        })}
                      </div>
                    </div>
                    {w.totalCount > 0 && (
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(w.doneCount / w.totalCount) * 100}%` }} />
                        </div>
                        <span className="text-xs tabular-nums text-muted-foreground">{w.doneCount}/{w.totalCount} done</span>
                      </div>
                    )}
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <div className="grid content-start gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Connections</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-1">
                {connections.map((c) => (
                  <Link key={c.name} href={c.href} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted/50">
                    <c.Icon className="h-4 w-4 text-muted-foreground" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{c.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{c.note}</p>
                    </div>
                    {c.ok ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" /> Connected
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                        <Circle className="h-4 w-4" /> Connect
                      </span>
                    )}
                  </Link>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent activity</CardTitle>
              </CardHeader>
              <CardContent>
                {events.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing yet.</p>
                ) : (
                  <ol className="grid gap-3">
                    {events.map((e) => (
                      <li key={e.id} className="text-sm">
                        <Link href={`/work/${e.workItem.id}`} className="hover:underline">
                          {EVENT_LABEL[e.type] ?? e.type}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {e.workItem.title} · {timeAgo(e.createdAt)}
                        </p>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
