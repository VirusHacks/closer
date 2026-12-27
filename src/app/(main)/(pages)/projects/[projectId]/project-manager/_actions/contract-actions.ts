'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'

/**
 * Contract, budget and promised delivery date: the inputs that turn a date
 * forecast into a money forecast.
 */

export interface ProjectContract {
  contractType: 'FIXED_PRICE' | 'TIME_AND_MATERIALS' | 'RETAINER' | 'INTERNAL'
  contractValue: number | null
  totalBudget: number | null
  budgetStartDate: string | null
  targetDate: string | null
  canEdit: boolean
  /** Hourly rates set in Resource Planning; money forecasts need at least one. */
  peopleWithRates: number
}

const ContractSchema = z.object({
  contractType: z.enum(['FIXED_PRICE', 'TIME_AND_MATERIALS', 'RETAINER', 'INTERNAL']),
  contractValue: z.number().nonnegative().max(1e10).nullable(),
  totalBudget: z.number().nonnegative().max(1e10).nullable(),
  budgetStartDate: z.string().date().nullable(),
  targetDate: z.string().date().nullable(),
})
export type ContractInput = z.infer<typeof ContractSchema>

type Result<T> = ({ success: true } & T) | { success: false; error: string }

export async function getProjectContract(projectId: string): Promise<Result<{ contract: ProjectContract }>> {
  try {
    const access = await requireProjectAccess(projectId)
    const [project, peopleWithRates] = await Promise.all([
      db.project.findUniqueOrThrow({
        where: { id: projectId },
        select: { contractType: true, contractValue: true, totalBudget: true, budgetStartDate: true, targetDate: true },
      }),
      db.resourceAllocation.count({ where: { projectId, hourlyRate: { gt: 0 } } }),
    ])
    return {
      success: true,
      contract: {
        contractType: project.contractType,
        contractValue: project.contractValue,
        totalBudget: project.totalBudget && project.totalBudget > 0 ? project.totalBudget : null,
        budgetStartDate: project.budgetStartDate?.toISOString().slice(0, 10) ?? null,
        targetDate: project.targetDate?.toISOString().slice(0, 10) ?? null,
        canEdit: access.role === 'OWNER' || access.role === 'ADMIN',
        peopleWithRates,
      },
    }
  } catch (error) {
    return { success: false, error: error instanceof AccessError ? error.message : 'Could not load contract details' }
  }
}

export async function updateProjectContract(projectId: string, input: ContractInput): Promise<Result<object>> {
  try {
    await requireProjectAccess(projectId, { minimumRole: 'ADMIN' })
    const parsed = ContractSchema.safeParse(input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }
    }
    const v = parsed.data
    await db.project.update({
      where: { id: projectId },
      data: {
        contractType: v.contractType,
        contractValue: v.contractValue,
        totalBudget: v.totalBudget ?? 0,
        budgetStartDate: v.budgetStartDate ? new Date(`${v.budgetStartDate}T00:00:00Z`) : null,
        targetDate: v.targetDate ? new Date(`${v.targetDate}T00:00:00Z`) : null,
      },
    })
    revalidatePath(`/projects/${projectId}/project-manager`)
    revalidatePath(`/projects/${projectId}/project-manager/plan`)
    revalidatePath(`/projects/${projectId}/project-manager/settings/contract`)
    revalidatePath(`/projects/${projectId}/finance`)
    return { success: true }
  } catch (error) {
    if (error instanceof AccessError) return { success: false, error: error.message }
    console.error('[updateProjectContract]', error)
    return { success: false, error: 'Could not save contract details' }
  }
}
