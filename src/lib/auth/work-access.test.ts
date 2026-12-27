import { describe, expect, it, vi } from 'vitest'

vi.mock('@clerk/nextjs/server', () => ({ auth: () => ({ userId: null }) }))
vi.mock('@/lib/db', () => ({ db: {} }))

import { canDoWork, type ProjectAccessRole } from './project-access'

const can = (role: ProjectAccessRole, departmentRole: string | null = null) => ({
  read: canDoWork({ role, departmentRole }, 'read'),
  edit: canDoWork({ role, departmentRole }, 'edit'),
  manage: canDoWork({ role, departmentRole }, 'manage'),
})

describe('who may do what with tickets', () => {
  it('lets members work on tickets but not change the release', () => {
    expect(can('MEMBER', 'DEVELOPER')).toEqual({ read: true, edit: true, manage: false })
  })
  it('keeps viewers read-only', () => {
    expect(can('VIEWER', 'EXECUTIVE')).toEqual({ read: true, edit: false, manage: false })
  })
  it('lets owners, admins and the project manager do everything', () => {
    const all = { read: true, edit: true, manage: true }
    expect(can('OWNER')).toEqual(all)
    expect(can('ADMIN')).toEqual(all)
    expect(can('MEMBER', 'PROJECT_MANAGER')).toEqual(all)
  })
})
