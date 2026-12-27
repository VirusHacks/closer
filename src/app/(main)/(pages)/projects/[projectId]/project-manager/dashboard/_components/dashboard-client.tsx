'use client'

import React from 'react'
import { DashboardData } from '../_actions/dashboard-actions'
import SprintHealthCard from './sprint-health-card'
import WorkProgressCard from './work-progress-card'
import UpcomingDeadlinesCard from './upcoming-deadlines-card'
import VelocityChartCard from './velocity-chart-card'
import BoardPreviewCard from './board-preview-card'
import BacklogHealthCard from './backlog-health-card'
import AIProjectDashboardCard from './ai-project-dashboard-card'
import AIFeaturesCard from './ai-features-card'
import ActivityFeedCard from './activity-feed-card'

type Props = {
  data: DashboardData
}

const DashboardClient = ({ data }: Props) => {
  // Deadlines from active sprint and upcoming issues with due dates
  const deadlines: any[] = []
  if (data.sprintProgress && data.sprintProgress.endDate) {
    deadlines.push({
      id: data.sprintProgress.id,
      title: data.sprintProgress.name,
      type: 'sprint',
      dueDate: data.sprintProgress.endDate,
      status: new Date(data.sprintProgress.endDate).toDateString() === new Date().toDateString() ? 'today' : 'upcoming',
    })
  }

  data.timeline.upcomingIssues.forEach((issue: any) => {
    if (issue.dueDate) {
      deadlines.push({
        id: issue.id,
        title: issue.title,
        type: 'issue',
        dueDate: issue.dueDate,
        status: 'upcoming',
        priority: issue.priority,
        assignee: issue.assignee?.name,
      })
    }
  })

  // Completed sprint counts from stored Sprint records
  const velocityData = data.recentSprints.map((sprint: any) => ({
    sprintName: sprint.name,
    completed: sprint.stats?.completed || 0,
    committed: sprint.stats?.total || 0,
  }))

  const avgVelocity = velocityData.length > 0 
    ? Math.round(velocityData.reduce((acc: number, s: any) => acc + s.completed, 0) / velocityData.length)
    : 0

  const velocityTrend = velocityData.length >= 2
    ? velocityData[velocityData.length - 1].completed > velocityData[velocityData.length - 2].completed ? 'up' : 'down'
    : 'stable'

  // Backlog readiness from issue descriptions
  const backlogItems = data.backlog.preview || []
  const readyForSprint = backlogItems.filter((item: any) => item.description && item.description.length >= 50).length
  const needsRefinement = backlogItems.filter((item: any) => !item.description || item.description.length < 50).length

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Hero Section: Sprint Health - Full Width */}
      <SprintHealthCard
        projectId={data.project.id}
        sprint={data.sprintProgress ? {
          ...data.sprintProgress,
          todoIssues: data.sprintProgress.totalIssues - data.sprintProgress.completedIssues - data.sprintProgress.inProgressIssues,
        } : null}
        velocityTrend={velocityTrend as 'up' | 'down' | 'stable'}
        avgVelocity={avgVelocity}
      />

      {/* Key Metrics Row: Work Progress & Upcoming Deadlines */}
      <div className="grid gap-6 md:grid-cols-2">
        <WorkProgressCard
          projectId={data.project.id}
          totalIssues={data.issueStats.total}
          completedIssues={data.issueStats.byStatus.DONE || 0}
          inProgressIssues={(data.issueStats.byStatus.IN_PROGRESS || 0) + (data.issueStats.byStatus.IN_REVIEW || 0)}
          todoIssues={data.issueStats.byStatus.TODO || 0}
          overdueIssues={data.issueStats.overdue}
          byPriority={data.issueStats.byPriority}
        />
        <UpcomingDeadlinesCard
          projectId={data.project.id}
          deadlines={deadlines}
        />
      </div>

      {/* Insights Row: Velocity, Board, Backlog */}
      <div className="grid gap-6 md:grid-cols-3">
        <VelocityChartCard
          projectId={data.project.id}
          velocityData={velocityData.slice(-6)}
          averageVelocity={avgVelocity}
          trend={velocityTrend as 'up' | 'down' | 'stable'}
        />
        <BoardPreviewCard
          projectId={data.project.id}
          snapshot={data.boardSnapshot}
        />
        <BacklogHealthCard
          projectId={data.project.id}
          totalBacklogItems={data.backlog.totalCount}
          readyForSprint={readyForSprint}
          needsRefinement={needsRefinement}
          avgAge={data.backlog.avgAgeDays}
          topItems={backlogItems.slice(0, 4).map((item: any) => ({
            id: item.id,
            title: item.title,
            priority: item.priority || 'Medium',
            isReady: !!(item.description && item.description.length >= 50),
          }))}
        />
      </div>

      {/* AI Insights Section - Collapsible */}
      <AIProjectDashboardCard
        projectId={data.project.id}
        projectKey={data.project.key}
        projectName={data.project.name}
      />

      {/* Advanced AI Features - Collapsible */}
      <AIFeaturesCard projectId={data.project.id} />

      {/* Secondary Data: Activity Feed */}
      <ActivityFeedCard
        projectId={data.project.id}
        projectKey={data.project.key}
        activities={data.recentActivity}
      />
    </div>
  )
}

export default DashboardClient
