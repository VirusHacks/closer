import React from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getResourcePlanningData } from '../../resource-planning/_actions/resource-actions'
import ResourcePlanningClient from '../../resource-planning/_components/resource-planning-client'

type Props = {
  params: { projectId: string }
}

export default async function OlderPlanningToolsPage({ params }: Props) {
  const { data, error } = await getResourcePlanningData(params.projectId)

  if (error || !data) {
    notFound()
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-amber-400/30 bg-amber-500/10 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-amber-100">
          Older planning tools. These do not use the delivery forecast.
        </p>
        <Link
          href={`/projects/${params.projectId}/project-manager/team`}
          className="inline-flex items-center gap-1.5 text-sm text-white underline underline-offset-4 hover:text-neutral-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Team
        </Link>
      </div>
      <ResourcePlanningClient data={data} />
    </div>
  )
}
