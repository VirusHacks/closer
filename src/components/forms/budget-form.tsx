'use client'

import React, { useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/Calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CalendarIcon, DollarSign, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { updateProjectBudget } from '@/app/(main)/(pages)/finance/_actions/expense-actions'
import { useModal } from '@/providers/modal-provider'
import { useRouter } from 'next/navigation'

const BudgetFormSchema = z.object({
  totalBudget: z.coerce.number().min(1, 'Total budget must be greater than 0'),
  laborBudget: z.coerce.number().min(0).optional(),
  expenseBudget: z.coerce.number().min(0).optional(),
  fiscalPeriod: z.string().optional(),
  budgetStartDate: z.date().optional(),
  budgetEndDate: z.date().optional(),
})

type BudgetFormValues = z.infer<typeof BudgetFormSchema>

type Props = {
  projectId: string
  defaultValues?: Partial<BudgetFormValues>
  onSuccess?: () => void
}

export default function BudgetForm({ projectId, defaultValues, onSuccess }: Props) {
  const [isPending, startTransition] = useTransition()
  const { setClose } = useModal()
  const router = useRouter()

  const form = useForm<BudgetFormValues>({
    resolver: zodResolver(BudgetFormSchema),
    defaultValues: {
      totalBudget: defaultValues?.totalBudget || 0,
      laborBudget: defaultValues?.laborBudget || 0,
      expenseBudget: defaultValues?.expenseBudget || 0,
      fiscalPeriod: defaultValues?.fiscalPeriod || '',
      budgetStartDate: defaultValues?.budgetStartDate || new Date(),
      budgetEndDate: defaultValues?.budgetEndDate || new Date(),
    },
  })

  const onSubmit = (values: BudgetFormValues) => {
    startTransition(async () => {
      const result = await updateProjectBudget(projectId, values)
      
      if (result.error) {
        toast.error(result.error)
      } else {
        toast.success('Budget updated successfully')
        form.reset()
        setClose()
        router.refresh()
        onSuccess?.()
      }
    })
  }

  return (
    <Card className="w-full max-w-[700px] border-white/10 bg-[#0A0A0A]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <DollarSign className="h-5 w-5" />
          Configure Budget
        </CardTitle>
        <CardDescription>Set up your project budget and fiscal period</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* Total Budget */}
            <FormField
              control={form.control}
              name="totalBudget"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Total Budget ($) *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      step="1"
                      min="0"
                      placeholder="100000"
                      disabled={isPending}
                    />
                  </FormControl>
                  <FormDescription>Overall project budget amount</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Budget Breakdown */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="laborBudget"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Labor Budget ($)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="1"
                        min="0"
                        placeholder="70000"
                        disabled={isPending}
                      />
                    </FormControl>
                    <FormDescription>Team costs</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="expenseBudget"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expense Budget ($)</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="number"
                        step="1"
                        min="0"
                        placeholder="30000"
                        disabled={isPending}
                      />
                    </FormControl>
                    <FormDescription>Operations costs</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Fiscal Period */}
            <FormField
              control={form.control}
              name="fiscalPeriod"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Fiscal Period</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="Q1 2026"
                      disabled={isPending}
                    />
                  </FormControl>
                  <FormDescription>e.g., "Q1 2026" or "January 2026"</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Date Range */}
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="budgetStartDate"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Start Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            disabled={isPending}
                            className={cn(
                              'w-full pl-3 text-left font-normal',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            {field.value ? (
                              format(field.value, 'PPP')
                            ) : (
                              <span>Pick a date</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value ?? undefined}
                          onSelect={field.onChange}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="budgetEndDate"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>End Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            disabled={isPending}
                            className={cn(
                              'w-full pl-3 text-left font-normal',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            {field.value ? (
                              format(field.value, 'PPP')
                            ) : (
                              <span>Pick a date</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value ?? undefined}
                          onSelect={field.onChange}
                          disabled={(date) => {
                            const startDate = form.getValues('budgetStartDate')
                            return startDate ? date < startDate : false
                          }}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setClose()}
                disabled={isPending}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending}
                className="flex-1 bg-white text-black hover:bg-white/90"
              >
                {isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Budget'
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
