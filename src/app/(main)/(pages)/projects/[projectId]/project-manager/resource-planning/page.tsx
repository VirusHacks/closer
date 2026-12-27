import { redirect } from 'next/navigation'

type Props = {
  params: { projectId: string }
}

export default function ResourcePlanningRedirectPage({ params }: Props) {
  redirect(`/projects/${params.projectId}/project-manager/team`)
}
