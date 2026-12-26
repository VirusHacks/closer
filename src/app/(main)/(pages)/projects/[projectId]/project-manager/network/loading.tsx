import React from 'react'

export default function AgentNetworkLoading() {
  return (
    <div className="min-h-screen bg-[#0A0A0A] p-6 text-white">
      <div className="mx-auto max-w-[1600px] space-y-5">
        <div className="h-16 animate-pulse rounded-xl border border-[#222222] bg-[#111111]" />
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.65fr_1fr]">
          <div className="space-y-5">
            <div className="h-[380px] animate-pulse rounded-xl border border-[#222222] bg-[#111111]" />
            <div className="h-44 animate-pulse rounded-xl border border-[#222222] bg-[#111111]" />
          </div>
          <div className="h-[580px] animate-pulse rounded-xl border border-[#222222] bg-[#111111]" />
        </div>
      </div>
    </div>
  )
}
