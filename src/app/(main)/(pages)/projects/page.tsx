import React, { Suspense } from 'react'
import ProjectButton from './_components/project-button'
import ProjectsList from './_components'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { checkGitHubConnection } from './_actions/project-actions'

type Props = {}

const ProjectsPage = async (props: Props) => {
  const isGitHubConnected = await checkGitHubConnection()

  return (
    <div className="flex flex-col relative">
      <h1 className="text-4xl sticky top-0 z-[10] p-6 bg-background/50 backdrop-blur-lg flex items-center border-b justify-between">
        Projects
        <div className="flex items-center gap-2">
          <Link
            href="/projects/import-jira"
            className="inline-flex h-10 items-center rounded-md border px-3 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Import from Jira
          </Link>
          <ProjectButton isGitHubConnected={isGitHubConnected} />
        </div>
      </h1>
      <Suspense fallback={
        <div className="flex items-center justify-center mt-28">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }>
        <ProjectsList />
      </Suspense>
    </div>
  )
}

export default ProjectsPage
