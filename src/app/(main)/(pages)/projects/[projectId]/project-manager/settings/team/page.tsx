import React, { Suspense } from 'react'
import { Loader2 } from 'lucide-react'
import TeamManagement from './_components/team-management'
import { LLMProviderHealthCard } from '@/components/llm/provider-health-card'

type Props = {
  params: { projectId: string }
}

const TeamSettingsPage = ({ params }: Props) => {
  return (
    <div className="flex flex-col relative">
      <div className="sticky top-0 z-[10] p-6 bg-background/50 backdrop-blur-lg border-b">
        <h1 className="text-2xl font-semibold">Team & AI Settings</h1>
        <p className="text-muted-foreground text-sm">
          Manage project members, roles, and AI provider fallback health
        </p>
      </div>

      <div className="space-y-6 p-6">
        <LLMProviderHealthCard />
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          }
        >
          <TeamManagement projectId={params.projectId} />
        </Suspense>
      </div>
    </div>
  )
}

export default TeamSettingsPage
