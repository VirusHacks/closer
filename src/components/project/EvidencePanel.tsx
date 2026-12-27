'use client'

import React from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useReturnFocus } from './use-return-focus'
import { EVIDENCE_KIND_LABEL, type Evidence } from '@/lib/evidence/types'

type Props = {
  evidence: Evidence | null
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId?: string
}

function formatExactUtc(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return (
    d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'UTC',
    }) + ' UTC'
  )
}

/**
 * The receipt drawer for any Evidence value.
 * Desktop: right sheet. Mobile: full-height panel.
 * Order: meaning -> inputs -> confidence & limits -> technical identifiers.
 */
export function EvidencePanel({ evidence, open, onOpenChange, projectId }: Props) {
  const returnFocus = useReturnFocus()
  if (!evidence) return null

  const fullCheckHref =
    projectId && evidence.known && evidence.source.chainId
      ? `/projects/${projectId}/project-manager/plan?chain=${encodeURIComponent(evidence.source.chainId)}#full-check`
      : null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        {...returnFocus}
        side="right"
        className="h-full w-full overflow-y-auto border-l border-white/15 bg-[#0A0A0A] p-6 text-white sm:max-w-md"
      >
        <SheetHeader className="text-left space-y-2 pr-8">
          {evidence.known && (
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-400">
              {EVIDENCE_KIND_LABEL[evidence.kind]}
            </p>
          )}
          <SheetTitle className="text-xl font-semibold text-white">
            {evidence.known ? (
              <span>
                {evidence.display}
                {evidence.kind === 'estimate' && (
                  <span className="ml-1.5 text-sm font-normal text-neutral-300">(estimated)</span>
                )}{' '}
                <span className="font-normal text-neutral-300">— {evidence.label}</span>
              </span>
            ) : (
              <span>Not known — {evidence.label}</span>
            )}
          </SheetTitle>
          <SheetDescription className="text-sm text-neutral-300">{evidence.meaning}</SheetDescription>
        </SheetHeader>

        {evidence.known ? (
          <div className="mt-6 space-y-6">
            {/* BASED ON */}
            <section aria-labelledby="receipt-inputs-heading" className="space-y-3">
              <h3
                id="receipt-inputs-heading"
                className="text-xs font-semibold uppercase tracking-wider text-neutral-400"
              >
                Based on
              </h3>
              <ul className="divide-y divide-white/10 rounded-lg border border-white/10 bg-[#111111]">
                {evidence.inputs.map((input, idx) => (
                  <li
                    key={`${input.label}-${idx}`}
                    className="flex flex-wrap items-baseline justify-between gap-2 px-3.5 py-2.5 text-sm"
                  >
                    <span className="text-neutral-400">{input.label}</span>
                    <span className="flex items-center gap-2 font-medium text-white tabular-nums">
                      <span>{input.display}</span>
                      {input.href && (
                        <Link
                          href={input.href}
                          onClick={() => onOpenChange(false)}
                          className="inline-flex min-h-[24px] items-center gap-0.5 text-xs font-normal text-neutral-300 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          <span>See</span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            {/* HOW SURE ARE WE */}
            <section aria-labelledby="receipt-method-heading" className="space-y-3">
              <h3
                id="receipt-method-heading"
                className="text-xs font-semibold uppercase tracking-wider text-neutral-400"
              >
                How sure are we
              </h3>
              <p className="text-sm leading-relaxed text-neutral-200">{evidence.method}</p>
              {evidence.limits.length > 0 && (
                <ul className="space-y-1.5 text-sm text-neutral-400 list-disc pl-5">
                  {evidence.limits.map((limit, idx) => (
                    <li key={idx}>{limit}</li>
                  ))}
                </ul>
              )}
            </section>

            {/* Technical footer */}
            <footer className="border-t border-white/10 pt-4 text-xs text-neutral-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Checked {formatExactUtc(evidence.asOf)}</span>
              {evidence.source.chainId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">Check {evidence.source.chainId.slice(0, 8)}</span>
                </>
              )}
              {evidence.source.table && !evidence.source.chainId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{evidence.source.table}</span>
                </>
              )}
              {fullCheckHref && (
                <>
                  <span aria-hidden="true">·</span>
                  <Link
                    href={fullCheckHref}
                    onClick={() => onOpenChange(false)}
                    className="inline-flex min-h-[24px] items-center text-neutral-200 underline underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    Full check detail
                  </Link>
                </>
              )}
            </footer>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-neutral-200">{evidence.reason}</p>
            {evidence.fix && (
              <Link
                href={evidence.fix.href}
                onClick={() => onOpenChange(false)}
                className="inline-flex min-h-[36px] items-center rounded-md bg-white px-3.5 py-2 text-sm font-medium text-black hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {evidence.fix.label}
              </Link>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
