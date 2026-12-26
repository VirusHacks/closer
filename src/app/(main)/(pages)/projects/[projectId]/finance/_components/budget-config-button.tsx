'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import { Settings } from 'lucide-react'
import { useModal } from '@/providers/modal-provider'
import BudgetForm from '@/components/forms/budget-form'
import CustomModal from '@/components/global/custom-modal'

type Props = {
  projectId: string
  currentBudget?: {
    totalBudget?: number
    laborBudget?: number
    expenseBudget?: number
    fiscalPeriod?: string
    budgetStartDate?: Date
    budgetEndDate?: Date
  } | null
}

export default function BudgetConfigButton({ projectId, currentBudget }: Props) {
  const { setOpen } = useModal()

  const handleConfigureBudget = () => {
    setOpen(
      <CustomModal
        title="Configure Budget"
        subheading="Set up your project budget and fiscal period"
      >
        <BudgetForm
          projectId={projectId}
          defaultValues={currentBudget || undefined}
        />
      </CustomModal>
    )
  }

  return (
    <Button
      onClick={handleConfigureBudget}
      variant="outline"
      size="sm"
      className="border-white/20 bg-white/5 hover:bg-white/10"
    >
      <Settings className="h-4 w-4 mr-2" />
      {currentBudget?.totalBudget ? 'Update Budget' : 'Configure Budget'}
    </Button>
  )
}
