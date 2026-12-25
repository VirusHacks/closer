'use client'

import React from 'react'
import type { Criterion } from '@/lib/work/types'

function StatusMark({ status }: { status: Criterion['status'] }) {
  if (status === 'met') {
    return (
      <span
        aria-label="Met"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold text-sm"
      >
        ✓
      </span>
    )
  }
  if (status === 'unmet') {
    return (
      <span
        aria-label="Unmet"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-red-600 dark:text-red-400 font-semibold text-sm"
      >
        ✗
      </span>
    )
  }
  if (status === 'unclear') {
    return (
      <span
        aria-label="Unclear"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold text-sm"
      >
        ?
      </span>
    )
  }
  return (
    <span
      aria-label="Unchecked"
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-muted-foreground/40 text-xs text-muted-foreground"
    >
      ○
    </span>
  )
}

export default function CriteriaList({ criteria }: { criteria: Criterion[] }) {
  if (criteria.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No explicit acceptance criteria quoted in the source messages yet.
      </p>
    )
  }

  return (
    <ul className="space-y-3">
      {criteria.map((c) => (
        <li
          key={c.id}
          className="flex items-start gap-3 rounded-lg border bg-card/50 p-3.5"
        >
          <StatusMark status={c.status} />
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-medium leading-snug">{c.text}</p>
            <p className="text-xs text-muted-foreground">
              “{c.sourceQuote}”
            </p>
            {c.explanation && (
              <p className="text-xs text-foreground/80 pt-0.5">{c.explanation}</p>
            )}
            {c.evidence && (
              <pre className="mt-1 overflow-x-auto rounded bg-muted/70 px-2.5 py-1.5 text-[11px] font-mono text-muted-foreground">
                <code>{c.evidence}</code>
              </pre>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
