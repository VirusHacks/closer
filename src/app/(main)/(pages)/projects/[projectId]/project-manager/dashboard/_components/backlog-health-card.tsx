'use client'

import React from 'react'
import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  List,
  AlertCircle,
  CheckCircle2,
  FileText,
  TrendingUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  projectId: string
  totalBacklogItems: number
  readyForSprint: number
  needsRefinement: number
  avgAge: number | null // in days, null when backlog has no open items
  topItems: {
    id: string
    title: string
    priority: 'Low' | 'Medium' | 'High' | 'Critical'
    isReady: boolean
  }[]
}

const BacklogHealthCard = ({ 
  projectId, 
  totalBacklogItems, 
  readyForSprint, 
  needsRefinement, 
  avgAge,
  topItems 
}: Props) => {
  const readyPercentage = totalBacklogItems > 0 
    ? Math.round((readyForSprint / totalBacklogItems) * 100) 
    : 0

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

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col gap-4">
        <div className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-lg">
            <List className="h-5 w-5" />
            Backlog
          </CardTitle>
          <span className="text-xs text-muted-foreground">{totalBacklogItems} tickets</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Backlog summary */}
        <div className="flex items-center justify-between rounded-lg border border-[#222222] bg-[#111111] p-4">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Described</p>
            <p className="text-2xl font-semibold">{readyPercentage}%</p>
          </div>
          <div className="space-y-1 text-right">
            <p className="text-xs text-muted-foreground">Avg age</p>
            {avgAge !== null ? (
              <>
                <p className="text-lg font-semibold">{avgAge}</p>
                <p className="text-xs text-gray-400">days</p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No open items</p>
            )}
          </div>
        </div>

        {/* Statistics Grid */}
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
            <div className="flex items-center gap-1 text-xs text-gray-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-white opacity-80" />
              Ready
            </div>
            <span className="text-lg font-semibold">{readyForSprint}</span>
            <span className="text-xs text-muted-foreground">{readyPercentage}%</span>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border border-[#222222] bg-[#111111] p-4">
            <div className="flex items-center gap-1 text-xs text-gray-400">
              <FileText className="h-3.5 w-3.5 text-white opacity-60" />
              Needs detail
            </div>
            <span className="text-lg font-semibold">{needsRefinement}</span>
          </div>
        </div>

        {/* Readiness Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Sprint Readiness</span>
            <span className="font-medium">{readyPercentage}%</span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#111111]">
            <div
              className="h-full bg-white opacity-60 transition-all duration-300"
              style={{ width: `${readyPercentage}%` }}
            />
          </div>
          <p className="text-xs text-gray-400">
            {readyForSprint} of {totalBacklogItems} items ready for next sprint
          </p>
        </div>

        {/* Top Priority Items */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Top Priority Items</h3>
            <span className="text-xs text-muted-foreground">{topItems.length} items</span>
          </div>

          {topItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-lg border border-[#222222] bg-[#111111] p-6 text-center">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#111111]">
                <List className="h-5 w-5 text-gray-400" />
              </div>
              <p className="text-sm text-muted-foreground">Backlog is empty</p>
            </div>
          ) : (
            <div className="space-y-2">
              {topItems.slice(0, 4).map((item) => (
                <Link
                  key={item.id}
                  href={`/projects/${projectId}/project-manager/backlog/${item.id}`}
                  className="group block"
                >
                  <div className="flex items-start gap-4 rounded-lg border border-[#222222] bg-[#111111] p-3 transition-colors hover:bg-[#161616]">
                    <div className={cn('mt-0.5 h-2 w-2 flex-shrink-0 rounded-full', getPriorityColor(item.priority).replace('text-', 'bg-'))} />
                    
                    <div className="flex-1 space-y-1">
                      <p className="text-sm font-medium">{item.title}</p>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={cn('h-5 text-[10px]', getPriorityColor(item.priority).replace('text-', 'border-'), getPriorityColor(item.priority))}>
                          {item.priority}
                        </Badge>
                        {item.isReady && (
                          <Badge variant="outline" className="h-5 border-white/30 bg-white/10 text-white text-[10px]">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Ready
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <Link href={`/projects/${projectId}/project-manager/backlog`} className="flex-1">
            <Button variant="outline" className="w-full">
              View Backlog
            </Button>
          </Link>
          <Link href={`/projects/${projectId}/project-manager/backlog?action=refinement`}>
            <Button size="lg" className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Refine
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}

export default BacklogHealthCard
