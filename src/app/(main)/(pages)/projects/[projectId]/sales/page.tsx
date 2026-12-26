import { onAuthenticateUser } from '@/actions/auth'
import { notFound, redirect } from 'next/navigation'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'
import { getLatestEventByType, getRoleFeedEvents } from '@/lib/network'
import { SalesPromisesCard } from '@/components/network/role-cards'
import { NetworkFeed } from '@/components/network/network-feed'
import DashboardContent from './_components/DashboardContent'

type Props = {
  params: { projectId: string }
}

const DashboardPage = async ({ params }: Props) => {
  const checkUser = await onAuthenticateUser()
  if (!checkUser.user) {
    redirect('/sign-in')
  }

  try {
    await requireProjectAccess(params.projectId)
  } catch (err) {
    if (err instanceof AccessError && (err.code === 'NOT_FOUND' || err.code === 'FORBIDDEN')) {
      notFound()
    }
    throw err
  }

  const [latestCommitment, salesFeedEvents] = await Promise.all([
    getLatestEventByType(params.projectId, 'COMMITMENT_ASSESSED').catch(() => null),
    getRoleFeedEvents(params.projectId, 'SALES', 6).catch(() => []),
  ])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 px-6 pt-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <SalesPromisesCard projectId={params.projectId} event={latestCommitment} />
        <NetworkFeed
          projectId={params.projectId}
          events={salesFeedEvents}
          title="Sales & account feed"
        />
      </div>
      <DashboardContent />
    </div>
  )
}

export default DashboardPage
