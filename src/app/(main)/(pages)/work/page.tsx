import React from 'react'
import { listWork } from './_actions'
import WorkList from './_components/work-list'

export const dynamic = 'force-dynamic'

export default async function WorkPage() {
  const [openItems, doneItems] = await Promise.all([
    listWork('open'),
    listWork('done'),
  ])

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-[10] flex items-center justify-between border-b bg-background/50 p-6 backdrop-blur-lg">
        <div>
          <h1 className="text-4xl font-semibold">Work</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Requests caught from Gmail, Slack and Jira, turned into checkable briefs.
          </p>
        </div>
      </div>

      <div className="p-6 max-w-5xl">
        <WorkList openItems={openItems} doneItems={doneItems} />
      </div>
    </div>
  )
}
