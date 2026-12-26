import React from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowUpRight, Bug, CheckCircle2, Eye, ShieldAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { db } from '@/lib/db'
import { getRoleFeedEvents } from '@/lib/network'
import { NetworkFeed } from '@/components/network/network-feed'
import { cn } from '@/lib/utils'
import { getProjectById } from '../../_actions/project-actions'

type Props = {
  params: { projectId: string }
}

const PRIORITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as const
const WEEK_MS = 7 * 24 * 3600 * 1000

/**
 * QA view: the bugs and high-priority tickets still open in the current release, what is
 * waiting in review, and the Quality agent's notes (it objects to plans that would drop bugs).
 * Everything comes from the mirrored Jira tickets and the agent network's stored events.
 */
const QATesterDashboard = async ({ params }: Props) => {
  const { data: project, error } = await getProjectById(params.projectId)
  if (error || !project) notFound()

  const activeSprint = await db.sprint.findFirst({
    where: { projectId: params.projectId, status: 'ACTIVE' },
    orderBy: { startDate: 'desc' },
    select: { id: true, name: true },
  })
  // The current release is the active sprint; without one, everything not in a finished sprint.
  const scope = activeSprint
    ? { sprintId: activeSprint.id }
    : { OR: [{ sprintId: null }, { sprint: { status: { not: 'COMPLETED' as const } } }] }

  const [open, recentlyDone, qaFeed] = await Promise.all([
    db.issue.findMany({
      where: { projectId: params.projectId, isArchived: false, status: { not: 'DONE' }, ...scope },
      select: {
        id: true, number: true, title: true, type: true, status: true, priority: true,
        externalKey: true, externalUrl: true, assignee: { select: { name: true } },
      },
    }),
    db.issue.count({
      where: { projectId: params.projectId, isArchived: false, status: 'DONE', completedAt: { gte: new Date(Date.now() - WEEK_MS) }, ...scope },
    }),
    getRoleFeedEvents(params.projectId, 'QA_TESTER', 6).catch(() => []),
  ])

  const isProtected = (i: (typeof open)[number]) => i.type === 'BUG' || i.priority === 'HIGH' || i.priority === 'CRITICAL'
  const bugs = open.filter((i) => i.type === 'BUG')
  const protectedOpen = open
    .filter(isProtected)
    .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.type === 'BUG' ? -1 : 1))
  const inReview = open.filter((i) => i.status === 'IN_REVIEW')
  const keyOf = (i: (typeof open)[number]) => i.externalKey ?? `${project.key}-${i.number}`
  const issueHref = (i: (typeof open)[number]) => i.externalUrl ?? `/projects/${params.projectId}/project-manager/issues/${i.id}`

  const tiles = [
    { label: 'Open bugs', value: bugs.length, note: activeSprint ? `in ${activeSprint.name}` : 'in this release', icon: Bug, tone: bugs.length ? 'text-amber-300' : 'text-emerald-300' },
    { label: 'Bugs and high-priority tickets', value: protectedOpen.length, note: 'still open · the Quality agent protects these', icon: ShieldAlert, tone: '' },
    { label: 'Waiting in review', value: inReview.length, note: 'ready to test', icon: Eye, tone: '' },
    { label: 'Finished this week', value: recentlyDone, note: 'worth a final check', icon: CheckCircle2, tone: '' },
  ]

  const IssueRow = ({ i }: { i: (typeof open)[number] }) => (
    <li className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="min-w-0">
        <a href={issueHref(i)} className="block truncate text-white hover:underline" {...(i.externalUrl ? { target: '_blank', rel: 'noreferrer' } : {})}>
          <span className="mr-2 font-mono text-xs text-neutral-400">{keyOf(i)}</span>
          {i.title}
        </a>
        <span className="text-xs text-neutral-400">
          {i.status.replace('_', ' ').toLowerCase()} · {i.assignee?.name ?? 'unassigned'}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {i.type === 'BUG' && <Badge variant="outline" className="border-amber-500/40 text-[10px] text-amber-300">Bug</Badge>}
        <Badge variant="outline" className={cn('text-[10px]', i.priority === 'CRITICAL' || i.priority === 'HIGH' ? 'border-red-500/40 text-red-300' : 'text-neutral-400')}>
          {i.priority.toLowerCase()}
        </Badge>
      </span>
    </li>
  )

  return (
    <div className="flex flex-col">
      <div className="border-b p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-orange-500/10">
            <Bug className="h-6 w-6 text-orange-500" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">QA</h1>
            <p className="text-sm text-muted-foreground">
              {project.name}: open bugs, what is ready to test, and the Quality agent&apos;s notes
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
              <div className="flex items-center justify-between text-sm text-neutral-400">
                <span>{t.label}</span>
                <t.icon className="h-4 w-4" aria-hidden />
              </div>
              <p className={cn('mt-2 text-3xl font-semibold tabular-nums', t.tone)}>{t.value}</p>
              <p className="mt-1 text-xs text-neutral-400">{t.note}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,1fr)]">
          <div className="space-y-4">
            <section className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
              <h2 className="text-base font-semibold">Bugs and high-priority tickets still open</h2>
              {protectedOpen.length === 0 ? (
                <p className="mt-3 text-sm text-neutral-400">None open in this release.</p>
              ) : (
                <ul className="mt-2 divide-y divide-white/10">
                  {protectedOpen.slice(0, 12).map((i) => <IssueRow key={i.id} i={i} />)}
                </ul>
              )}
              {protectedOpen.length > 12 && (
                <Link href={`/projects/${params.projectId}/project-manager/issues`} className="mt-3 inline-flex items-center gap-1 text-sm text-[#7ab8ff] hover:underline">
                  All {protectedOpen.length} in Tickets <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              )}
            </section>

            <section className="rounded-xl border border-[#222222] bg-[#111111] p-5 text-white">
              <h2 className="text-base font-semibold">Waiting in review</h2>
              {inReview.length === 0 ? (
                <p className="mt-3 text-sm text-neutral-400">Nothing in review right now.</p>
              ) : (
                <ul className="mt-2 divide-y divide-white/10">
                  {inReview.slice(0, 8).map((i) => <IssueRow key={i.id} i={i} />)}
                </ul>
              )}
            </section>
          </div>

          <NetworkFeed
            projectId={params.projectId}
            events={qaFeed}
            title="Quality agent notes"
            emptyText="No notes yet. When the project manager runs a check, the Quality agent flags any plan that would drop bugs or high-priority work."
          />
        </div>
      </div>
    </div>
  )
}

export default QATesterDashboard
