'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'

const UpdateAllocationSchema = z.object({
  projectId: z.string().min(1),
  userId: z.string().min(1),
  allocatedHours: z.number().min(0).max(168),
  totalCapacityHours: z.number().min(1).max(168),
  /** null clears the rate */
  hourlyRate: z.number().min(0).max(10000).nullable(),
})

export async function updateTeamMemberAllocationAction(input: {
  projectId: string
  userId: string
  allocatedHours: number
  totalCapacityHours: number
  hourlyRate: number | null
}): Promise<{ success: boolean; error?: string }> {
  try {
    const parsed = UpdateAllocationSchema.parse(input)
    await requireProjectAccess(parsed.projectId, { minimumRole: 'ADMIN' })

    // Hours and rates feed the cost forecast, so they must belong to someone on this project.
    const onProject = await db.project.count({
      where: {
        id: parsed.projectId,
        OR: [{ ownerId: parsed.userId }, { members: { some: { userId: parsed.userId } } }],
      },
    })
    if (onProject === 0) return { success: false, error: 'That person is not on this project' }

    const existing = await db.resourceAllocation.findFirst({
      where: { projectId: parsed.projectId, userId: parsed.userId },
      orderBy: { updatedAt: 'desc' },
    })

    const availableHours = Math.max(0, parsed.totalCapacityHours - parsed.allocatedHours)

    if (existing) {
      await db.resourceAllocation.update({
        where: { id: existing.id },
        data: {
          allocatedHours: parsed.allocatedHours,
          totalCapacityHours: parsed.totalCapacityHours,
          availableHours,
          hourlyRate: parsed.hourlyRate ?? 0,
        },
      })
    } else {
      await db.resourceAllocation.create({
        data: {
          projectId: parsed.projectId,
          userId: parsed.userId,
          allocatedHours: parsed.allocatedHours,
          totalCapacityHours: parsed.totalCapacityHours,
          availableHours,
          hourlyRate: parsed.hourlyRate ?? 0,
        },
      })
    }

    revalidatePath(`/projects/${parsed.projectId}/project-manager`)
    revalidatePath(`/projects/${parsed.projectId}/project-manager/team`)
    revalidatePath(`/projects/${parsed.projectId}/project-manager/plan`)
    revalidatePath(`/projects/${parsed.projectId}/finance`)

    return { success: true }
  } catch (error) {
    if (error instanceof AccessError) {
      return { success: false, error: error.message }
    }
    if (error instanceof z.ZodError) {
      return { success: false, error: error.issues[0]?.message ?? 'Invalid values' }
    }
    console.error('[UPDATE_TEAM_MEMBER_ALLOCATION]', error)
    return { success: false, error: 'Could not save team member hours and rate' }
  }
}
