'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { ExternalLink, GitCommit, GitPullRequest, LayoutGrid, ListTodo } from 'lucide-react'
import { Metric, StaleNote } from '@/components/project'
import type { ForecastStaleness } from '@/lib/attention/staleness'
import type { Evidence } from '@/lib/evidence/types'
import { p85DateLabel } from '@/lib/evidence/tuning'
import { formatDay } from '@/lib/network/constants'
import { cn } from '@/lib/utils'
import DevKanbanBoard from './dev-kanban-board'
import GitHubCommitsList from './github-commits-list'
import type { DevIssue } from './developer-dashboard-client'

export interface DeveloperChangedTicket {
  id: string
  number: number
  title: string
  previousSprintName: string | null
  newSprintName: string | null
  summary: string
  approvedBy: string
  changedAt: string
}

export interface DeveloperWorkItem {
  id: string
  number: number
  title: string
  status: string
  priority: string
  type: string
  ageDays: number
  href: string
  isExternal: boolean
  sprintName: string | null
}

export interface DeveloperOpenPR {
  number: number
  title: string
  html_url: string
  draft?: boolean
}

type Props = {
  projectId: string
  projectKey: string
  changedForMe: DeveloperChangedTicket[]
  myOpenWork: DeveloperWorkItem[]
  /** Tickets an approved plan moved out of this release. */
  myLaterCount: number
  staleness: ForecastStaleness
  openPrs: DeveloperOpenPR[]
  targetDate: string | null
  targetChance: Evidence
  dateSafe: Evidence
  workLeft: Evidence
  tuned: boolean
  allProjectIssues: DevIssue[]
  allowedTransitions: Record<string, string[]>
}

const STATUS_LABELS: Record<string, string> = {
  IN_PROGRESS: 'In progress',
  IN_REVIEW: 'In review',
  TODO: 'To do',
  DONE: 'Done',
}

