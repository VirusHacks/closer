import React from 'react'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { AlertTriangle, ExternalLink } from 'lucide-react'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { db } from '@/lib/db'
import { NEXT_RELEASE_SPRINT_NAME } from '@/lib/network/constants'
import { loadProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import { Metric } from '@/components/project'

type Props = {
  params: { projectId: string }
}

const PRIORITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }
const DAY_MS = 24 * 60 * 60 * 1000

const STATUS_WORDS: Record<string, string> = { TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review' }

const QATesterDashboard = async ({ params }: Props) => {
  let userId = ''
  let canManage = false

  try {
    const access = await requireProjectAccess(params.projectId)
    userId = access.userId
    canManage =
      access.role === 'OWNER' ||
      access.role === 'ADMIN' ||
      access.departmentRole === 'PROJECT_MANAGER'
  } catch (err) {
    if (!(err instanceof AccessError)) throw err
    if (err.code === 'UNAUTHENTICATED') redirect('/sign-in')
    const { userId: authUserId } = auth()
    const user = authUserId
      ? await db.user.findUnique({ where: { clerkId: authUserId }, select: { isSuperUser: true } })
      : null
    if (!user?.isSuperUser) notFound()
    // Super users can look, but project actions only accept members, so offer no buttons.
    userId = authUserId ?? ''
  }

  const now = new Date()

  // Same current-release scope as loadProjectEvidenceBundle so quality.openBugs always matches!
  const [bundle, openIssues, inReviewChanges, pendingDecisions] = await Promise.all([
    loadProjectEvidenceBundle(params.projectId, {
      userId,
      role: 'QA',
      canManage,
    }),
    db.issue.findMany({
      where: {
        projectId: params.projectId,
        isArchived: false,
        status: { not: 'DONE' },
        NOT: { sprint: { is: { status: 'PLANNED', name: NEXT_RELEASE_SPRINT_NAME } } },
      },
      select: {
        id: true,
        number: true,
        title: true,
        type: true,
        status: true,
        priority: true,
        createdAt: true,
        externalKey: true,
        externalUrl: true,
        assignee: { select: { name: true } },
      },
    }),
    db.issueStatusChange.findMany({
      where: {
        projectId: params.projectId,
        toStatus: 'IN_REVIEW',
      },
      orderBy: { changedAt: 'desc' },
      select: { issueId: true, changedAt: true },
    }),
    db.agentDecision.findMany({
      where: {
        projectId: params.projectId,
        status: 'PENDING_HUMAN',
        relatedThreadId: { startsWith: 'network:' },
        actionPayload: { path: ['recommended'], equals: true },
      },
      select: { id: true, title: true, actionPayload: true },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  // Latest IN_REVIEW transition timestamp per issue (never updatedAt!)
  const reviewEnteredAt = new Map<string, Date>()
  for (const ch of inReviewChanges) {
    if (!reviewEnteredAt.has(ch.issueId)) {
      reviewEnteredAt.set(ch.issueId, ch.changedAt)
    }
  }

  const readyToTest = openIssues
    .filter((i) => i.status === 'IN_REVIEW')
    .map((i) => {
      const entered = reviewEnteredAt.get(i.id) ?? null
      const waitDays = entered
        ? Math.max(0, Math.floor((now.getTime() - entered.getTime()) / DAY_MS))
        : null
      return { ...i, waitDays, enteredMs: entered?.getTime() ?? i.createdAt.getTime() }
    })
    .sort((a, b) => {
      const p = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9)
      if (p !== 0) return p
      return a.enteredMs - b.enteredMs // longest waiting first
    })

  const openBugsAndHigh = openIssues
    .filter((i) => i.type === 'BUG' || i.priority === 'CRITICAL' || i.priority === 'HIGH')
    .sort((a, b) => {
      const p = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9)
      if (p !== 0) return p
      return a.type === 'BUG' ? -1 : 1
    })

  // Check if any pending plan would move bugs + capture Quality check's reason
  const openBugIds = new Set(openIssues.filter((i) => i.type === 'BUG').map((i) => i.id))
  const plansTouchingBugs: Array<{ title: string; bugCount: number; qualityReason: string | null }> = []
  for (const dec of pendingDecisions) {
    const ap = (dec.actionPayload ?? {}) as {
      targetIssueIds?: string[]
      negotiation?: { stances?: { QUALITY?: { stance?: string; reason?: string } } }
    }
    const movedBugs = (ap.targetIssueIds ?? []).filter((id) => openBugIds.has(id)).length
    const qualityStance = ap.negotiation?.stances?.QUALITY
    if (movedBugs > 0 || qualityStance?.stance === 'object') {
      plansTouchingBugs.push({
        title: dec.title,
        bugCount: movedBugs,
        qualityReason: qualityStance?.reason ?? null,
      })
    }
  }

  const keyOf = (i: (typeof openIssues)[number]) => i.externalKey ?? `${bundle.project.key}-${i.number}`
  const hrefOf = (i: (typeof openIssues)[number]) =>
    i.externalUrl ?? `/projects/${params.projectId}/project-manager/issues/${i.id}`

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-8">
      {/* 1. Opening answer sentence (replaces the 4 stat tiles) */}
      <header className="space-y-2 border-b border-white/10 pb-6">
        <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
          {readyToTest.length} ticket{readyToTest.length === 1 ? ' is' : 's are'} ready to test.{' '}
          <Metric
            evidence={bundle.evidence.openBugs}
            projectId={params.projectId}
            inline
            valueClassName="font-semibold text-white"
          />{' '}
          bug{bundle.counts.openBugs === 1 ? ' is' : 's are'} still open.
        </h1>
        <p className="text-sm text-neutral-400">
          Waiting time in review is measured from the ticket&rsquo;s status change, not its last edit.
        </p>
      </header>

      {/* Pending plan bug warning with Quality check's reason */}
      {plansTouchingBugs.length > 0 && (
        <section
          role="region"
          aria-label="Pending plan quality warning"
          className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-5 space-y-2"
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-100">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>The recommended plan may affect quality</span>
          </p>
          <ul className="space-y-1.5 text-sm text-amber-100/90">
            {plansTouchingBugs.map((p, idx) => (
              <li key={idx}>
                <strong className="font-medium text-white">{p.title}:</strong>{' '}
                {p.qualityReason ??
                  `Would move ${p.bugCount} open bug${p.bugCount === 1 ? '' : 's'} out of this release.`}{' '}
                <Link
                  href={`/projects/${params.projectId}/project-manager/plan`}
                  className="underline underline-offset-4 text-white"
                >
                  Review on Plan
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 2. Ready to test (IN_REVIEW) first */}
      <section aria-labelledby="ready-to-test-heading" className="space-y-3">
        <h2 id="ready-to-test-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Ready to test ({readyToTest.length})
        </h2>
        {readyToTest.length === 0 ? (
          <p className="text-sm text-neutral-400">Nothing is waiting in review right now.</p>
        ) : (
          <ul className="divide-y divide-white/10 border-y border-white/10">
            {readyToTest.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <a
                    href={hrefOf(i)}
                    className="inline-flex max-w-full items-center gap-1.5 font-medium text-white hover:underline"
                    {...(i.externalUrl ? { target: '_blank', rel: 'noreferrer' } : {})}
                  >
                    <span className="font-mono text-xs text-neutral-400">{keyOf(i)}</span>
                    <span className="truncate">{i.title}</span>
                    {i.externalUrl && <ExternalLink className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />}
                  </a>
                  <p className="text-xs text-neutral-400">
                    {i.waitDays !== null
                      ? `Waiting ${i.waitDays === 0 ? 'less than a day' : `${i.waitDays} day${i.waitDays === 1 ? '' : 's'}`} in review`
                      : 'Review start time not recorded'}
                    {' · '}
                    {i.assignee?.name ?? 'Unassigned'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {i.type === 'BUG' && (
                    <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">
                      Bug
                    </span>
                  )}
                  <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-neutral-300">
                    {i.priority.charAt(0) + i.priority.slice(1).toLowerCase()}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Open bugs and high-priority tickets */}
      <section aria-labelledby="open-bugs-heading" className="space-y-3">
        <h2 id="open-bugs-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Open bugs and high-priority tickets ({openBugsAndHigh.length})
        </h2>
        {openBugsAndHigh.length === 0 ? (
          <p className="text-sm text-neutral-400">No open bugs or high-priority tickets in this release.</p>
        ) : (
          <ul className="divide-y divide-white/10 border-y border-white/10">
            {openBugsAndHigh.slice(0, 20).map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <a
                    href={hrefOf(i)}
                    className="inline-flex max-w-full items-center gap-1.5 font-medium text-white hover:underline"
                    {...(i.externalUrl ? { target: '_blank', rel: 'noreferrer' } : {})}
                  >
                    <span className="font-mono text-xs text-neutral-400">{keyOf(i)}</span>
                    <span className="truncate">{i.title}</span>
                    {i.externalUrl && <ExternalLink className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />}
                  </a>
                  <p className="text-xs text-neutral-400">
                    {STATUS_WORDS[i.status] ?? i.status} · {i.assignee?.name ?? 'Unassigned'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {i.type === 'BUG' && (
                    <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">
                      Bug
                    </span>
                  )}
                  <span className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-neutral-300">
                    {i.priority.charAt(0) + i.priority.slice(1).toLowerCase()}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {openBugsAndHigh.length > 20 && (
          <p className="text-sm text-neutral-400">
            Showing the 20 most urgent of {openBugsAndHigh.length}.{' '}
            <Link
              href={`/projects/${params.projectId}/project-manager/issues?status=OPEN`}
              className="text-neutral-200 underline underline-offset-4 hover:text-white"
            >
              See all open tickets
            </Link>
          </p>
        )}
      </section>
    </main>
  )
}

export default QATesterDashboard
