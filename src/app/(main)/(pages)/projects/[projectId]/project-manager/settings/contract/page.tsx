import React from 'react'
import { ContractSettings } from '../../delivery-engine/_components/forecast/contract-settings'

type Props = {
  params: { projectId: string }
}

export default function ProjectContractSettingsPage({ params }: Props) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <ContractSettings projectId={params.projectId} />
    </main>
  )
}
