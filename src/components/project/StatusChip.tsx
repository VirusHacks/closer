'use client'

import React from 'react'
import { AlertTriangle, CheckCircle2, Clock, HelpCircle } from 'lucide-react'
import type { NetworkRiskBand } from '@/lib/network/constants'
import { riskBandLabel } from '@/lib/network/constants'
import { cn } from '@/lib/utils'

type Props = {
  band: NetworkRiskBand | null
  label?: string
  className?: string
}

const STYLES: Record<
  NetworkRiskBand | 'unknown',
  {
    icon: typeof CheckCircle2
    classes: string
  }
> = {
  safe: {
    icon: CheckCircle2,
    classes: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200',
  },
  watch: {
    icon: Clock,
    classes: 'border-sky-400/35 bg-sky-500/15 text-sky-200',
  },
  at_risk: {
    icon: AlertTriangle,
    classes: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  unknown: {
    icon: HelpCircle,
    classes: 'border-white/20 bg-white/10 text-neutral-200',
  },
}

/**
 * Single status chip used across all project pages.
 * Always pairs an icon with a word, never colour alone.
 */
export function StatusChip({ band, label, className }: Props) {
  const key = band ?? 'unknown'
  const { icon: Icon, classes } = STYLES[key]
  const text = label ?? riskBandLabel(band)

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none whitespace-nowrap',
        classes,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  )
}
