'use client'

import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Users, Flame, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { TeamUtilization } from '@/lib/resource-allocation/types'

type Props = {
  utilization: TeamUtilization[]
}

const statusConfig = {
  IDLE: { label: 'Idle 💤', opacity: 0.3, weight: 'font-light' },
  NORMAL: { label: 'Normal ✓', opacity: 0.7, weight: 'font-medium' },
  BUSY: { label: 'Busy ⚡', opacity: 0.9, weight: 'font-semibold' },
  OVERLOADED: { label: 'Overloaded 🚨', opacity: 1.0, weight: 'font-bold' },
}

const UtilizationHeatmap = ({ utilization }: Props) => {
  const overloaded = utilization.filter(u => u.status === 'OVERLOADED').length
  const idle = utilization.filter(u => u.status === 'IDLE').length
  const avgUtil = utilization.length > 0
    ? Math.round(utilization.reduce((s, u) => s + u.utilization, 0) / utilization.length)
    : 0

  return (
    <Card className="h-full">
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-white" />
            <h3 className="text-sm font-semibold">Team Utilization</h3>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="text-[10px] font-mono px-1.5 py-0">
              avg {avgUtil}%
            </Badge>
            {overloaded > 0 && (
              <Badge className="bg-white/10 text-white hover:bg-white/15 border border-white/30 text-[10px] font-bold">
                🚨 {overloaded} overloaded
              </Badge>
            )}
            {idle > 0 && (
              <Badge className="bg-white/5 text-white/60 hover:bg-white/10 border border-white/20 text-[10px] font-light">
                💤 {idle} idle
              </Badge>
            )}
          </div>
        </div>

        {utilization.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Users className="h-10 w-10 text-muted-foreground/30 mb-2" />
            <p className="text-sm text-muted-foreground">No team members found</p>
          </div>
        ) : (
          <div className="space-y-3">
            {utilization
              .sort((a, b) => b.utilization - a.utilization)
              .map(member => {
                const cfg = statusConfig[member.status]
                return (
                  <TooltipProvider key={member.userId} delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="group">
                          <div className="flex items-center justify-between mb-1.5">
                            <div className="flex items-center gap-2 min-w-0">
                              {/* Avatar circle with initial */}
                              <div
                                className="h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold bg-white text-background shrink-0"
                                style={{ opacity: cfg.opacity }}
                              >
                                {member.userName.charAt(0).toUpperCase()}
                              </div>
                              <span className="text-sm font-medium truncate max-w-[120px]">
                                {member.userName}
                              </span>
                              <span className="text-[10px] text-muted-foreground">
                                {member.taskCount} {member.taskCount === 1 ? 'task' : 'tasks'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              {member.burnoutRisk > 60 && (
                                <Flame className="h-3.5 w-3.5 text-white animate-pulse" />
                              )}
                              {member.status === 'OVERLOADED' && (
                                <AlertCircle className="h-3.5 w-3.5 text-white" />
                              )}
                              <span className={cn('text-xs font-mono tabular-nums text-white', cfg.weight)}>
                                {member.utilization}%
                              </span>
                            </div>
                          </div>

                          {/* Bar */}
                          <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-700 ease-out bg-white',
                                member.utilization > 100 && 'animate-pulse'
                              )}
                              style={{ 
                                width: `${Math.min(member.utilization, 100)}%`,
                                opacity: cfg.opacity
                              }}
                            />
                          </div>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-xs space-y-1 max-w-xs">
                        <p className="font-semibold">{member.userName}</p>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-muted-foreground">
                          <span>Utilization</span><span className="font-mono text-right">{member.utilization}%</span>
                          <span>Tasks</span><span className="font-mono text-right">{member.taskCount}</span>
                          <span>Burnout Risk</span><span className="font-mono text-right">{member.burnoutRisk}%</span>
                          <span>Status</span><span className={cn('text-right text-white', cfg.weight)}>{cfg.label}</span>
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )
              })}

            {/* Legend */}
            <div className="flex items-center gap-4 pt-3 border-t mt-4">
              {Object.entries(statusConfig).map(([key, cfg]) => (
                <div key={key} className="flex items-center gap-1.5">
                  <div className="h-2 w-2 rounded-full bg-white" style={{ opacity: cfg.opacity }} />
                  <span className="text-[10px] text-muted-foreground">{cfg.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default UtilizationHeatmap
