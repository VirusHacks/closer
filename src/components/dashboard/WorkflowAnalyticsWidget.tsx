"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Workflow, TrendingUp, CheckCircle2, XCircle, Clock, Loader2, ExternalLink } from "lucide-react"
import { useRouter } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { cn } from "@/lib/utils"

interface WorkflowData {
  id: string
  name: string
  description: string
  publish: boolean | null
  createdAt: Date
  updatedAt: Date
  lastRunAt: Date | null
  totalRuns: number
  successfulRuns: number
}

interface WorkflowAnalyticsWidgetProps {
  workflows: WorkflowData[]
  totalCount: number
  activeCount: number
  isLoading?: boolean
}

export default function WorkflowAnalyticsWidget({ 
  workflows = [], 
  totalCount = 0,
  activeCount = 0,
  isLoading 
}: WorkflowAnalyticsWidgetProps) {
  const router = useRouter()

  const getSuccessRate = (workflow: WorkflowData) => {
    if (workflow.totalRuns === 0) return 0
    return Math.round((workflow.successfulRuns / workflow.totalRuns) * 100)
  }

  const getOverallSuccessRate = () => {
    const total = workflows.reduce((sum, w) => sum + w.totalRuns, 0)
    const successful = workflows.reduce((sum, w) => sum + w.successfulRuns, 0)
    if (total === 0) return 0
    return Math.round((successful / total) * 100)
  }

  const getTodayRuns = () => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    
    return workflows.reduce((sum, w) => {
      if (!w.lastRunAt) return sum
      const lastRun = new Date(w.lastRunAt)
      return lastRun >= today ? sum + 1 : sum
    }, 0)
  }

  const getMostActive = () => {
    return [...workflows]
      .filter(w => w.totalRuns > 0)
      .sort((a, b) => b.totalRuns - a.totalRuns)
      .slice(0, 3)
  }

  const overallSuccessRate = getOverallSuccessRate()
  const todayRuns = getTodayRuns()
  const mostActive = getMostActive()
  const totalRuns = workflows.reduce((sum, w) => sum + w.totalRuns, 0)
  const failedRuns = workflows.reduce((sum, w) => sum + (w.totalRuns - w.successfulRuns), 0)

  if (isLoading) {
    return (
      <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Workflow className="h-5 w-5" />
            Workflow Analytics
          </CardTitle>
          <CardDescription>Performance and usage insights</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (totalCount === 0) {
    return (
      <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Workflow className="h-5 w-5" />
            Workflow Analytics
          </CardTitle>
          <CardDescription>Performance and usage insights</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Workflow className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-sm font-medium text-muted-foreground mb-1">No workflows yet</p>
            <p className="text-xs text-muted-foreground mb-4">Create your first automation workflow</p>
            <Button onClick={() => router.push('/workflows')} size="sm">
              Create Workflow
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
      <CardHeader className="flex-shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Workflow className="h-5 w-5" />
              Workflow Analytics
            </CardTitle>
            <CardDescription>
              {totalCount} workflow{totalCount !== 1 ? 's' : ''} · {activeCount} active
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/workflows")}
            className="text-xs"
          >
            View All
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto space-y-4">
        {/* Key Metrics */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-3 rounded-lg border bg-card">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="h-4 w-4 text-green-500" />
              <span className="text-xs text-muted-foreground">Success Rate</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold">{overallSuccessRate}%</span>
              <span className="text-xs text-muted-foreground">overall</span>
            </div>
            <Progress value={overallSuccessRate} className="h-1 mt-2" />
          </div>

          <div className="p-3 rounded-lg border bg-card">
            <div className="flex items-center gap-2 mb-2">
              <Clock className="h-4 w-4 text-blue-500" />
              <span className="text-xs text-muted-foreground">Today's Runs</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold">{todayRuns}</span>
              <span className="text-xs text-muted-foreground">executions</span>
            </div>
          </div>

          <div className="p-3 rounded-lg border bg-card">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              <span className="text-xs text-muted-foreground">Total Runs</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold">{totalRuns}</span>
              <span className="text-xs text-muted-foreground">all time</span>
            </div>
          </div>

          <div className="p-3 rounded-lg border bg-card">
            <div className="flex items-center gap-2 mb-2">
              <XCircle className="h-4 w-4 text-red-500" />
              <span className="text-xs text-muted-foreground">Failed Runs</span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold">{failedRuns}</span>
              <span className="text-xs text-muted-foreground">errors</span>
            </div>
          </div>
        </div>

        {/* Most Active Workflows */}
        {mostActive.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Most Active Workflows</h3>
            <div className="space-y-2">
              {mostActive.map((workflow, index) => {
                const successRate = getSuccessRate(workflow)
                const lastRun = workflow.lastRunAt 
                  ? formatDistanceToNow(new Date(workflow.lastRunAt), { addSuffix: true })
                  : 'Never'
                
                return (
                  <div
                    key={workflow.id}
                    onClick={() => router.push(`/workflows/editor/${workflow.id}`)}
                    className="p-3 rounded-lg border hover:bg-accent/50 hover:border-primary/50 transition-all cursor-pointer group"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs px-1.5 py-0 h-5">
                            #{index + 1}
                          </Badge>
                          <p className="text-sm font-medium truncate">{workflow.name}</p>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          Last run: {lastRun}
                        </p>
                      </div>
                      {workflow.publish && (
                        <Badge className="bg-green-500/10 text-green-500 border-green-500/50 text-xs">
                          Active
                        </Badge>
                      )}
                    </div>
                    
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">
                        {workflow.totalRuns} run{workflow.totalRuns !== 1 ? 's' : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={cn(
                          "font-medium",
                          successRate >= 80 ? "text-green-500" : successRate >= 50 ? "text-yellow-500" : "text-red-500"
                        )}>
                          {successRate}% success
                        </span>
                      </div>
                    </div>
                    <Progress value={successRate} className="h-1 mt-2" />
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
