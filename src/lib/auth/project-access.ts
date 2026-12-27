import 'server-only'
import { auth } from '@clerk/nextjs/server'
import { db } from '@/lib/db'

export class AccessError extends Error {
  constructor(
    message: string,
    public readonly code: 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND',
  ) {
    super(message)
    this.name = 'AccessError'
  }
}

export type ProjectAccessRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER'

export interface ProjectAccess {
  userId: string
  projectId: string
  role: ProjectAccessRole
  departmentRole: string | null
}

/**
 * Verify the signed-in user may access a project and return their role.
 * Owners always have access; everyone else must be a ProjectMember.
 * Throws AccessError otherwise — never returns data for other people's projects.
 */
export async function requireProjectAccess(
  projectId: string,
  options: { minimumRole?: ProjectAccessRole } = {},
): Promise<ProjectAccess> {
  const { userId } = auth()
  if (!userId) throw new AccessError('Sign in required', 'UNAUTHENTICATED')

  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { id: true, ownerId: true, members: { where: { userId }, select: { role: true, departmentRole: true } } },
  })
  if (!project) throw new AccessError('Project not found', 'NOT_FOUND')

  let access: ProjectAccess | null = null
  if (project.ownerId === userId) access = { userId, projectId, role: 'OWNER', departmentRole: null }
  else if (project.members[0]) {
    access = {
      userId,
      projectId,
      role: project.members[0].role as ProjectAccessRole,
      departmentRole: project.members[0].departmentRole ?? null,
    }
  }
  if (!access) throw new AccessError('You do not have access to this project', 'FORBIDDEN')

  const rank: Record<ProjectAccessRole, number> = { VIEWER: 0, MEMBER: 1, ADMIN: 2, OWNER: 3 }
  if (options.minimumRole && rank[access.role] < rank[options.minimumRole]) {
    throw new AccessError(`This action needs ${options.minimumRole} access`, 'FORBIDDEN')
  }
  return access
}

/**
 * What a person may do with a project's work:
 * - read: any member
 * - edit: create, change, move and assign tickets (everyone except viewers)
 * - manage: change what is in the release or remove work (owner, admin or project manager)
 */
export type WorkPermission = 'read' | 'edit' | 'manage'

export function canDoWork(access: Pick<ProjectAccess, 'role' | 'departmentRole'>, need: WorkPermission): boolean {
  if (need === 'read') return true
  const manages =
    access.role === 'OWNER' || access.role === 'ADMIN' || access.departmentRole === 'PROJECT_MANAGER'
  if (need === 'manage') return manages
  return manages || access.role === 'MEMBER'
}

const WORK_REFUSALS: Record<Exclude<WorkPermission, 'read'>, string> = {
  edit: 'Viewers can look at tickets but not change them',
  manage: 'Only the project owner, an admin or the project manager can do this',
}

/** `requireProjectAccess` plus the work rule above. Throws AccessError when not allowed. */
export async function requireWorkAccess(projectId: string, need: WorkPermission): Promise<ProjectAccess> {
  const access = await requireProjectAccess(projectId)
  if (need !== 'read' && !canDoWork(access, need)) throw new AccessError(WORK_REFUSALS[need], 'FORBIDDEN')
  return access
}
