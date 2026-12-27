'use server'

import { db } from '@/lib/db'
import { revalidatePath } from 'next/cache'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'

type ExpenseData = {
  category: string
  amount: number
  description: string
  date: Date
}

export async function createExpense(projectId: string, data: ExpenseData) {
  try {
    const { userId } = await requireProjectAccess(projectId)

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
    if (error instanceof AccessError) {
      return { error: error.message }
    }
    console.error('[CREATE_EXPENSE]', error)
    return { error: 'Failed to create expense' }
  }
}

export async function approveExpense(expenseId: string) {
  try {
    const existing = await db.expense.findUnique({
      where: { id: expenseId },
      select: { id: true, projectId: true },
    })

    if (!existing) {
      return { error: 'Expense not found' }
    }

    const { userId } = await requireProjectAccess(existing.projectId, { minimumRole: 'ADMIN' })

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
    if (error instanceof AccessError) {
      return { error: error.message }
    }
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
    await requireProjectAccess(projectId, { minimumRole: 'ADMIN' })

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
    if (error instanceof AccessError) {
      return { error: error.message }
    }
    console.error('[UPDATE_PROJECT_BUDGET]', error)
    return { error: 'Failed to update budget' }
  }
}
