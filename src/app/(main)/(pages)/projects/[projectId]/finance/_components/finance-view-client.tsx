'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { EvidencePanel, Metric, StaleNote, StatusChip, Unknown } from '@/components/project'
import type { ForecastStaleness } from '@/lib/attention/staleness'
import type { Evidence } from '@/lib/evidence/types'
import { formatMoney, formatPercent, OVER_BUDGET_ALERT_THRESHOLD } from '@/lib/network/constants'
import ExpenseTrackerCard from './expense-tracker-card'
import FinancialExportCard from './financial-export-card'

type Props = {
  projectId: string
  staleness: ForecastStaleness
  costOverChance: Evidence
  costBudget: Evidence
  costP85: Evidence
  costWeekly: Evidence
  costToDate: Evidence
  contractValue: number | null
  marginP85: number | null
  waitingPlan: {
    title: string
    costChange: Evidence
    overBudgetBefore: number | null
    overBudgetAfter: number | null
  } | null
  teamCosts: Array<{
    userId: string
    userName: string
    hourlyRate: number
    allocatedHours: number
    weeklyCost: number
  }>
  expensesData: {
    recentExpenses: Array<{
      id: string
      category: string
      description: string
      amount: number
      date: Date
      status: string
    }>
    categoryBreakdown: Array<{
      category: string
      total: number
      count: number
    }>
    totalExpenses: number
    expenseCount: number
  } | null
}

