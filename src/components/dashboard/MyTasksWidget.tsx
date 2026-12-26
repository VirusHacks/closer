"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { CheckSquare, AlertCircle, Clock, ArrowRight, Loader2, ListTodo } from "lucide-react"
import { useRouter } from "next/navigation"
import { format, isPast, isToday, isTomorrow } from "date-fns"

interface Task {
  id: string
  number: number
  title: string
  type: string
  status: string
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  dueDate: string | null
  project: {
    id: string
    name: string
    key: string
  }
}

interface MyTasksWidgetProps {
  tasks: Task[]
  isLoading?: boolean
}

export default function MyTasksWidget({ tasks = [], isLoading }: MyTasksWidgetProps) {
  const router = useRouter()

  // Categorize tasks
  const overdueTasks = tasks.filter((task) => task.dueDate && isPast(new Date(task.dueDate)) && task.status !== "DONE")
  const dueTodayTasks = tasks.filter((task) => task.dueDate && isToday(new Date(task.dueDate)) && task.status !== "DONE")
  const inProgressTasks = tasks.filter((task) => task.status === "IN_PROGRESS")
  const inReviewTasks = tasks.filter((task) => task.status === "IN_REVIEW")

  const getPriorityColor = (priority: Task["priority"]) => {
    switch (priority) {
      case "CRITICAL":
        return "bg-red-500/10 text-red-500 border-red-500/50"
      case "HIGH":
        return "bg-orange-500/10 text-orange-500 border-orange-500/50"
      case "MEDIUM":
        return "bg-yellow-500/10 text-yellow-500 border-yellow-500/50"
      case "LOW":
        return "bg-blue-500/10 text-blue-500 border-blue-500/50"
      default:
        return "bg-gray-500/10 text-gray-500 border-gray-500/50"
    }
  }

  const getDueDateLabel = (dueDate: string) => {
    const date = new Date(dueDate)
    if (isToday(date)) return "Today"
    if (isTomorrow(date)) return "Tomorrow"
    if (isPast(date)) return "Overdue"
    return format(date, "MMM d")
  }

  const displayTasks = [
    ...overdueTasks.slice(0, 2),
    ...dueTodayTasks.slice(0, 2),
    ...inProgressTasks.slice(0, 1),
  ].slice(0, 5)

  if (isLoading) {
    return (
      <Card className="col-span-12 md:col-span-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckSquare className="h-5 w-5" />
            My Tasks
          </CardTitle>
          <CardDescription>Your assigned work items</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!tasks.length) {
    return (
      <Card className="col-span-12 md:col-span-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckSquare className="h-5 w-5" />
            My Tasks
          </CardTitle>
          <CardDescription>Your assigned work items</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <ListTodo className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <p className="text-sm text-muted-foreground mb-4">No tasks assigned</p>
            <Button
              onClick={() => router.push("/projects")}
              size="sm"
              variant="outline"
            >
              Browse Projects
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="col-span-12 md:col-span-4">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CheckSquare className="h-5 w-5" />
              My Tasks
            </CardTitle>
            <CardDescription>
              {tasks.length} task{tasks.length !== 1 ? 's' : ''} assigned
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
      <CardContent className="space-y-2">
        {/* Summary badges */}
        <div className="flex flex-wrap gap-2 pb-3 border-b">
          {overdueTasks.length > 0 && (
            <Badge variant="destructive" className="rounded-lg">
              <AlertCircle className="mr-1 h-3 w-3" />
              {overdueTasks.length} Overdue
            </Badge>
          )}
          {dueTodayTasks.length > 0 && (
            <Badge className="rounded-lg bg-orange-500/10 text-orange-500 border-orange-500/50 hover:bg-orange-500/20">
              <Clock className="mr-1 h-3 w-3" />
              {dueTodayTasks.length} Due Today
            </Badge>
          )}
          {inProgressTasks.length > 0 && (
            <Badge variant="secondary" className="rounded-lg">
              {inProgressTasks.length} In Progress
            </Badge>
          )}
          {inReviewTasks.length > 0 && (
            <Badge variant="outline" className="rounded-lg">
              {inReviewTasks.length} In Review
            </Badge>
          )}
        </div>

        {/* Task list */}
        <div className="space-y-2">
          {displayTasks.map((task) => {
            const isOverdue = task.dueDate && isPast(new Date(task.dueDate)) && task.status !== "DONE"
            const isDueToday = task.dueDate && isToday(new Date(task.dueDate))

            return (
              <div
                key={task.id}
                onClick={() => router.push(`/projects/${task.project.id}`)}
                className="group flex items-start gap-2 rounded-lg border bg-card p-3 hover:bg-accent/50 transition-colors cursor-pointer"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-mono text-muted-foreground">
                      {task.project.key}-{task.number}
                    </span>
                    <div className={`h-2 w-2 rounded-full ${getPriorityColor(task.priority)}`} />
                  </div>
                  <h4 className="text-sm font-medium line-clamp-1 group-hover:text-primary transition-colors">
                    {task.title}
                  </h4>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="outline" className="text-[10px] h-5">
                      {task.project.name}
                    </Badge>
                    {task.dueDate && (
                      <span
                        className={`text-[10px] flex items-center gap-1 ${
                          isOverdue ? "text-red-500" : isDueToday ? "text-orange-500" : "text-muted-foreground"
                        }`}
                      >
                        <Clock className="h-2.5 w-2.5" />
                        {getDueDateLabel(task.dueDate)}
                      </span>
                    )}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            )
          })}
        </div>

        {tasks.length > displayTasks.length && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/projects")}
            className="w-full mt-2"
          >
            View {tasks.length - displayTasks.length} more task{tasks.length - displayTasks.length !== 1 ? 's' : ''}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
