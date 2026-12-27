'use client'

import React from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { UnknownEvidence } from '@/lib/evidence/types'
import { cn } from '@/lib/utils'

type Props = {
  evidence: UnknownEvidence
  inline?: boolean
  className?: string
}

/**
 * Renders an explicit unknown state with the reason and optional action to supply the missing input.
 */
export function Unknown({ evidence, inline = false, className }: Props) {
  const reasonText = /^not known/i.test(evidence.reason) ? evidence.reason : `Not known: ${evidence.reason}`

  if (inline) {
    return (
      <span className={cn('inline-flex flex-wrap items-center gap-2 text-sm text-neutral-300', className)}>
        <span>{reasonText}</span>
        {evidence.fix && (
          <Link
            href={evidence.fix.href}
            className="inline-flex min-h-[24px] items-center gap-1 text-sm text-white underline underline-offset-4 hover:text-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span>{evidence.fix.label}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </span>
    )
  }

  return (
    <div className={cn('space-y-1.5 text-sm text-neutral-300', className)}>
      <p>{reasonText}</p>
      {evidence.fix && (
        <Link
          href={evidence.fix.href}
          className="inline-flex min-h-[24px] items-center gap-1 text-sm font-medium text-white underline underline-offset-4 hover:text-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <span>{evidence.fix.label}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}
