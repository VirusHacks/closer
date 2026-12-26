import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import { compareCustomOption, compareDeliveryOptions, getForecast } from '@/lib/forecast/service'
import { FilmClient } from './film-client'

/**
 * Development-only capture page for the product film: the real Delivery
 * forecast components, rendered from the live database through the same
 * forecasting service the signed-in page uses. Returns 404 outside `next dev`.
 */
export const dynamic = 'force-dynamic'

export default async function FilmPage({ params }: { params: { projectId: string } }) {
  if (process.env.NODE_ENV !== 'development') notFound()
  const sprint = await db.sprint.findFirst({
    where: { projectId: params.projectId, status: 'ACTIVE' },
    orderBy: { startDate: 'desc' },
    select: { id: true },
  })
  const scope = sprint ? { type: 'SPRINT' as const, sprintId: sprint.id } : { type: 'PROJECT' as const }
  const [forecast, comparison, custom] = await Promise.all([
    getForecast(params.projectId, scope),
    compareDeliveryOptions(params.projectId, scope),
    compareCustomOption(params.projectId, scope, { cutItems: 8, addPeople: 1 }),
  ])
  return <FilmClient projectId={params.projectId} forecast={forecast} comparison={comparison} custom={custom.options[0] ?? null} />
}
