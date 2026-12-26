/** Where each department role lands inside a project. Owners and people without a role land on the manager area. */
export const ROLE_ROUTE: Record<string, string> = {
  PROJECT_MANAGER: 'project-manager',
  DEVELOPER: 'developer',
  QA_TESTER: 'qa-tester',
  FINANCE: 'finance',
  SALES: 'sales',
  EXECUTIVE: 'executives',
}

export function routeForRole(departmentRole: string | null | undefined): string {
  return (departmentRole && ROLE_ROUTE[departmentRole]) || 'project-manager'
}
