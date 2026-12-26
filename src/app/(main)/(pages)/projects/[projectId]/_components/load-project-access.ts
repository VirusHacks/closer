import 'server-only'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { db } from '@/lib/db'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { routeForRole } from './role-route'

/**
 * The project's name and key, and the signed-in person's own role route.
 * Members and owners get in; super users may open any project (as the access route allows).
 */
export async function loadProjectAccess(projectId: string) {
  const project = await db.project.findUnique({ where: { id: projectId }, select: { name: true, key: true } })
  if (!project) notFound()

  try {
    const access = await requireProjectAccess(projectId)
    return { project, myRoute: routeForRole(access.departmentRole) as string | null }
  } catch (err) {
    if (!(err instanceof AccessError)) throw err
    if (err.code === 'UNAUTHENTICATED') redirect('/sign-in')
    const { userId } = auth()
    const user = userId ? await db.user.findUnique({ where: { clerkId: userId }, select: { isSuperUser: true } }) : null
    if (!user?.isSuperUser) notFound()
    return { project, myRoute: null as string | null }
  }
}
