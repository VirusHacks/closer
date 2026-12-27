import { notFound } from 'next/navigation'
import type { TicketFilters } from '@/lib/tickets/filters'
import { ProjectPagesPreviewClient } from './preview-client'

/**
 * Development-only preview for Manager Home, Plan and Executive in every state, plus the ticket list, Team and developer board,
 * using pure deterministic fixtures. Open one directly with ?page=plan&state=plan-rejected. Returns 404 outside `next dev`.
 */
export default function ProjectPagesPreviewPage({
  searchParams,
}: {
  searchParams?: { page?: string; state?: string } & TicketFilters
}) {
  if (process.env.NODE_ENV !== 'development') notFound()
  return <ProjectPagesPreviewClient initialPage={searchParams?.page} initialState={searchParams?.state} ticketFilters={searchParams} />
}
