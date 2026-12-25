import React from 'react'
import { notFound } from 'next/navigation'
import {
  checkWorkAction,
  getWork,
  hasActiveEditorToken,
  suggestTestsAction,
} from '../_actions'
import BriefView from '../_components/brief-view'
import ClosePanel from '../_components/close-panel'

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

  async function onCheckWork(id: string, diff: string, testOutput: string) {
    'use server'
    return checkWorkAction(id, { diff, testOutput: testOutput || undefined })
  }

  async function onSuggestTests(id: string) {
    'use server'
    return suggestTestsAction(id, 'typescript')
  }

  return (
    <div className="p-6">
      <BriefView
        brief={brief}
        hasEditorToken={hasToken}
        onCheckWork={onCheckWork}
        onSuggestTests={onSuggestTests}
        closePanel={
          <ClosePanel
            itemId={brief.id}
            initialPrUrl={brief.prUrl}
            initialStatus={brief.status}
          />
        }
      />
    </div>
  )
}
