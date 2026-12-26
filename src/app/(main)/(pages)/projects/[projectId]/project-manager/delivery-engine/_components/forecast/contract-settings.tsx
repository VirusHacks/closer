'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Loader2, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  getProjectContract,
  updateProjectContract,
  type ProjectContract,
} from '../../../_actions/contract-actions'

const CONTRACT_TYPES: { value: ProjectContract['contractType']; label: string; help: string }[] = [
  { value: 'FIXED_PRICE', label: 'Fixed price', help: 'The client pays an agreed amount. Overruns come out of your margin.' },
  { value: 'TIME_AND_MATERIALS', label: 'Time and materials', help: 'The client pays for hours worked. Delays raise the client’s bill.' },
  { value: 'RETAINER', label: 'Retainer', help: 'A recurring fee covers ongoing work.' },
  { value: 'INTERNAL', label: 'Internal project', help: 'No client contract. Cost is tracked against budget only.' },
]

function parseMoney(value: string): number | null {
  const cleaned = value.replace(/[^0-9.]/g, '')
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

export function ContractSettings({ projectId, onSaved }: { projectId: string; onSaved?: () => void }) {
  const [contract, setContract] = useState<ProjectContract | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    contractType: 'INTERNAL' as ProjectContract['contractType'],
    contractValue: '',
    totalBudget: '',
    budgetStartDate: '',
    targetDate: '',
  })

  useEffect(() => {
    let active = true
    getProjectContract(projectId).then((res) => {
      if (!active) return
      if (!res.success) return setLoadError(res.error)
      setContract(res.contract)
      setForm({
        contractType: res.contract.contractType,
        contractValue: res.contract.contractValue?.toString() ?? '',
        totalBudget: res.contract.totalBudget?.toString() ?? '',
        budgetStartDate: res.contract.budgetStartDate ?? '',
        targetDate: res.contract.targetDate ?? '',
      })
    })
    return () => {
      active = false
    }
  }, [projectId])

  if (loadError) return <p className="text-sm text-muted-foreground">{loadError}</p>
  if (!contract) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading contract details
      </div>
    )
  }

  const disabled = !contract.canEdit || saving
  const selectedType = CONTRACT_TYPES.find((t) => t.value === form.contractType)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const res = await updateProjectContract(projectId, {
      contractType: form.contractType,
      contractValue: form.contractType === 'INTERNAL' ? null : parseMoney(form.contractValue),
      totalBudget: parseMoney(form.totalBudget),
      budgetStartDate: form.budgetStartDate || null,
      targetDate: form.targetDate || null,
    })
    setSaving(false)
    if (res.success) {
      toast.success('Contract details saved. Forecasts now include them.')
      onSaved?.()
    } else {
      toast.error(res.error)
    }
  }

  return (
    <form onSubmit={save} className="max-w-2xl space-y-8">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Contract and budget</h2>
        <p className="text-sm text-muted-foreground">
          These turn delivery dates into money: projected cost, chance of going over budget, and margin.
        </p>
        {!contract.canEdit && (
          <p className="flex items-center gap-2 pt-2 text-sm text-muted-foreground">
            <Lock className="h-4 w-4" /> Only project owners and admins can change these.
          </p>
        )}
      </div>

      <section className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="contract-type">Contract type</Label>
          <Select
            value={form.contractType}
            onValueChange={(v) => setForm((f) => ({ ...f, contractType: v as ProjectContract['contractType'] }))}
            disabled={disabled}
          >
            <SelectTrigger id="contract-type" className="w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONTRACT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {selectedType && <p className="text-sm text-muted-foreground">{selectedType.help}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {form.contractType !== 'INTERNAL' && (
            <div className="space-y-2">
              <Label htmlFor="contract-value">What the client pays</Label>
              <Input
                id="contract-value"
                inputMode="decimal"
                placeholder="e.g. 120000"
                value={form.contractValue}
                onChange={(e) => setForm((f) => ({ ...f, contractValue: e.target.value }))}
                disabled={disabled}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="budget">Cost budget</Label>
            <Input
              id="budget"
              inputMode="decimal"
              placeholder="e.g. 95000"
              value={form.totalBudget}
              onChange={(e) => setForm((f) => ({ ...f, totalBudget: e.target.value }))}
              disabled={disabled}
            />
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="target-date">Promised delivery date</Label>
          <Input
            id="target-date"
            type="date"
            value={form.targetDate}
            onChange={(e) => setForm((f) => ({ ...f, targetDate: e.target.value }))}
            disabled={disabled}
          />
          <p className="text-sm text-muted-foreground">The date you told the client. We show the odds of hitting it.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="budget-start">Spending started on</Label>
          <Input
            id="budget-start"
            type="date"
            value={form.budgetStartDate}
            onChange={(e) => setForm((f) => ({ ...f, budgetStartDate: e.target.value }))}
            disabled={disabled}
          />
          <p className="text-sm text-muted-foreground">Used to estimate what has been spent so far.</p>
        </div>
      </section>

      {contract.peopleWithRates === 0 && (
        <p className="rounded-md border border-border p-3 text-sm text-muted-foreground">
          Money forecasts also need hourly rates for the team.{' '}
          <Link href={`/projects/${projectId}/project-manager/resource-planning`} className="text-foreground underline underline-offset-4">
            Add rates in Resource planning
          </Link>
        </p>
      )}

      {contract.canEdit && (
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save contract details
        </Button>
      )}
    </form>
  )
}
