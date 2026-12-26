"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { FolderKanban, AlertTriangle, CheckCircle2, Clock, Loader2, Folder } from "lucide-react"
import { useRouter } from "next/navigation"
import { format, differenceInDays } from "date-fns"

interface ProjectHealth {
  id: string
  name: string
  key: string
  currentSprint?: {
    id: string
    name: string
    startDate: string
    endDate: string
    status: "PLANNED" | "ACTIVE" | "COMPLETED"
    completedPoints: number
    totalPoints: number
  }
  healthStatus: "ON_TRACK" | "AT_RISK" | "BEHIND"
  blockersCount: number
  deliveryConfidence?: number
  issueStats: {
    total: number
    done: number
    inProgress: number
  }
}

interface ProjectHealthWidgetProps {
  projects: ProjectHealth[]
  isLoading?: boolean
}

export default function ProjectHealthWidget({ projects = [], isLoading }: ProjectHealthWidgetProps) {
  const router = useRouter()

  const getHealthBadge = (status: ProjectHealth["healthStatus"]) => {
    switch (status) {
      case "ON_TRACK":
        return (
          <Badge className="rounded-lg bg-green-500/10 text-green-500 border-green-500/50 hover:bg-green-500/20">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            On Track
          </Badge>
        )
      case "AT_RISK":
        return (
          <Badge className="rounded-lg bg-yellow-500/10 text-yellow-500 border-yellow-500/50 hover:bg-yellow-500/20">
            <AlertTriangle className="mr-1 h-3 w-3" />
            At Risk
          </Badge>
        )
      case "BEHIND":
        return (
          <Badge variant="destructive" className="rounded-lg">
            <AlertTriangle className="mr-1 h-3 w-3" />
            Behind Schedule
          </Badge>
        )
    }
  }

  const getSprintProgress = (sprint: ProjectHealth["currentSprint"]) => {
    if (!sprint) return 0
    if (sprint.totalPoints === 0) return 0
    return Math.round((sprint.completedPoints / sprint.totalPoints) * 100)
  }

  const getSprintDaysRemaining = (sprint: ProjectHealth["currentSprint"]) => {
    if (!sprint) return 0
    const daysLeft = differenceInDays(new Date(sprint.endDate), new Date())
    return Math.max(0, daysLeft)
  }

  if (isLoading) {
    return (
      <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <FolderKanban className="h-5 w-5" />
            Active Projects
          </CardTitle>
          <CardDescription>Sprint progress and health indicators</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!projects.length) {
    return (
      <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <FolderKanban className="h-5 w-5" />
            Active Projects
          </CardTitle>
          <CardDescription>Sprint progress and health indicators</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Folder className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-sm text-muted-foreground mb-4">No active projects</p>
            <Button
              onClick={() => router.push("/projects")}
              size="sm"
              className="bg-white hover:bg-gray-50"
            >
              Create Project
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
              <FolderKanban className="h-5 w-5" />
              Active Projects
            </CardTitle>
            <CardDescription>
              {projects.length} project{projects.length !== 1 ? 's' : ''} in progress
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/projects")}
            className="text-xs"
          >
            View All
          </Button>
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto space-y-4">
        {projects.slice(0, 3).map((project) => {
          const progress = getSprintProgress(project.currentSprint)
          const daysLeft = getSprintDaysRemaining(project.currentSprint)
          const completionRate = project.issueStats.total > 0
            ? Math.round((project.issueStats.done / project.issueStats.total) * 100)
            : 0

          return (
            <div
              key={project.id}
              onClick={() => router.push(`/projects/${project.id}`)}
              className="group rounded-lg border bg-card p-4 hover:bg-accent/50 transition-colors cursor-pointer"
            >
              {/* Project header */}
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-semibold group-hover:text-primary transition-colors">
                      {project.name}
                    </h4>
                    <Badge variant="outline" className="text-[10px] h-5">
                      {project.key}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    {getHealthBadge(project.healthStatus)}
                    {project.blockersCount > 0 && (
                      <Badge variant="destructive" className="rounded-lg text-[10px] h-5">
                        {project.blockersCount} Blocker{project.blockersCount !== 1 ? 's' : ''}
                      </Badge>
                    )}
                    {project.deliveryConfidence !== undefined && (
                      <span className="text-xs text-muted-foreground">
                        {project.deliveryConfidence}% confidence
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Sprint progress */}
              {project.currentSprint && (
                <div className="space-y-2 mb-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {project.currentSprint.name}
                    </span>
                    <span className="font-medium">
                      {progress}%
                    </span>
                  </div>
                  <Progress value={progress} className="h-2" />
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>
                      {project.currentSprint.completedPoints} / {project.currentSprint.totalPoints} points
                    </span>
                    <span>
                      {daysLeft} day{daysLeft !== 1 ? 's' : ''} remaining
                    </span>
                  </div>
                </div>
              )}

              {/* Issue stats */}
              <div className="flex items-center gap-4 text-xs border-t pt-3">
                <div className="flex items-center gap-1">
                  <div className="h-2 w-2 rounded-full bg-green-500" />
                  <span className="text-muted-foreground">
                    {project.issueStats.done} Done
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="h-2 w-2 rounded-full bg-blue-500" />
                  <span className="text-muted-foreground">
                    {project.issueStats.inProgress} In Progress
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">
                    {completionRate}% complete
                  </span>
                </div>
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
