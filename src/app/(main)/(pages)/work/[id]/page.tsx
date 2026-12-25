import React from 'react'
import { notFound } from 'next/navigation'
import { getWork, hasActiveEditorToken } from '../_actions'
import BriefView from '../_components/brief-view'

export const dynamic = 'force-dynamic'

export default async function WorkBriefPage({
  params,
}: {
  params: { id: string }
}) {
  const [brief, hasToken] = await Promise.all([
    getWork(params.id),
    hasActiveEditorToken(),
  ])

  if (!brief) {
    notFound()
  }

  return (
    <div className="p-6">
      <BriefView brief={brief} hasEditorToken={hasToken} />
    </div>
  )
}
