'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react'
import type { AttentionResult } from '@/lib/attention/rules'
import type { Evidence } from '@/lib/evidence/types'
import { EvidencePanel } from './EvidencePanel'

type Props = {
  attention: AttentionResult
  heading?: string
  projectId?: string
  onRunCheck?: () => void
  runningCheck?: boolean
}

/**
 * Renders pure attention rule output: up to 3 items, plus a "N more" toggle so nothing is dropped.
 * Uses cards only for actionable items; keeps at most one filled primary button in the section.
 */
export function AttentionList({
  attention,
  heading = 'Needs you',
  projectId,
  onRunCheck,
  runningCheck = false,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const [receipt, setReceipt] = useState<Evidence | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)

  if (attention.executiveNotice) {
    return (
      <section aria-labelledby="attention-heading" className="space-y-3">
        <h2
          id="attention-heading"
          className="text-xs font-semibold uppercase tracking-wider text-neutral-400"
        >
          Decision status
        </h2>
        <p className="text-base text-neutral-200">{attention.executiveNotice}</p>
      </section>
    )
  }

  const displayed = expanded ? attention.allItems : attention.visible

  return (
    <section aria-labelledby="attention-heading" className="space-y-3">
      <h2 id="attention-heading" className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
        {heading}
      </h2>

      {displayed.length === 0 ? (
        <p className="text-base text-neutral-200">Nothing needs you right now.</p>
      ) : (
        <ol className="space-y-3">
          {displayed.map((item, idx) => {
            const isPrimary = idx === 0 && item.canAct
            const actionClass = isPrimary
              ? 'inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-white px-4 py-2 text-sm font-medium text-black hover:bg-neutral-200 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
              : 'inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-white/20 px-3.5 py-2 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
            return (
              <li key={item.id} className="rounded-lg border border-white/15 bg-[#111111] p-4 sm:p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/20 text-xs font-semibold text-neutral-200 tabular-nums"
                    >
                      {idx + 1}
                    </span>
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-base font-semibold text-white">{item.title}</p>
                      <p className="text-sm leading-relaxed text-neutral-300">{item.reason}</p>
                      {item.objections?.map((o) => (
                        <p
                          key={o.role}
                          className="flex items-start gap-1.5 text-sm leading-relaxed text-amber-200"
                        >
                          <AlertTriangle className="mt-1 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {o.role} objects: {o.reason}
                          </span>
                        </p>
                      ))}
                      {item.evidence.length > 0 && (
                        <button
                          type="button"
                          aria-label={`How we know: ${item.title}`}
                          onClick={() => {
                            setReceipt(item.evidence[0])
                            setReceiptOpen(true)
                          }}
                          className="inline-flex min-h-[24px] items-center text-sm text-neutral-400 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          How we know
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 sm:pl-4">
                    {item.canAct && item.action.runsCheck && onRunCheck ? (
                      <button
                        type="button"
                        onClick={onRunCheck}
                        disabled={runningCheck}
                        className={actionClass}
                      >
                        <RefreshCw
                          className={`h-4 w-4 ${runningCheck ? 'animate-spin motion-reduce:animate-none' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{runningCheck ? 'Checking...' : item.action.label}</span>
                      </button>
                    ) : item.canAct ? (
                      <Link href={item.action.href} className={actionClass}>
                        <span>{item.action.label}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    ) : (
                      <p className="text-sm text-neutral-400">
                        {item.waitingFor ?? 'Waiting for the project manager'}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      {attention.overflowCount > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-[28px] items-center text-sm font-medium text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {expanded
              ? 'Show fewer'
              : `${attention.overflowCount} more item${attention.overflowCount === 1 ? '' : 's'} need attention`}
          </button>
        </div>
      )}

      <EvidencePanel
        evidence={receipt}
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        projectId={projectId}
      />
    </section>
  )
}