export function DeveloperViewClient({
  projectId,
  projectKey,
  changedForMe,
  myOpenWork,
  myLaterCount,
  staleness,
  openPrs,
  targetDate,
  targetChance,
  dateSafe,
  workLeft,
  tuned,
  allProjectIssues,
  allowedTransitions,
}: Props) {
  const [activeTab, setActiveTab] = useState<'work' | 'board' | 'commits'>('work')

  const inProgressCount = myOpenWork.filter((i) => i.status === 'IN_PROGRESS').length
  const inReviewCount = myOpenWork.filter((i) => i.status === 'IN_REVIEW').length
  const started = [
    inProgressCount > 0 ? `${inProgressCount} in progress` : null,
    inReviewCount > 0 ? `${inReviewCount} in review` : null,
  ].filter(Boolean)
  const open = `You have ${myOpenWork.length} open ticket${myOpenWork.length === 1 ? '' : 's'}`

  const headline =
    myOpenWork.length === 0
      ? 'You have no open tickets assigned right now.'
      : started.length > 0
        ? `${open}: ${started.join(', ')}.`
        : `${open}, none started yet.`

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-8">
      {/* Answer first + one-line release summary */}
      <header className="space-y-3 border-b border-white/10 pb-6">
        <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
          {headline}
        </h1>
        <p className="text-sm text-neutral-300 flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-medium text-neutral-400">Release:</span>
          {targetDate && targetChance.known ? (
            <>
              <Metric evidence={targetChance} projectId={projectId} inline valueClassName="font-semibold text-white" />
              <span>chance of finishing by {formatDay(targetDate)}</span>
            </>
          ) : dateSafe.known ? (
            <>
              <span>{p85DateLabel(tuned)}:</span>
              <Metric evidence={dateSafe} projectId={projectId} inline valueClassName="font-semibold text-white" />
            </>
          ) : (
            <span>No forecast yet</span>
          )}
          <span aria-hidden="true">·</span>
          <Metric evidence={workLeft} projectId={projectId} inline valueClassName="font-semibold text-white" />
          <span>tickets left</span>
        </p>
        <StaleNote staleness={staleness} />
      </header>

      {/* 1. Changed for you (last 7 days) — hidden if none */}
      {changedForMe.length > 0 && (
        <section
          id="changed-for-you"
          aria-labelledby="changed-for-you-heading"
          className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-5 space-y-3"
        >
          <h2 id="changed-for-you-heading" className="text-sm font-semibold uppercase tracking-wider text-sky-200">
            Changed for you in the last 7 days
          </h2>
          <ul className="divide-y divide-white/10">
            {changedForMe.map((item) => (
              <li key={`${item.id}-${item.changedAt}`} className="py-2.5 text-sm space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link
                    href={`/projects/${projectId}/project-manager/issues/${item.id}`}
                    className="font-medium text-white hover:underline"
                  >
                    <span className="mr-2 font-mono text-xs text-neutral-300">
                      {projectKey}-{item.number}
                    </span>
                    {item.title}
                  </Link>
                  <span className="text-xs text-sky-200">
                    {item.previousSprintName ? `${item.previousSprintName} \u2192 ` : ''}
                    {item.newSprintName ?? 'Updated'}
                  </span>
                </div>
                <p className="text-xs text-neutral-300">
                  {item.summary} · Approved by {item.approvedBy} on {formatDay(item.changedAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Tabs: Your work | Board | Commits */}
      <div className="flex flex-wrap items-center gap-1 border-b border-white/10" role="tablist" aria-label="Developer views">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'work'}
          onClick={() => setActiveTab('work')}
          className={cn(
            'inline-flex min-h-[36px] items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors -mb-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
            activeTab === 'work' ? 'border-white text-white' : 'border-transparent text-neutral-400 hover:text-white',
          )}
        >
          <ListTodo className="h-4 w-4" aria-hidden="true" />
          <span>Your work ({myOpenWork.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'board'}
          onClick={() => setActiveTab('board')}
          className={cn(
            'inline-flex min-h-[36px] items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors -mb-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
            activeTab === 'board' ? 'border-white text-white' : 'border-transparent text-neutral-400 hover:text-white',
          )}
        >
          <LayoutGrid className="h-4 w-4" aria-hidden="true" />
          <span>Board</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'commits'}
          onClick={() => setActiveTab('commits')}
          className={cn(
            'inline-flex min-h-[36px] items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors -mb-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
            activeTab === 'commits' ? 'border-white text-white' : 'border-transparent text-neutral-400 hover:text-white',
          )}
        >
          <GitCommit className="h-4 w-4" aria-hidden="true" />
          <span>Commits</span>
        </button>
      </div>

      {/* 2. Your work now */}
      {activeTab === 'work' && (
        <div className="space-y-8">
          <section aria-labelledby="my-work-heading" className="space-y-3">
            <h2 id="my-work-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Your open tickets
            </h2>
            {myOpenWork.length === 0 ? (
              <p className="text-sm text-neutral-400">
                No open tickets are assigned to you. Check the Board tab or ask your project manager for next priorities.
              </p>
            ) : (
              <ul className="divide-y divide-white/10 border-y border-white/10">
                {myOpenWork.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      {item.isExternal ? (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex max-w-full items-center gap-1.5 font-medium text-white hover:underline"
                        >
                          <span className="font-mono text-xs text-neutral-400">
                            {projectKey}-{item.number}
                          </span>
                          <span className="truncate">{item.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
                        </a>
                      ) : (
                        <Link
                          href={item.href}
                          className="inline-flex max-w-full items-center gap-1.5 font-medium text-white hover:underline"
                        >
                          <span className="font-mono text-xs text-neutral-400">
                            {projectKey}-{item.number}
                          </span>
                          <span className="truncate">{item.title}</span>
                        </Link>
                      )}
                      <p className="text-xs text-neutral-400">
                        {STATUS_LABELS[item.status] ?? item.status}
                        {item.sprintName ? ` · ${item.sprintName}` : ''} ·{' '}
                        {item.ageDays === 0 ? 'added today' : `${item.ageDays} day${item.ageDays === 1 ? '' : 's'} old`}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-neutral-300">
                      {item.priority.charAt(0) + item.priority.slice(1).toLowerCase()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {myLaterCount > 0 && (
              <p className="text-sm text-neutral-400">
                {myLaterCount} more {myLaterCount === 1 ? 'is' : 'are'} planned for the next release.
              </p>
            )}
          </section>

          {/* Open PRs matched strictly to connected GitHub account */}
          {openPrs.length > 0 && (
            <section aria-labelledby="open-prs-heading" className="space-y-3">
              <h2 id="open-prs-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Your open pull requests
              </h2>
              <ul className="divide-y divide-white/10 border-y border-white/10">
                {openPrs.map((pr) => (
                  <li key={pr.number} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <a
                      href={pr.html_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex max-w-full items-center gap-2 font-medium text-white hover:underline min-w-0"
                    >
                      <GitPullRequest className="h-4 w-4 shrink-0 text-neutral-400" aria-hidden="true" />
                      <span className="font-mono text-xs text-neutral-400">#{pr.number}</span>
                      <span className="truncate">{pr.title}</span>
                    </a>
                    {pr.draft && (
                      <span className="shrink-0 text-xs text-neutral-400">Draft</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* 3. Board */}
      {activeTab === 'board' && (
        <div className="overflow-x-auto">
          <DevKanbanBoard
            issues={allProjectIssues}
            projectId={projectId}
            projectKey={projectKey}
            allowedTransitions={allowedTransitions}
          />
        </div>
      )}

      {/* 4. Commits */}
      {activeTab === 'commits' && (
        <GitHubCommitsList projectId={projectId} />
      )}
    </main>
  )
}
