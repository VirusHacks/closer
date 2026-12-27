'use client'

import React from 'react'
import Link from 'next/link'
import type { CheckedSummary } from '@/lib/attention/checked'

type Props = {
  summary: CheckedSummary
}

/**
 * Renders the "Checked and on track" and "Not checked" line beneath the attention list (section 5.4).
 * Never lists unknown items as checked and never writes "Everything is fine".
 */
export function CheckedLine({ summary }: Props) {
  const hasSafe = summary.checkedSafe.length > 0
  const hasNotChecked = summary.notChecked.length > 0

  if (!hasSafe && !hasNotChecked) return null

  return (
    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t border-white/10 pt-4 text-sm text-neutral-400">
      {hasSafe && (
        <p>
          <span className="font-medium text-neutral-300">Checked and on track:</span>{' '}
          {summary.checkedSafe.join(', ')}.
        </p>
      )}
      {hasNotChecked && (
        <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
          <span className="font-medium text-neutral-300">Not checked:</span>
          {summary.notChecked.map((item, idx) => (
            <span key={item.label}>
              {idx > 0 ? '; ' : ''}
              {item.label}, because {item.reason}
              {item.fix && (
                <>
                  {' '}
                  <Link
                    href={item.fix.href}
                    className="text-neutral-200 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {item.fix.label}
                  </Link>
                </>
              )}
              {idx === summary.notChecked.length - 1 ? '.' : ''}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
