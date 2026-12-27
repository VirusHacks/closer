import { redirect } from 'next/navigation'

type Props = {
  params: { projectId: string }
  searchParams?: { chain?: string }
}

export default function NetworkRedirectPage({ params, searchParams }: Props) {
  const qs = searchParams?.chain ? `?chain=${encodeURIComponent(searchParams.chain)}` : ''
  redirect(`/projects/${params.projectId}/project-manager/plan${qs}`)
}
