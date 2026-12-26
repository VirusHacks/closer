import { redirect } from 'next/navigation'
import { loadProjectAccess } from './_components/load-project-access'

/** Opening a project goes straight to your own role's page; the tabs above switch to any other role. */
export default async function ProjectHome({ params }: { params: { projectId: string } }) {
  const { myRoute } = await loadProjectAccess(params.projectId)
  redirect(`/projects/${params.projectId}/${myRoute ?? 'project-manager'}`)
}
