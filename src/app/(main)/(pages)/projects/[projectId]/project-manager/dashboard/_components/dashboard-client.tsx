'use client'

import React from 'react'
import { DashboardData } from '../_actions/dashboard-actions'
import TeamOverviewCard from './team-overview-card'
import IssueStatsCard from './issue-stats-card'
import SprintCard from './sprint-card'
import BacklogPreviewCard from './backlog-preview-card'
import BoardPreviewCard from './board-preview-card'
import TimelinePreviewCard from './timeline-preview-card'
import ActivityFeedCard from './activity-feed-card'
import AIProjectDashboardCard from './ai-project-dashboard-card'
import AIFeaturesCard from './ai-features-card'

type Props = {
  data: DashboardData
}

const DashboardClient = ({ data }: Props) => {
  return (
    <div className="p-6 space-y-6">
      {/* Hero Section: Project Health */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Active Sprint - Most Important */}
        <SprintCard
          projectId={data.project.id}
          sprint={data.sprintProgress}
        />
        {/* Current Work Status */}
        <IssueStatsCard
          projectId={data.project.id}
          stats={data.issueStats}
        />
      </div>

      {/* Quick Overview Row */}
      <div className="grid gap-6 md:grid-cols-3">
        <BoardPreviewCard
          projectId={data.project.id}
          snapshot={data.boardSnapshot}
        />
        <TimelinePreviewCard
          projectId={data.project.id}
          projectKey={data.project.key}
          issues={data.timeline.upcomingIssues}
        />
        <TeamOverviewCard
          projectId={data.project.id}
          totalCount={data.team.totalCount}
          members={data.team.members}
        />
      </div>

      {/* AI Insights - Collapsed by default */}
      <AIProjectDashboardCard
        projectId={data.project.id}
        projectKey={data.project.key}
        projectName={data.project.name}
      />

      {/* Advanced Features Section - Collapsible */}
      <AIFeaturesCard projectId={data.project.id} />

      {/* Backlog Preview - Lower Priority */}
      <BacklogPreviewCard
        projectId={data.project.id}
        projectKey={data.project.key}
        totalCount={data.backlog.totalCount}
        issues={data.backlog.preview}
      />

      {/* Activity Feed - Bottom */}
      <ActivityFeedCard
        projectId={data.project.id}
        projectKey={data.project.key}
        activities={data.recentActivity}
      />
    </div>
  )
}

export default DashboardClient
