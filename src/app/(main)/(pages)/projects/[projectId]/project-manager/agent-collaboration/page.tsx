import { redirect } from 'next/navigation'

type Props = {
  params: { projectId: string }
}

export default function AgentCollaborationRedirectPage({ params }: Props) {
  redirect(`/projects/${params.projectId}/project-manager/team`)
}
