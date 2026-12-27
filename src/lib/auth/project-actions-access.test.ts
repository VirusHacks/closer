import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockAuth = vi.fn()
const mockProjectFindUnique = vi.fn()
const mockIssueFindUnique = vi.fn()
const mockExpenseFindUnique = vi.fn()
const mockRecommendationFindUnique = vi.fn()

vi.mock('@clerk/nextjs/server', () => ({
  auth: () => mockAuth(),
}))

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  db: {
    project: {
      findUnique: (...args: unknown[]) => mockProjectFindUnique(...args),
      findUniqueOrThrow: (...args: unknown[]) => mockProjectFindUnique(...args),
    },
    issue: {
      findUnique: (...args: unknown[]) => mockIssueFindUnique(...args),
    },
    expense: {
      findUnique: (...args: unknown[]) => mockExpenseFindUnique(...args),
    },
    recommendation: {
      findUnique: (...args: unknown[]) => mockRecommendationFindUnique(...args),
    },
  },
}))

describe('Phase 0 project membership access control', () => {
  beforeEach(() => {
    mockAuth.mockReset()
    mockProjectFindUnique.mockReset()
    mockIssueFindUnique.mockReset()
    mockExpenseFindUnique.mockReset()
    mockRecommendationFindUnique.mockReset()

    // Signed-in outsider who is neither owner nor member
    mockAuth.mockReturnValue({ userId: 'outsider-user' })
    mockProjectFindUnique.mockResolvedValue({
      id: 'proj-1',
      ownerId: 'owner-user',
      members: [],
    })
  })

  it('refuses non-members on all finance read actions', async () => {
    const finance = await import(
      '@/app/(main)/(pages)/projects/[projectId]/finance/_actions/finance-actions'
    )
    for (const fn of [
      finance.getBudgetOverview,
      finance.getCostTrendAnalysis,
      finance.getResourceCostBreakdown,
      finance.getExpensesByCategory,
      finance.getBudgetAlerts,
    ]) {
      const res = await fn('proj-1')
      expect(res.data).toBeNull()
      expect(res.error).toMatch(/do not have access/i)
    }
  })

  it('refuses non-members on expense and budget write actions', async () => {
    mockExpenseFindUnique.mockResolvedValue({ id: 'exp-1', projectId: 'proj-1' })
    const expenses = await import('@/app/(main)/(pages)/finance/_actions/expense-actions')

    const c = await expenses.createExpense('proj-1', {
      category: 'MISC',
      amount: 50,
      description: 'test',
      date: new Date(),
    })
    expect(c.error).toMatch(/do not have access/i)

    const a = await expenses.approveExpense('exp-1')
    expect(a.error).toMatch(/do not have access/i)

    const u = await expenses.updateProjectBudget('proj-1', { totalBudget: 1000 })
    expect(u.error).toMatch(/do not have access/i)
  })

  it('refuses non-members on all developer actions', async () => {
    mockIssueFindUnique.mockResolvedValue({ id: 'iss-1', projectId: 'proj-1' })
    const dev = await import(
      '@/app/(main)/(pages)/projects/[projectId]/developer/_actions/developer-actions'
    )

    for (const res of [
      await dev.getAllProjectIssuesForDev('proj-1'),
      await dev.getMyAssignedIssues('proj-1'),
      await dev.getIssueDetails('iss-1'),
      await dev.getDevStats('proj-1'),
      await dev.getRecentlyUpdatedIssues('proj-1'),
      await dev.getAttentionItems('proj-1'),
      await dev.getMyPullRequests('proj-1'),
    ]) {
      expect(res.data).toBeNull()
      expect(res.error).toMatch(/do not have access/i)
    }
  })

  it('refuses non-members on dashboard and resource-planning actions', async () => {
    mockRecommendationFindUnique.mockResolvedValue({
      id: 'rec-1',
      snapshot: { projectId: 'proj-1' },
    })
    const dash = await import(
      '@/app/(main)/(pages)/projects/[projectId]/project-manager/dashboard/_actions/dashboard-actions'
    )
    const dRes = await dash.getProjectDashboardData('proj-1')
    expect(dRes.data).toBeNull()
    expect(dRes.error).toMatch(/access denied/i)

    const resActions = await import(
      '@/app/(main)/(pages)/projects/[projectId]/project-manager/resource-planning/_actions/resource-actions'
    )
    expect((await resActions.getResourcePlanningData('proj-1')).data).toBeNull()
    expect((await resActions.runPlanningCycle('proj-1')).success).toBe(false)
    expect((await resActions.handleRecommendationDecision('rec-1', 'ACCEPTED')).success).toBe(false)
    expect((await resActions.updateResourceConfig('proj-1', {})).success).toBe(false)
    expect((await resActions.updateResourceAllocation('proj-1', 'u1', {})).success).toBe(false)
    expect((await resActions.getResourceAuditLog('proj-1')).error).toMatch(/do not have access/i)
  })

  it('refuses non-members on the sales assistant server route', async () => {
    const { POST } = await import('@/app/api/projects/[projectId]/sales/assistant/route')
    const req = new Request('http://localhost:3000/api/projects/proj-1/sales/assistant', {
      method: 'POST',
      body: JSON.stringify({}),
    })
    const res = await POST(req, { params: { projectId: 'proj-1' } })
    expect(res.status).toBe(403)
  })
})
