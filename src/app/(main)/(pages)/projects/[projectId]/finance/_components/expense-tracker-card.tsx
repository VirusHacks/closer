'use client'

import React from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Receipt, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useModal } from '@/providers/modal-provider'
import ExpenseForm from '@/components/forms/expense-form'
import CustomModal from '@/components/global/custom-modal'

type ExpenseData = {
  recentExpenses: Array<{
    id: string
    category: string
    amount: number
    description: string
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
}

type Props = {
  projectId: string
  data: ExpenseData | null
  isLoading?: boolean
}

export default function ExpenseTrackerCard({ projectId, data, isLoading }: Props) {
  const { setOpen } = useModal()

  const handleAddExpense = () => {
    setOpen(
      <CustomModal
        title="Add Expense"
        subheading="Record a new project expense"
      >
        <ExpenseForm projectId={projectId} />
      </CustomModal>
    )
  }

  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5" />
            Expense Tracker
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading expenses...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.expenseCount === 0) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              Expense Tracker
            </CardTitle>
            <Button 
              size="sm" 
              className="bg-white text-black hover:bg-white/90"
              onClick={handleAddExpense}
            >
              <Plus className="h-4 w-4 mr-1" />
              Add Expense
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No expenses recorded yet. Click "Add Expense" to start tracking.
          </div>
        </CardContent>
      </Card>
    )
  }

  const { recentExpenses, categoryBreakdown, totalExpenses, expenseCount } = data

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount)
  }

  const formatCategory = (category: string) => {
    return category
      .toLowerCase()
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5" />
              Expense Tracker
            </CardTitle>
            <CardDescription className="mt-2">{expenseCount} total expenses</CardDescription>
          </div>
          <Button 
            size="sm" 
            className="bg-white text-black hover:bg-white/90"
            onClick={handleAddExpense}
          >
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Total Expenses */}
        <div className="rounded-lg border-2 border-white/20 bg-white/10 p-4 text-center">
          <p className="text-xs font-semibold text-white/60 mb-1">TOTAL EXPENSES</p>
          <p className="text-3xl font-bold">{formatCurrency(totalExpenses)}</p>
        </div>

        {/* Category Breakdown */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-white/80">BY CATEGORY</p>
          <div className="space-y-2">
            {categoryBreakdown.slice(0, 5).map((cat, index) => {
              const percentage = (cat.total / totalExpenses) * 100
              return (
                <div key={cat.category}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-white/80">{formatCategory(cat.category)}</span>
                    <span className="font-semibold">{formatCurrency(cat.total)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-white/60 rounded-full"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <span className="text-xs text-white/60 w-12 text-right">
                      {percentage.toFixed(0)}%
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Recent Expenses */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-white/80">RECENT EXPENSES</p>
            <p className="text-xs text-white/40">Last 10</p>
          </div>

          <div className="space-y-2 max-h-[300px] overflow-y-auto">
            {recentExpenses.map((expense) => (
              <div key={expense.id} className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge
                        variant="outline"
                        className="text-[10px] border-white/20 bg-white/10 font-semibold"
                      >
                        {formatCategory(expense.category)}
                      </Badge>
                      {expense.status === 'PENDING' && (
                        <span className="text-[10px] text-white/60">● Pending</span>
                      )}
                      {expense.status === 'APPROVED' && (
                        <span className="text-[10px] text-white/80 font-semibold">✓ Approved</span>
                      )}
                    </div>
                    <p className="text-sm text-white/90">{expense.description}</p>
                    <p className="text-xs text-white/40 mt-1">
                      {new Date(expense.date).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                  <div className="text-right ml-4">
                    <p className="text-lg font-bold">{formatCurrency(expense.amount)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
