import React, { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import KanbanBoard from './_components/kanban-board'
import { WorkBar } from '../_components/work-bar'

type Props = {
  params: { projectId: string }
}

const BoardPage = ({ params }: Props) => {
  return (
    <div className="flex flex-col h-full w-full">
      <Suspense fallback={null}>
        <WorkBar projectId={params.projectId} activeView="board" />
      </Suspense>

      <Suspense
        fallback={
          <div className="flex items-center justify-center flex-1 py-20">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        }
      >
        <KanbanBoard projectId={params.projectId} />
      </Suspense>
    </div>
  )
}

export default BoardPage
