'use client'

import React from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  AlertTriangle,
  AlertCircle,
  Clock,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type BlockerIssue = {
  id: string
  title: string
  blockedBy?: string
  blockedSince?: string
  priority: 'Low' | 'Medium' | 'High' | 'Critical'
}

type Props = {
  projectId: string
  blockers: BlockerIssue[]
  risks: {
    type: 'scope' | 'timeline' | 'resource' | 'technical'
    message: string
    severity: 'low' | 'medium' | 'high'
  }[]
}

const BlockersRisksCard = ({ projectId, blockers, risks }: Props) => {
  const criticalBlockers = blockers.filter(b => b.priority === 'Critical' || b.priority === 'High')
  const highRisks = risks.filter(r => r.severity === 'high')

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'Critical':
        return 'text-white font-bold opacity-100'
      case 'High':
        return 'text-white font-semibold opacity-80'
      case 'Medium':
        return 'text-white font-normal opacity-60'
      default:
        return 'text-white font-light opacity-40'
    }
  }

  const getRiskIcon = (type: string) => {
    switch (type) {
      case 'scope':
        return ShieldAlert
      case 'timeline':
        return Clock
      case 'resource':
        return AlertCircle
      case 'technical':
        return AlertTriangle
      default:
        return AlertCircle
    }
  }

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'high':
        return 'border-white/30 bg-white/10 text-white font-bold border-2'
      case 'medium':
        return 'border-white/20 bg-white/5 text-white font-semibold'
      default:
        return 'border-white/10 bg-white/5 text-white font-normal opacity-60'
    }
  }

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col gap-4">
        <div className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <AlertTriangle className="h-5 w-5 text-white opacity-80" />
            Blockers & Risks
          </CardTitle>
          {(criticalBlockers.length > 0 || highRisks.length > 0) && (
            <Badge variant="outline" className="border-white/30 bg-white/10 text-white font-bold border-2">
              {criticalBlockers.length + highRisks.length} Critical
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Blockers Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Blocked Issues</h3>
            <span className="text-xs text-muted-foreground">{blockers.length} total</span>
          </div>

          {blockers.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-[#222222] bg-[#111111] p-6 text-center">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
                <AlertTriangle className="h-5 w-5 text-white opacity-80" />
              </div>
              <p className="text-sm text-muted-foreground">No blocked issues</p>
            </div>
          ) : (
            <div className="space-y-2">
              {blockers.slice(0, 3).map((blocker) => (
                <Link
                  key={blocker.id}
                  href={`/projects/${projectId}/project-manager/issues/${blocker.id}`}
                  className="group block"
                >
                  <div className="flex items-start gap-4 rounded-lg border border-[#222222] bg-[#111111] p-4 transition-colors hover:bg-[#161616]">
                    <AlertCircle className={cn('mt-0.5 h-4 w-4 flex-shrink-0', getPriorityColor(blocker.priority))} />
                    <div className="flex-1 space-y-1">
                      <p className="text-sm font-medium">{blocker.title}</p>
                      {blocker.blockedBy && (
                        <p className="text-xs text-gray-400">Blocked by: {blocker.blockedBy}</p>
                      )}
                      {blocker.blockedSince && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          Blocked for {blocker.blockedSince}
                        </div>
                      )}
                    </div>
                    <ArrowRight className="h-4 w-4 flex-shrink-0 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100" />
                  </div>
                </Link>
              ))}
              {blockers.length > 3 && (
                <Link href={`/projects/${projectId}/project-manager/issues?filter=blocked`}>
                  <Button variant="ghost" size="sm" className="w-full text-xs">
                    View all {blockers.length} blocked issues
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Risks Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Project Risks</h3>
            <span className="text-xs text-muted-foreground">{risks.length} identified</span>
          </div>

          {risks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-[#222222] bg-[#111111] p-6 text-center">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
                <ShieldAlert className="h-5 w-5 text-white opacity-80" />
              </div>
              <p className="text-sm text-muted-foreground">No risks identified</p>
            </div>
          ) : (
            <div className="space-y-2">
              {risks.slice(0, 3).map((risk, index) => {
                const RiskIcon = getRiskIcon(risk.type)
                return (
                  <div
                    key={index}
                    className={cn(
                      'flex items-start gap-4 rounded-lg border p-4',
                      getSeverityColor(risk.severity)
                    )}
                  >
                    <RiskIcon className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium uppercase">{risk.type}</span>
                        <Badge variant="outline" className="h-5 border-0 bg-transparent px-1 text-[10px]">
                          {risk.severity}
                        </Badge>
                      </div>
                      <p className="text-sm">{risk.message}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Action Button */}
        {(blockers.length > 0 || risks.length > 0) && (
          <Link href={`/projects/${projectId}/project-manager/issues?view=blockers`}>
            <Button variant="outline" className="w-full">
              Manage Blockers & Risks
            </Button>
          </Link>
        )}
      </CardContent>
    </Card>
  )
}

export default BlockersRisksCard
