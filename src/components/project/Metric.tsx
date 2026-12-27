'use client'

import React, { useState } from 'react'
import type { Evidence } from '@/lib/evidence/types'
import { cn } from '@/lib/utils'
import { EvidencePanel } from './EvidencePanel'
import { Unknown } from './Unknown'

type Props = {
  evidence: Evidence
  projectId?: string
  showLabel?: boolean
  inline?: boolean
  valueClassName?: string
  className?: string
}

/**
 * Displays a single Evidence value and opens its receipt on click or keyboard activation.
 * Never accepts a raw number — unknown values always render via <Unknown />.
 */
export function Metric({
  evidence,
  projectId,
  showLabel = false,
  inline = false,
  valueClassName,
  className,
}: Props) {
  const [open, setOpen] = useState(false)

  if (!evidence.known) {
    // Inline values sit inside paragraphs, where a <div> is invalid HTML and breaks hydration
    const Wrapper = inline ? 'span' : 'div'
    return (
      <Wrapper className={cn(inline ? 'inline-flex flex-wrap items-baseline gap-1.5' : 'space-y-1', className)}>
        {showLabel && <span className="text-sm text-neutral-400">{evidence.label}</span>}
        <Unknown evidence={evidence} inline={inline} />
      </Wrapper>
    )
  }

  return (
    <>
      <span
        className={cn(
          inline ? 'inline-flex items-baseline gap-1.5' : 'inline-flex flex-col items-start',
          className,
        )}
      >
        {showLabel && <span className="text-sm text-neutral-400">{evidence.label}</span>}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`${evidence.label}: ${evidence.display}${evidence.kind === 'estimate' ? ' (estimated)' : ''}. Show how we know`}
          className={cn(
            'inline-flex min-h-[24px] items-baseline gap-1.5 rounded-sm text-left tabular-nums underline decoration-white/35 decoration-dotted underline-offset-4 transition-colors hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
            valueClassName,
          )}
        >
          <span>{evidence.display}</span>
          {evidence.kind === 'estimate' && (
            <span className="text-xs font-normal text-neutral-400 no-underline">estimated</span>
          )}
        </button>
      </span>
      <EvidencePanel evidence={evidence} open={open} onOpenChange={setOpen} projectId={projectId} />
    </>
  )
}
