import { redirect } from 'next/navigation'

type Props = {
  params: { projectId: string }
}

export default function DeliveryEngineRedirectPage({ params }: Props) {
  redirect(`/projects/${params.projectId}/project-manager/plan`)
}