export function FinanceViewClient({
  projectId,
  staleness,
  costOverChance,
  costBudget,
  costP85,
  costWeekly,
  costToDate,
  contractValue,
  marginP85,
  waitingPlan,
  teamCosts,
  expensesData,
}: Props) {
  const [receiptOpen, setReceiptOpen] = useState(false)

  const overProb =
    costOverChance.known && typeof costOverChance.value === 'number'
      ? costOverChance.value
      : null

  const budgetBand =
    overProb === null
      ? null
      : overProb < OVER_BUDGET_ALERT_THRESHOLD
        ? 'safe'
        : 'at_risk'

  const primaryEvidence = costOverChance.known
    ? costOverChance
    : costP85.known
      ? costP85
      : costBudget

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 space-y-10">
      {/* 1. Headline: Will we go over budget? */}
      <header className="space-y-3 border-b border-white/10 pb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          {costOverChance.known && costBudget.known ? (
            <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
              <Metric
                evidence={costOverChance}
                projectId={projectId}
                inline
                valueClassName="font-semibold text-white"
              />{' '}
              chance of going over the{' '}
              <Metric
                evidence={costBudget}
                projectId={projectId}
                inline
                valueClassName="font-semibold text-white"
              />{' '}
              budget.
            </h1>
          ) : (
            <div className="space-y-2">
              <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight tracking-tight text-white">
                Budget overrun odds are not known yet.
              </h1>
              {!costOverChance.known && <Unknown evidence={costOverChance} />}
            </div>
          )}

          <StatusChip
            band={budgetBand}
            label={
              budgetBand === 'safe'
                ? 'On track'
                : budgetBand === 'at_risk'
                  ? 'At risk'
                  : 'Not enough data'
            }
          />
        </div>

        {/* When a cost is unknown, the line above already says why and how to fix it */}
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 text-base text-neutral-300">
          {costP85.known && (
          <span>
            Plan for{' '}
            <Metric evidence={costP85} projectId={projectId} inline valueClassName="font-medium text-white" />.
          </span>
          )}
          {costWeekly.known && (
          <span>
            Weekly team cost is{' '}
            <Metric evidence={costWeekly} projectId={projectId} inline valueClassName="font-medium text-white" />.
          </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-300">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <span>
              Cost so far:{' '}
              <Metric evidence={costToDate} projectId={projectId} inline valueClassName="font-medium text-white" />
            </span>
            {contractValue !== null && contractValue > 0 && marginP85 !== null && (
              <span className="text-neutral-400">
                Projected margin at 85% cost: <strong className="text-white">{formatMoney(marginP85, { compact: true })}</strong>{' '}
                on {formatMoney(contractValue, { compact: true })} contract
              </span>
            )}
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setReceiptOpen(true)}
              className="inline-flex min-h-[24px] items-center text-sm font-medium text-neutral-200 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              How we know
            </button>
            <Link
              href={`/projects/${projectId}/project-manager/settings/contract`}
              className="inline-flex min-h-[24px] items-center text-sm text-neutral-300 underline underline-offset-4 hover:text-white"
            >
              Budget settings
            </Link>
          </div>
        </div>
        <StaleNote staleness={staleness} />
      </header>

      {/* 2. Cost of the waiting plan */}
      {waitingPlan && (
        <section
          aria-labelledby="waiting-plan-cost-heading"
          className="rounded-xl border border-white/15 bg-[#111111] p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <h2 id="waiting-plan-cost-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
              Cost of the waiting plan
            </h2>
            <p className="text-base font-semibold text-white">{waitingPlan.title}</p>
            <p className="text-sm text-neutral-300 flex flex-wrap items-baseline gap-x-2">
              <Metric evidence={waitingPlan.costChange} projectId={projectId} inline valueClassName="font-medium text-white" />
              {waitingPlan.overBudgetBefore !== null && waitingPlan.overBudgetAfter !== null && (
                <span>
                  · Over-budget chance {formatPercent(waitingPlan.overBudgetBefore)} {'\u2192'}{' '}
                  {formatPercent(waitingPlan.overBudgetAfter)}
                </span>
              )}
            </p>
          </div>
          <Link
            href={`/projects/${projectId}/project-manager/plan`}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-white/20 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-white/10"
          >
            <span>See plan</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* 3. Who and what it's spent on */}
      <section aria-labelledby="spend-breakdown-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="spend-breakdown-heading" className="text-lg font-semibold text-white">
            Who and what it&rsquo;s spent on
          </h2>
          <Link
            href={`/projects/${projectId}/project-manager/team`}
            className="text-sm text-neutral-300 underline underline-offset-4 hover:text-white"
          >
            Edit hourly rates in Team
          </Link>
        </div>

        {teamCosts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Weekly team cost by person from entered hourly rates</caption>
              <thead className="border-b border-white/15 text-xs uppercase text-neutral-400">
                <tr>
                  <th scope="col" className="py-2.5 pr-4">Person</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Hourly rate</th>
                  <th scope="col" className="px-3 py-2.5 text-right">Weekly hours</th>
                  <th scope="col" className="py-2.5 pl-3 text-right">Weekly cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {teamCosts.map((m) => (
                  <tr key={m.userId}>
                    <td className="py-2.5 pr-4 font-medium text-white">{m.userName}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-neutral-300">
                      {m.hourlyRate > 0 ? `$${Math.round(m.hourlyRate)}/hr` : 'Not set'}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-neutral-300">
                      {Math.round(m.allocatedHours)}h
                    </td>
                    <td className="py-2.5 pl-3 text-right tabular-nums font-medium text-white">
                      {m.weeklyCost > 0 ? formatMoney(m.weeklyCost) : 'Not known'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-neutral-400">
            No hourly rates entered yet. Add rates on Team to calculate weekly labor cost.
          </p>
        )}
      </section>

      {/* 4. Detail: expense entry and export */}
      <section aria-labelledby="finance-detail-heading" className="border-t border-white/10 pt-6 space-y-6">
        <h2 id="finance-detail-heading" className="text-lg font-semibold text-white">
          Expenses and export
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          <ExpenseTrackerCard projectId={projectId} data={expensesData} />
          <FinancialExportCard projectId={projectId} />
        </div>
      </section>

      <EvidencePanel
        evidence={primaryEvidence}
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        projectId={projectId}
      />
    </main>
  )
}
