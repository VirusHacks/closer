"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { 
  Activity, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Loader2,
  Mail,
  Calendar,
  HardDrive,
  FileText,
  MessageSquare,
  Hash,
  Workflow as WorkflowIcon
} from "lucide-react"
import { useRouter } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { cn } from "@/lib/utils"
import Link from "next/link"

interface IntegrationStatus {
  name: string
  connected: boolean
  icon: any
  color: string
  lastSync?: Date | null
  error?: string | null
}

interface IntegrationHealthWidgetProps {
  integrations: {
    google: boolean
    gmail: boolean
    calendar: boolean
    drive: boolean
    notion: boolean
    slack: boolean
    discord: boolean
  }
  isLoading?: boolean
}

export default function IntegrationHealthWidget({ integrations, isLoading }: IntegrationHealthWidgetProps) {
  const router = useRouter()

  const integrationList: IntegrationStatus[] = [
    {
      name: "Gmail",
      connected: integrations.gmail,
      icon: Mail,
      color: "text-red-500",
      error: !integrations.gmail ? "Not connected" : null,
    },
    {
      name: "Calendar",
      connected: integrations.calendar,
      icon: Calendar,
      color: "text-blue-500",
      error: !integrations.calendar ? "Not connected" : null,
    },
    {
      name: "Google Drive",
      connected: integrations.drive,
      icon: HardDrive,
      color: "text-green-500",
      error: !integrations.drive ? "Not connected" : null,
    },
    {
      name: "Notion",
      connected: integrations.notion,
      icon: FileText,
      color: "text-gray-500",
      error: !integrations.notion ? "Not connected" : null,
    },
    {
      name: "Slack",
      connected: integrations.slack,
      icon: MessageSquare,
      color: "text-purple-500",
      error: !integrations.slack ? "Not connected" : null,
    },
    {
      name: "Discord",
      connected: integrations.discord,
      icon: Hash,
      color: "text-indigo-500",
      error: !integrations.discord ? "Not connected" : null,
    },
  ]

  const connectedCount = integrationList.filter(i => i.connected).length
  const totalCount = integrationList.length
  const healthPercentage = Math.round((connectedCount / totalCount) * 100)

  const getHealthStatus = () => {
    if (healthPercentage >= 80) return { status: "Healthy", color: "text-green-500", icon: CheckCircle2 }
    if (healthPercentage >= 50) return { status: "Warning", color: "text-yellow-500", icon: AlertTriangle }
    return { status: "Critical", color: "text-red-500", icon: XCircle }
  }

  const health = getHealthStatus()
  const HealthIcon = health.icon

  if (isLoading) {
    return (
      <Card className="col-span-12">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Activity className="h-5 w-5" />
            Integration Health
          </CardTitle>
          <CardDescription>Service connection status</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="col-span-12">
      <CardHeader className="flex-shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Activity className="h-5 w-5" />
              Integration Health
            </CardTitle>
            <CardDescription>
              {connectedCount} of {totalCount} services connected
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Badge className={cn(
              "rounded-lg",
              healthPercentage >= 80 ? "bg-green-500/10 text-green-500 border-green-500/50" :
              healthPercentage >= 50 ? "bg-yellow-500/10 text-yellow-500 border-yellow-500/50" :
              "bg-red-500/10 text-red-500 border-red-500/50"
            )}>
              <HealthIcon className="h-3 w-3 mr-1" />
              {health.status}
            </Badge>
            <Link href="/connections">
              <Button variant="ghost" size="sm" className="text-xs">
                Manage
              </Button>
            </Link>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {integrationList.map((integration) => {
            const Icon = integration.icon
            
            return (
              <div
                key={integration.name}
                className={cn(
                  "p-4 rounded-lg border transition-all",
                  integration.connected 
                    ? "bg-card hover:bg-accent/50 hover:border-primary/50" 
                    : "bg-muted/30 border-dashed"
                )}
              >
                <div className="flex flex-col items-center text-center space-y-2">
                  <div className={cn(
                    "p-2 rounded-lg",
                    integration.connected 
                      ? `bg-${integration.color.split('-')[1]}-500/10` 
                      : "bg-muted"
                  )}>
                    <Icon className={cn(
                      "h-5 w-5",
                      integration.connected ? integration.color : "text-muted-foreground"
                    )} />
                  </div>
                  
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{integration.name}</p>
                    
                    {integration.connected ? (
                      <Badge className="bg-green-500/10 text-green-500 border-green-500/50 text-xs">
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        Connected
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-xs text-muted-foreground">
                        <XCircle className="h-3 w-3 mr-1" />
                        Disconnected
                      </Badge>
                    )}
                  </div>

                  {integration.error && !integration.connected && (
                    <Link href="/connections">
                      <Button variant="outline" size="sm" className="text-xs h-7 w-full">
                        Connect
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Health Progress Bar */}
        <div className="mt-4 p-4 rounded-lg border bg-card">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Overall Health</span>
            <span className={cn("text-2xl font-bold", health.color)}>{healthPercentage}%</span>
          </div>
          <div className="w-full bg-muted rounded-full h-2">
            <div 
              className={cn(
                "h-2 rounded-full transition-all",
                healthPercentage >= 80 ? "bg-green-500" :
                healthPercentage >= 50 ? "bg-yellow-500" :
                "bg-red-500"
              )}
              style={{ width: `${healthPercentage}%` }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
