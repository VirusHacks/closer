import { redirect } from 'next/navigation'

type Props = {
  params: { projectId: string }
}

export default function ProjectDashboardRedirectPage({ params }: Props) {
  redirect(`/projects/${params.projectId}/project-manager`)
}
