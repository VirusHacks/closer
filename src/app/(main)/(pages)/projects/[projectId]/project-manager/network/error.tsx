'use client'

import React from 'react'
import { Button } from '@/components/ui/button'

export default function AgentNetworkError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center bg-[#0A0A0A] p-6 text-center text-white">
      <h2 className="text-lg font-semibold">Unable to load Agent network</h2>
      <p className="mt-1 max-w-md text-sm text-neutral-400">
        {error.message || 'An unexpected error occurred while loading the network view.'}
      </p>
      <Button
        onClick={reset}
        className="mt-4 bg-white text-black hover:bg-white/90"
      >
        Try again
      </Button>
    </div>
  )
}
