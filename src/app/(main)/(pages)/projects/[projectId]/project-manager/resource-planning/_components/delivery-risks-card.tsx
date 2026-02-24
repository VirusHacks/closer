'use client'

import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { AlertTriangle, ShieldAlert, AlertCircle, Info, Shield } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DeliveryRisk } from '@/lib/resource-allocation/types'

type Props = {
  risks: DeliveryRisk[]
  projectKey: string
}

const riskConfig = {
  CRITICAL: {
    icon: ShieldAlert,
    emoji: '🚨',
    bg: 'bg-white/5',
    border: 'border-white/50 border-2',
    weight: 'font-bold',
  },
  HIGH: {
    icon: AlertTriangle,
    emoji: '⚠️',
    bg: 'bg-white/5',
    border: 'border-white/40 border-2',
    weight: 'font-semibold',
  },
  MEDIUM: {
    icon: AlertCircle,
    emoji: '⚠',
    bg: 'bg-white/5',
    border: 'border-white/30 border',
    weight: 'font-medium',
  },
  LOW: {
    icon: Info,
    emoji: 'ℹ️',
    bg: 'bg-white/5',
    border: 'border-white/20 border',
    weight: 'font-light',
  },
}

const DeliveryRisksCard = ({ risks, projectKey }: Props) => {
  const critical = risks.filter(r => r.riskLevel === 'CRITICAL').length
  const high = risks.filter(r => r.riskLevel === 'HIGH').length

  return (
    <Card className="h-full">
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-white" />
            <h3 className="text-sm font-semibold">Delivery Risks</h3>
          </div>
          <div className="flex items-center gap-1.5">
            {critical > 0 && (
              <Badge variant="outline" className="text-[10px] border bg-white/10 text-white border-white/30 font-bold">
                🚨 {critical}
              </Badge>
            )}
            {high > 0 && (
              <Badge variant="outline" className="text-[10px] border bg-white/10 text-white border-white/30 font-semibold">
                ⚠️ {high}
              </Badge>
            )}
            <Badge variant="outline" className="text-[10px]">
              {risks.length} total
            </Badge>
          </div>
        </div>

        {risks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="h-12 w-12 rounded-full bg-white/10 flex items-center justify-center mb-3">
              <Shield className="h-6 w-6 text-white" />
            </div>
            <p className="text-sm font-medium text-white">All Clear ✅</p>
            <p className="text-xs text-muted-foreground mt-1">No significant delivery risks detected</p>
          </div>
        ) : (
          <ScrollArea className="h-[280px] -mx-1 px-1">
            <div className="space-y-2">
              {risks.slice(0, 10).map(risk => {
                const cfg = riskConfig[risk.riskLevel]
                const RiskIcon = cfg.icon

                return (
                  <div
                    key={risk.taskId}
                    className={cn(
                      'p-3 rounded-lg transition-colors',
                      cfg.bg,
                      cfg.border,
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <RiskIcon className="h-4 w-4 mt-0.5 shrink-0 text-white" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
                            {projectKey}-{risk.taskNumber}
                          </span>
                          <Badge variant="outline" className={cn('text-[10px] py-0 h-4 border border-white/30 bg-white/10 text-white', cfg.weight)}>
                            {cfg.emoji} {risk.riskLevel}
                          </Badge>
                          {risk.daysUntilDue !== null && (
                            <span className={cn(
                              'text-[10px] ml-auto tabular-nums text-white',
                              risk.daysUntilDue < 0 ? 'font-bold' : 'font-light'
                            )}>
                              {risk.daysUntilDue < 0
                                ? `⏰ ${Math.abs(risk.daysUntilDue)}d overdue`
                                : `${risk.daysUntilDue}d left`}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-medium mt-1 truncate">{risk.taskTitle}</p>
                        <div className="mt-1.5 space-y-0.5">
                          {risk.reasons.map((reason, i) => (
                            <p key={i} className="text-[11px] text-muted-foreground leading-tight">
                              • {reason}
                            </p>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  )
}

export default DeliveryRisksCard
