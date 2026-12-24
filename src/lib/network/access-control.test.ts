import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockAuth = vi.fn()
const mockFindUnique = vi.fn()

vi.mock('@clerk/nextjs/server', () => ({
  auth: () => mockAuth(),
}))

vi.mock('@/lib/db', () => ({
  db: {
    project: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
    },
  },
}))

describe('project access control for Agent Network', () => {
  beforeEach(() => {
    mockAuth.mockReset()
    mockFindUnique.mockReset()
  })

  it('rejects unauthenticated callers', async () => {
    mockAuth.mockReturnValue({ userId: null })
    const { requireProjectAccess } = await import('@/lib/auth/project-access')
    await expect(requireProjectAccess('proj-1')).rejects.toThrow(/Sign in required/)
  })

  it('rejects signed-in users who are neither owner nor ProjectMember', async () => {
    mockAuth.mockReturnValue({ userId: 'outsider-user' })
    mockFindUnique.mockResolvedValue({
      id: 'proj-1',
      ownerId: 'owner-user',
      members: [],
    })
    const { requireProjectAccess } = await import('@/lib/auth/project-access')
    await expect(requireProjectAccess('proj-1')).rejects.toThrow(/do not have access/)
  })

  it('allows project members and returns their departmentRole', async () => {
    mockAuth.mockReturnValue({ userId: 'dev-user' })
    mockFindUnique.mockResolvedValue({
      id: 'proj-1',
      ownerId: 'owner-user',
      members: [{ role: 'MEMBER', departmentRole: 'DEVELOPER' }],
    })
    const { requireProjectAccess } = await import('@/lib/auth/project-access')
    const access = await requireProjectAccess('proj-1')
    expect(access).toEqual({
      userId: 'dev-user',
      projectId: 'proj-1',
      role: 'MEMBER',
      departmentRole: 'DEVELOPER',
    })
  })
})
