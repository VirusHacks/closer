import React from 'react'
import { ProjectNav } from './_components/project-nav'
import { loadProjectAccess } from './_components/load-project-access'

/** Every project page gets the same bar: back to Projects, the project, one tab per role, and that role's pages. */
export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: { projectId: string }
}) {
  const { project, myRoute } = await loadProjectAccess(params.projectId)
  return (
    <div className="flex min-h-full flex-col">
      <ProjectNav projectId={params.projectId} name={project.name} projectKey={project.key} myRoute={myRoute} />
      {children}
    </div>
  )
}
