import React from 'react'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { ArrowUpRight } from 'lucide-react'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { db } from '@/lib/db'
import { classifyRiskBand, formatDay } from '@/lib/network/constants'
import { buildPromiseChance, p85DateLabel, p85DateWording } from '@/lib/evidence'
import { loadProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import { Metric, StaleNote, StatusChip, Unknown } from '@/components/project'

type Props = {
  params: { projectId: string }
}

const SALES_TOOLS = [
  { href: 'customers', label: 'Customers', description: 'Uploaded customer accounts and 360 views' },
  { href: 'new-leads', label: 'New leads', description: 'Lead upload and conversion list' },
  { href: 'orders', label: 'Orders', description: 'Uploaded order records' },
  { href: 'revenue', label: 'Revenue', description: 'Uploaded revenue analytics' },
  { href: 'assistant', label: 'Assistant', description: 'Sales video assistant' },
] as const

const SalesPage = async ({ params }: Props) => {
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

  const bundle = await loadProjectEvidenceBundle(params.projectId, {
    userId,
    role: 'SALES',
    canManage,
  })

  const commitmentEvent = bundle.events.latestCommitment
  const rawCommitments = commitmentEvent?.payload.commitments ?? []

  // Sort riskiest first (lowest probability first, then soonest date)
  const promises = [...rawCommitments].sort(
    (a, b) =>
      a.onTimeProbability - b.onTimeProbability ||
      a.committedDate.localeCompare(b.committedDate) ||
      a.id.localeCompare(b.id),
  )

  const atRiskCount = promises.filter((p) => classifyRiskBand(p.onTimeProbability) === 'at_risk').length
  const watchCount = promises.filter((p) => classifyRiskBand(p.onTimeProbability) === 'watch').length

  const headline =
    !commitmentEvent
      ? 'Customer promises have not been checked yet.'
      : promises.length === 0
        ? 'No customer promises are recorded yet.'
      : atRiskCount > 0
        ? `${atRiskCount} of ${promises.length} promise${promises.length === 1 ? ' is' : 's are'} at risk.`
        : watchCount > 0
          ? `${watchCount} of ${promises.length} promise${promises.length === 1 ? ' needs' : 's need'} watching.`
          : `All ${promises.length} promise${promises.length === 1 ? ' is' : 's are'} on track.`

  const evidenceContext = {
    projectId: params.projectId,
    forecastEvent: bundle.events.latestForecast,
    costEvent: bundle.events.latestCost,
    commitmentEvent,
  }

  const p85Iso =
    bundle.evidence.dateSafe.known && typeof bundle.evidence.dateSafe.value === 'string'
      ? bundle.evidence.dateSafe.value
      : null

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-10">
      {/* 1. Headline */}
      <header className="space-y-2 border-b border-white/10 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
            {headline}
          </h1>
          {promises.length > 0 && (
            <StatusChip
              band={atRiskCount > 0 ? 'at_risk' : watchCount > 0 ? 'watch' : 'safe'}
            />
          )}
        </div>
        {bundle.events.latestForecast?.payload.targetDate && (
          <p className="text-sm text-neutral-300 flex flex-wrap items-baseline gap-1.5">
            <span>Whole release:</span>
            <Metric
              evidence={bundle.evidence.targetChance}
              projectId={params.projectId}
              inline
              valueClassName="font-semibold text-white"
            />
            <span>
              chance of finishing by {formatDay(bundle.events.latestForecast.payload.targetDate)}.
            </span>
          </p>
        )}
        <StaleNote staleness={bundle.staleness} />
      </header>

      {/* 2. Promises table (riskiest first) */}
      <section aria-labelledby="promises-heading" className="space-y-3">
        <h2 id="promises-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          Promises ({promises.length})
        </h2>

        {promises.length === 0 ? (
          <p className="text-sm text-neutral-400">
            {commitmentEvent
              ? 'When promises are added to this release, their odds appear here from the latest check.'
              : 'Promises and their odds appear here after the project manager runs the first check.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Customer promises sorted riskiest first</caption>
              <thead className="border-b border-white/15 text-xs uppercase text-neutral-400">
                <tr>
                  <th scope="col" className="py-2.5 pr-4">Customer</th>
                  <th scope="col" className="px-3 py-2.5">What</th>
                  <th scope="col" className="px-3 py-2.5">Date</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Chance</th>
                  <th scope="col" className="py-2.5 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {promises.map((c) => {
                  const chanceEvidence = buildPromiseChance(evidenceContext, c)
                  return (
                    <tr key={c.id} className="align-middle">
                      <td className="py-3 pr-4 font-medium text-white">{c.committedTo}</td>
                      <td className="px-3 py-3 text-neutral-200">{c.title}</td>
                      <td className="px-3 py-3 tabular-nums text-neutral-300">
                        {formatDay(c.committedDate, { year: true })}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        <Metric
                          evidence={chanceEvidence}
                          projectId={params.projectId}
                          inline
                          valueClassName="font-semibold text-white"
                        />
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <StatusChip band={classifyRiskBand(c.onTimeProbability)} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. What you can promise */}
      <section
        aria-labelledby="promise-guidance-heading"
        className="border-t border-white/10 pt-6 space-y-2.5"
      >
        <h2 id="promise-guidance-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          What you can promise
        </h2>
        {bundle.evidence.dateSafe.known && p85Iso ? (
          <div className="space-y-1.5">
            <p className="text-lg font-semibold text-white">
              {p85DateLabel(bundle.tuned)}:{' '}
              <Metric
                evidence={bundle.evidence.dateSafe}
                projectId={params.projectId}
                inline
                valueClassName="text-lg font-semibold text-white"
              />
            </p>
            <p className="text-sm text-neutral-300">
              {p85DateWording(p85Iso, bundle.tuned, { year: true })}.
            </p>
            {!bundle.tuned && (
              <p className="text-sm font-medium text-amber-200">
                Not tuned to this team yet. Check with the project manager before promising a date.
              </p>
            )}
          </div>
        ) : (
          !bundle.evidence.dateSafe.known && <Unknown evidence={bundle.evidence.dateSafe} />
        )}
      </section>

      {/* 4. Sales tools */}
      <section aria-labelledby="sales-tools-heading" className="border-t border-white/10 pt-6 space-y-3">
        <div className="space-y-1">
          <h2 id="sales-tools-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
            Sales tools
          </h2>
          <p className="text-sm text-neutral-400">
            Your uploaded CRM tables and assistant. These are your own data and are not part of this project&rsquo;s delivery forecast.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SALES_TOOLS.map((tool) => (
            <Link
              key={tool.href}
              href={`/projects/${params.projectId}/sales/${tool.href}`}
              className="group flex items-start justify-between gap-2 rounded-lg border border-white/15 bg-[#111111] p-4 transition-colors hover:border-white/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <div>
                <p className="text-sm font-semibold text-white">{tool.label}</p>
                <p className="mt-0.5 text-xs text-neutral-400">{tool.description}</p>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-neutral-400 group-hover:text-white" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}

export default SalesPage
