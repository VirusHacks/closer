import React from 'react'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { db } from '@/lib/db'
import { loadProjectEvidenceBundle } from '@/lib/project-views/load-project-view'
import { buildPlanCostChange } from '@/lib/evidence'
import { getExpensesByCategory } from './_actions/finance-actions'
import { FinanceViewClient } from './_components/finance-view-client'

type Props = {
  params: { projectId: string }
}

const FinanceDashboard = async ({ params }: Props) => {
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

  const [bundle, allocations, expensesResult] = await Promise.all([
    loadProjectEvidenceBundle(params.projectId, {
      userId,
      role: 'FINANCE',
      canManage,
    }),
    db.resourceAllocation.findMany({
      where: { projectId: params.projectId },
      include: { user: { select: { clerkId: true, name: true, email: true } } },
      orderBy: { updatedAt: 'asc' },
    }),
    getExpensesByCategory(params.projectId),
  ])

  // Latest allocation per user (matches project-data.ts)
  const perPerson = new Map<string, (typeof allocations)[number]>()
  for (const a of allocations) perPerson.set(a.userId, a)
  const teamCosts = Array.from(perPerson.values())
    .map((a) => {
      const hours = a.allocatedHours || a.totalCapacityHours
      return {
        userId: a.userId,
        userName: a.user.name || a.user.email,
        hourlyRate: a.hourlyRate,
        allocatedHours: hours,
        weeklyCost: a.hourlyRate * hours,
      }
    })
    .sort((a, b) => b.weeklyCost - a.weeklyCost)

  const latestCost = bundle.events.latestCost?.payload ?? null
  const latestForecast = bundle.events.latestForecast?.payload ?? null
  const contractValue = latestCost?.contractValue ?? latestForecast?.contractValue ?? bundle.project.contractValue
  const marginP85 = latestCost?.marginP85 ?? latestForecast?.marginP85 ?? null

  const waitingPlan =
    bundle.pendingPlan && bundle.pendingPlan.optionPayload
      ? {
          title: bundle.pendingPlan.title,
          costChange: buildPlanCostChange(
            {
              projectId: params.projectId,
              forecastEvent: bundle.events.latestForecast,
              costEvent: bundle.events.latestCost,
              commitmentEvent: bundle.events.latestCommitment,
            },
            bundle.pendingPlan.optionPayload,
            bundle.pendingPlan.createdAt,
          ),
          overBudgetBefore: latestCost?.overBudgetProbability ?? latestForecast?.overBudgetProbability ?? null,
          overBudgetAfter: bundle.pendingPlan.optionPayload.overBudgetProbability,
        }
      : null

  return (
    <FinanceViewClient
      projectId={params.projectId}
      staleness={bundle.staleness}
      costOverChance={bundle.evidence.costOverChance}
      costBudget={bundle.evidence.costBudget}
      costP85={bundle.evidence.costP85}
      costWeekly={bundle.evidence.costWeekly}
      costToDate={bundle.evidence.costToDate}
      contractValue={contractValue}
      marginP85={marginP85}
      waitingPlan={waitingPlan}
      teamCosts={teamCosts}
      expensesData={expensesResult.data}
    />
  )
}

export default FinanceDashboard
