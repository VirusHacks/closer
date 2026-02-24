'use client'

import { useDashboard } from '@/hooks/useDashboard'
import { GmailWidget } from '@/components/dashboard/GmailWidget'
import { CalendarWidget } from '@/components/dashboard/CalendarWidget'
import { ActivityFeed } from '@/components/dashboard/ActivityFeed'
import { QuickActions } from '@/components/dashboard/QuickActions'
import { StatsBar } from '@/components/dashboard/StatsBar'
import MeetingsWidget from '@/components/dashboard/MeetingsWidget'
import MyTasksWidget from '@/components/dashboard/MyTasksWidget'
import ProjectHealthWidget from '@/components/dashboard/ProjectHealthWidget'
import AIInsightsWidget from '@/components/dashboard/AIInsightsWidget'
import DriveIntelligenceWidget from '@/components/dashboard/DriveIntelligenceWidget'
import WorkflowAnalyticsWidget from '@/components/dashboard/WorkflowAnalyticsWidget'
import IntegrationHealthWidget from '@/components/dashboard/IntegrationHealthWidget'
import { PopupAssistant } from '@/components/PopupAssistant'
import { RefreshCw, AlertCircle } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'

export default function DashboardPage() {
  const { data, isLoading, error, refetch } = useDashboard()

  if (isLoading && !data) {
    return (
      <div className="flex flex-col">
        {/* Sticky Header - Following UI Style Guide */}
        <h1 className="sticky top-0 z-[10] flex items-center justify-between border-b bg-background/50 p-6 text-4xl backdrop-blur-lg">
          Dashboard
        </h1>
        <main className="p-6">
          <div className="flex items-center justify-center min-h-[400px]">
            <div className="flex flex-col items-center gap-4">
              <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Loading dashboard...</p>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (error && !data) {
    return (
      <div className="flex flex-col">
        {/* Sticky Header */}
        <h1 className="sticky top-0 z-[10] flex items-center justify-between border-b bg-background/50 p-6 text-4xl backdrop-blur-lg">
          Dashboard
        </h1>
        <main className="p-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Error</AlertTitle>
            <AlertDescription className="flex items-center justify-between">
              <span>{error}</span>
              <Button variant="outline" size="sm" onClick={refetch}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        </main>
      </div>
    )
  }

  // Prepare data for widgets
  const nextMeeting = data?.calendar.data?.events?.[0] 
    ? {
        id: crypto.randomUUID(), // Stream.io meeting ID would come from meetings API
        startsAt: data.calendar.data.events[0].start,
        description: data.calendar.data.events[0].summary,
      }
    : null

  return (
    <div className="flex flex-col">
      {/* Sticky Header - Following UI Style Guide */}
      <h1 className="sticky top-0 z-[10] flex items-center justify-between border-b bg-background/50 p-6 text-4xl backdrop-blur-lg">
        Dashboard
        <Button variant="ghost" size="sm" onClick={refetch} className="text-sm">
          <RefreshCw className="h-4 w-4 mr-2" />
          Refresh
        </Button>
      </h1>

      {/* Error Alert if partial failure */}
      {error && data && (
        <div className="p-6 pb-0">
          <Alert className="py-2">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle className="text-sm">Partial Data Load</AlertTitle>
            <AlertDescription className="text-xs">
              Some data failed to load: {error}. Showing available information.
            </AlertDescription>
          </Alert>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-col gap-6 p-6">
        {/* Stats Overview - Full Width */}
        <StatsBar
          stats={{
            unreadEmails: data?.stats.unreadEmails || 0,
            todayEvents: data?.stats.todayEvents || 0,
            recentFiles: data?.stats.recentFiles || 0,
            notionPages: data?.stats.notionPages || 0,
            totalWorkflows: data?.stats.totalWorkflows || 0,
            activeWorkflows: data?.stats.activeWorkflows || 0,
          }}
        />

        {/* Row 1: Meetings (8 cols) + My Tasks (4 cols) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-8">
            <MeetingsWidget />
          </div>
          <div className="md:col-span-4">
            <MyTasksWidget
              tasks={data?.tasks.data?.tasks || []}
              isLoading={!data?.tasks.data && isLoading}
            />
          </div>
        </div>

        {/* Row 2: Projects (6 cols) + AI Insights (6 cols) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-6">
            <ProjectHealthWidget
              projects={data?.projects.data?.projects || []}
              isLoading={!data?.projects.data && isLoading}
            />
          </div>
          <div className="md:col-span-6">
            <AIInsightsWidget
              recommendations={data?.recommendations.data?.recommendations || []}
              atRiskCommitments={data?.recommendations.data?.atRiskCommitments || []}
              isLoading={!data?.recommendations.data && isLoading}
            />
          </div>
        </div>

        {/* Row 3: Drive Intelligence (6 cols) + Workflow Analytics (6 cols) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-6">
            <DriveIntelligenceWidget
              files={data?.drive.data?.files || []}
              isLoading={!data?.drive.data && isLoading}
            />
          </div>
          <div className="md:col-span-6">
            <WorkflowAnalyticsWidget
              workflows={data?.workflows.data?.workflows || []}
              totalCount={data?.stats.totalWorkflows || 0}
              activeCount={data?.stats.activeWorkflows || 0}
              isLoading={!data?.workflows.data && isLoading}
            />
          </div>
        </div>

        {/* Row 4: Quick Actions - Full Width */}
        <QuickActions
          nextMeeting={nextMeeting}
          overdueTasks={data?.stats.overdueTasks || 0}
          hasProjects={(data?.stats.activeProjects || 0) > 0}
        />

        {/* Row 5: Integration Health - Full Width */}
        <IntegrationHealthWidget
          integrations={data?.integrations.data || {
            google: false,
            gmail: false,
            calendar: false,
            drive: false,
            notion: false,
            slack: false,
            discord: false,
          }}
          isLoading={!data?.integrations.data && isLoading}
        />

        {/* Row 6: Gmail (8 cols) + Calendar (4 cols) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-8">
            {data?.gmail.data && (
              <GmailWidget
                data={data.gmail.data}
                error={data.gmail.error}
                onRefresh={refetch}
              />
            )}
          </div>
          <div className="md:col-span-4">
            {data?.calendar.data && (
              <CalendarWidget
                data={data.calendar.data}
                error={data.calendar.error}
                onRefresh={refetch}
              />
            )}
          </div>
        </div>

        {/* Row 7: Activity Feed - Full Width */}
        <ActivityFeed
          gmailData={data?.gmail}
          calendarData={data?.calendar}
          driveData={data?.drive}
          notionData={data?.notion}
          workflowsData={data?.workflows}
        />
      </div>

      {/* PopupAssistant - Fixed position */}
      <div className="fixed bottom-4 right-4 z-50">
        <PopupAssistant />
      </div>
    </div>
  )
}

