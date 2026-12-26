'use server'

import { auth } from '@clerk/nextjs/server'
import { db } from '@/lib/db'
import { revalidatePath } from 'next/cache'

type ExpenseData = {
  category: string
  amount: number
  description: string
  date: Date
}

export async function createExpense(projectId: string, data: ExpenseData) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized' }
    }

    // Verify user has access to project
    const project = await db.project.findFirst({
      where: {
        id: projectId,
        OR: [
          { ownerId: userId },
          { members: { some: { userId: userId } } },
        ],
      },
    })

    if (!project) {
      return { error: 'Project not found or access denied' }
    }

    // Create expense
    const expense = await db.expense.create({
      data: {
        projectId,
        category: data.category as any,
        amount: data.amount,
        description: data.description,
        date: data.date,
        status: 'PENDING',
        createdBy: userId,
      },
    })

    revalidatePath(`/projects/${projectId}/finance`)
    return { success: true, data: expense }
  } catch (error) {
    console.error('[CREATE_EXPENSE]', error)
    return { error: 'Failed to create expense' }
  }
}

export async function approveExpense(expenseId: string) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized' }
    }

    const expense = await db.expense.update({
      where: { id: expenseId },
      data: {
        status: 'APPROVED',
        approvedBy: userId,
        approvedAt: new Date(),
      },
    })

    revalidatePath(`/projects/${expense.projectId}/finance`)
    return { success: true, data: expense }
  } catch (error) {
    console.error('[APPROVE_EXPENSE]', error)
    return { error: 'Failed to approve expense' }
  }
}

export async function updateProjectBudget(
  projectId: string,
  budgetData: {
    totalBudget: number
    laborBudget?: number
    expenseBudget?: number
    fiscalPeriod?: string
    budgetStartDate?: Date
    budgetEndDate?: Date
  }
) {
  try {
    const { userId } = auth()
    if (!userId) {
      return { error: 'Unauthorized' }
    }

    // Verify user is project owner or admin
    const project = await db.project.findFirst({
      where: {
        id: projectId,
        OR: [
          { ownerId: userId },
          { members: { some: { userId: userId, role: { in: ['OWNER', 'ADMIN'] } } } },
        ],
      },
    })

    if (!project) {
      return { error: 'Project not found or access denied' }
    }

    // Update project budget
    const updated = await db.project.update({
      where: { id: projectId },
      data: {
        totalBudget: budgetData.totalBudget,
        laborBudget: budgetData.laborBudget,
        expenseBudget: budgetData.expenseBudget,
        fiscalPeriod: budgetData.fiscalPeriod,
        budgetStartDate: budgetData.budgetStartDate,
        budgetEndDate: budgetData.budgetEndDate,
      },
    })

    revalidatePath(`/projects/${projectId}/finance`)
    return { success: true, data: updated }
  } catch (error) {
    console.error('[UPDATE_PROJECT_BUDGET]', error)
    return { error: 'Failed to update budget' }
  }
}
