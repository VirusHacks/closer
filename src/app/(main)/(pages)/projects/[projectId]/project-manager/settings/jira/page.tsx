import { notFound } from 'next/navigation'
import { AccessError } from '@/lib/auth/project-access'
import { getJiraConnectionAction } from '@/app/(main)/(pages)/projects/_actions/jira-actions'
import { JiraSettings } from './_components/jira-settings'

export const dynamic = 'force-dynamic'

export default async function JiraSettingsPage({ params }: { params: { projectId: string } }) {
  const res = await getJiraConnectionAction(params.projectId).catch((e) => {
    if (e instanceof AccessError) notFound()
    throw e
  })
  if (!res.success) notFound()
  return (
    <div className="flex flex-col">
      <div className="sticky top-0 z-[10] border-b bg-background/50 p-6 backdrop-blur-lg">
        <h1 className="text-2xl font-semibold">Jira</h1>
        <p className="text-sm text-muted-foreground">Where this project&apos;s tickets come from, and what flows back.</p>
      </div>
      <div className="p-6">
        <JiraSettings projectId={params.projectId} connection={res.connection} canEdit={res.canEdit} />
      </div>
    </div>
  )
}
