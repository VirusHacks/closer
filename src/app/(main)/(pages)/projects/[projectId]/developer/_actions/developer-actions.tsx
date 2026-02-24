'use server'

import { db } from '@/lib/db'
import { auth } from '@clerk/nextjs/server'

/**
 * Get the current user's Clerk ID
 */
const getCurrentUserId = async () => {
  const { userId } = await auth()
  return userId
}

/**
 * Get all issues in a project (for developer board view).
 * Returns all non-archived issues so the dev can see overall project progress.
 */
export const getAllProjectIssuesForDev = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    const issues = await db.issue.findMany({
      where: {
        projectId,
        isArchived: false,
      },
      include: {
        assignee: {
          select: {
            clerkId: true,
            name: true,
            email: true,
            profileImage: true,
          },
        },
        reporter: {
          select: {
            clerkId: true,
            name: true,
            email: true,
            profileImage: true,
          },
        },
        parent: {
          select: {
            id: true,
            title: true,
            number: true,
            type: true,
          },
        },
        sprint: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
        _count: {
          select: { children: true },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { updatedAt: 'desc' },
      ],
    })

    return { data: issues, error: null }
  } catch (error) {
    console.error('[GET_ALL_PROJECT_ISSUES_FOR_DEV]', error)
    return { error: 'Failed to fetch project issues', data: null }
  }
}

/**
 * Get all issues assigned to the current user in a project
 */
export const getMyAssignedIssues = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    const issues = await db.issue.findMany({
      where: {
        projectId,
        assigneeId: userId,
        isArchived: false,
      },
      include: {
        assignee: {
          select: {
            clerkId: true,
            name: true,
            email: true,
            profileImage: true,
          },
        },
        reporter: {
          select: {
            clerkId: true,
            name: true,
            email: true,
            profileImage: true,
          },
        },
        parent: {
          select: {
            id: true,
            title: true,
            number: true,
            type: true,
          },
        },
        sprint: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
        _count: {
          select: { children: true },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { updatedAt: 'desc' },
      ],
    })

    return { data: issues, error: null }
  } catch (error) {
    console.error('[GET_MY_ASSIGNED_ISSUES]', error)
    return { error: 'Failed to fetch assigned issues', data: null }
  }
}

/**
 * Get a single issue with full details for the developer view
 */
export const getIssueDetails = async (issueId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    const issue = await db.issue.findUnique({
      where: { id: issueId },
      include: {
        assignee: {
          select: {
            clerkId: true,
            name: true,
            email: true,
            profileImage: true,
          },
        },
        reporter: {
          select: {
            clerkId: true,
            name: true,
            email: true,
            profileImage: true,
          },
        },
        parent: {
          select: {
            id: true,
            title: true,
            number: true,
            type: true,
          },
        },
        children: {
          where: { isArchived: false },
          select: {
            id: true,
            title: true,
            number: true,
            type: true,
            status: true,
            priority: true,
          },
          orderBy: { number: 'asc' },
        },
        sprint: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
        project: {
          select: {
            id: true,
            key: true,
            name: true,
            setup: {
              select: {
                techStack: true,
                vision: true,
              },
            },
          },
        },
      },
    })

    if (!issue) {
      return { error: 'Issue not found', data: null }
    }

    return { data: issue, error: null }
  } catch (error) {
    console.error('[GET_ISSUE_DETAILS]', error)
    return { error: 'Failed to fetch issue details', data: null }
  }
}

/**
 * Get developer stats for the project
 */
export const getDevStats = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    const [total, todo, inProgress, inReview, done, critical, high] = await Promise.all([
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, status: 'TODO' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, status: 'IN_PROGRESS' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, status: 'IN_REVIEW' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, status: 'DONE' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, priority: 'CRITICAL' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, priority: 'HIGH' } }),
    ])

    // Get active sprint info
    const activeSprint = await db.sprint.findFirst({
      where: { projectId, status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        endDate: true,
        _count: {
          select: {
            issues: {
              where: { assigneeId: userId, isArchived: false },
            },
          },
        },
      },
    })

    return {
      data: {
        total,
        todo,
        inProgress,
        inReview,
        done,
        critical,
        high,
        completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
        activeSprint: activeSprint
          ? {
              id: activeSprint.id,
              name: activeSprint.name,
              endDate: activeSprint.endDate?.toISOString() || null,
              myIssueCount: activeSprint._count.issues,
            }
          : null,
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_DEV_STATS]', error)
    return { error: 'Failed to fetch stats', data: null }
  }
}

/**
 * Get issues that were recently updated (last N minutes) — used to detect
 * AI-powered auto-status-updates triggered by GitHub commits.
 * Returns issues whose status changed recently so the developer dashboard
 * can display a notification banner.
 */
export const getRecentlyUpdatedIssues = async (
  projectId: string,
  sinceMinutes: number = 5
) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    const since = new Date(Date.now() - sinceMinutes * 60 * 1000)

    const issues = await db.issue.findMany({
      where: {
        projectId,
        isArchived: false,
        updatedAt: { gte: since },
      },
      select: {
        id: true,
        number: true,
        title: true,
        status: true,
        updatedAt: true,
        assignee: {
          select: { name: true, profileImage: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    })

    return { data: issues, error: null }
  } catch (error) {
    console.error('[GET_RECENTLY_UPDATED_ISSUES]', error)
    return { error: 'Failed to fetch recently updated issues', data: null }
  }
}

/**
 * Get developer velocity metrics and trends
 */
export const getDeveloperVelocity = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    // Get last 8 weeks of velocity snapshots
    const eightWeeksAgo = new Date()
    eightWeeksAgo.setDate(eightWeeksAgo.getDate() - 56)

    const snapshots = await db.velocitySnapshot.findMany({
      where: {
        projectId,
        weekStart: { gte: eightWeeksAgo },
      },
      orderBy: { weekStart: 'asc' },
      take: 8,
    })

    // Get developer's issues completed in last 8 weeks
    const issuesCompleted = await db.issue.findMany({
      where: {
        projectId,
        assigneeId: userId,
        status: 'DONE',
        updatedAt: { gte: eightWeeksAgo },
      },
      select: {
        id: true,
        updatedAt: true,
        type: true,
      },
    })

    // Calculate developer's personal velocity by week
    const weeklyData = snapshots.map(snapshot => {
      const weekIssues = issuesCompleted.filter(
        issue => issue.updatedAt >= snapshot.weekStart && issue.updatedAt <= snapshot.weekEnd
      )
      return {
        weekStart: snapshot.weekStart.toISOString(),
        weekEnd: snapshot.weekEnd.toISOString(),
        tasksCompleted: weekIssues.length,
        teamAvg: snapshot.tasksCompleted / (snapshot.teamSize || 1),
      }
    })

    // Calculate trend
    const recentWeeks = weeklyData.slice(-4)
    const earlierWeeks = weeklyData.slice(0, 4)
    const recentAvg = recentWeeks.reduce((sum, w) => sum + w.tasksCompleted, 0) / (recentWeeks.length || 1)
    const earlierAvg = earlierWeeks.reduce((sum, w) => sum + w.tasksCompleted, 0) / (earlierWeeks.length || 1)
    const trendPercentage = earlierAvg > 0 ? ((recentAvg - earlierAvg) / earlierAvg) * 100 : 0

    // Get current sprint stats
    const activeSprint = await db.sprint.findFirst({
      where: { projectId, status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        endDate: true,
        _count: {
          select: {
            issues: {
              where: { assigneeId: userId, status: 'DONE' },
            },
          },
        },
      },
    })

    return {
      data: {
        weeklyData,
        currentSprintCompleted: activeSprint?._count.issues || 0,
        trendPercentage: Math.round(trendPercentage),
        averageTasksPerWeek: Math.round(recentAvg * 10) / 10,
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_DEVELOPER_VELOCITY]', error)
    return { error: 'Failed to fetch velocity data', data: null }
  }
}

/**
 * Get code quality metrics from GitHub PRs
 */
export const getMyCodeQualityMetrics = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    // Import GitHub PR functions
    const { getProjectPullRequests } = await import('@/app/(main)/(pages)/projects/_actions/project-github-actions')
    
    // Get user's GitHub username
    const user = await db.user.findUnique({
      where: { clerkId: userId },
      select: { email: true, name: true },
    })

    // Fetch recent PRs (last 30)
    const prsResult = await getProjectPullRequests(projectId, { state: 'all', perPage: 50 })
    
    if (prsResult.error || !prsResult.data) {
      return { data: { prsOpened: 0, approvalRate: 0, avgTimeToMerge: 0, reviewScore: 0 }, error: null }
    }

    const allPRs = prsResult.data as any[]
    
    // Filter user's PRs (match by email or username)
    const myPRs = allPRs.filter(pr => 
      pr.user?.email === user?.email || 
      pr.user?.login?.toLowerCase().includes(user?.name?.toLowerCase() || '')
    )

    const mergedPRs = myPRs.filter(pr => pr.merged_at)
    const approvalRate = myPRs.length > 0 ? (mergedPRs.length / myPRs.length) * 100 : 0

    // Calculate average time to merge (in hours)
    const mergeTimes = mergedPRs
      .filter(pr => pr.created_at && pr.merged_at)
      .map(pr => {
        const created = new Date(pr.created_at)
        const merged = new Date(pr.merged_at)
        return (merged.getTime() - created.getTime()) / (1000 * 60 * 60) // hours
      })
    
    const avgTimeToMerge = mergeTimes.length > 0 
      ? mergeTimes.reduce((a, b) => a + b, 0) / mergeTimes.length 
      : 0

    // Calculate review score (simple metric: 100 - avg hours to merge, capped)
    const reviewScore = Math.max(0, Math.min(100, 100 - (avgTimeToMerge / 2)))

    return {
      data: {
        prsOpened: myPRs.length,
        approvalRate: Math.round(approvalRate),
        avgTimeToMerge: Math.round(avgTimeToMerge * 10) / 10,
        reviewScore: Math.round(reviewScore),
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_CODE_QUALITY_METRICS]', error)
    return { data: { prsOpened: 0, approvalRate: 0, avgTimeToMerge: 0, reviewScore: 0 }, error: null }
  }
}

/**
 * Analyze focus time patterns based on issue update timestamps
 */
export const getFocusTimeAnalysis = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    // Get last 2 weeks of issue updates by the user
    const twoWeeksAgo = new Date()
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14)

    const recentIssues = await db.issue.findMany({
      where: {
        projectId,
        assigneeId: userId,
        updatedAt: { gte: twoWeeksAgo },
      },
      select: {
        id: true,
        updatedAt: true,
        createdAt: true,
      },
      orderBy: { updatedAt: 'asc' },
    })

    // Group updates by hour to find productive hours
    const hourCounts: { [hour: number]: number } = {}
    recentIssues.forEach(issue => {
      const hour = issue.updatedAt.getHours()
      hourCounts[hour] = (hourCounts[hour] || 0) + 1
    })

    // Find most productive hour
    const mostProductiveHourEntry = Object.entries(hourCounts)
      .sort(([, a], [, b]) => b - a)[0]
    const mostProductiveHour = mostProductiveHourEntry ? parseInt(mostProductiveHourEntry[0]) : 9

    // Calculate context switches (issues worked on per day)
    const dailySwitches: { [date: string]: Set<string> } = {}
    recentIssues.forEach(issue => {
      const date = issue.updatedAt.toISOString().split('T')[0]
      if (!dailySwitches[date]) dailySwitches[date] = new Set()
      dailySwitches[date].add(issue.id)
    })

    const avgContextSwitches = Object.values(dailySwitches).length > 0
      ? Object.values(dailySwitches).reduce((sum, set) => sum + set.size, 0) / Object.keys(dailySwitches).length
      : 0

    // Estimate deep work hours (assuming 8 hour workday, 5 days a week)
    const workingDays = Math.min(10, Object.keys(dailySwitches).length)
    const deepWorkHours = workingDays * 8 * 0.6 // Assume 60% is deep work

    return {
      data: {
        deepWorkHoursThisWeek: Math.round(deepWorkHours),
        avgContextSwitchesPerDay: Math.round(avgContextSwitches * 10) / 10,
        mostProductiveHour,
        productivityHeatmap: hourCounts,
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_FOCUS_TIME_ANALYSIS]', error)
    return { error: 'Failed to analyze focus time', data: null }
  }
}

/**
 * Get blockers and items waiting on user
 */
export const getMyBlockers = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    // Get dependency chains for blocked tasks
    const chains = await db.dependencyChain.findMany({
      where: { projectId },
      orderBy: { riskScore: 'desc' },
      take: 10,
    })

    // Get my tasks that are part of dependency chains
    const myBlockedTasks = await db.issue.findMany({
      where: {
        projectId,
        assigneeId: userId,
        status: { in: ['TODO', 'IN_PROGRESS'] },
      },
      select: {
        id: true,
        number: true,
        title: true,
        status: true,
        updatedAt: true,
      },
    })

    // Calculate days in current status
    const blockedWithDays = myBlockedTasks.map(task => {
      const daysInStatus = Math.floor(
        (Date.now() - task.updatedAt.getTime()) / (1000 * 60 * 60 * 24)
      )
      return {
        ...task,
        daysStuck: daysInStatus,
      }
    })

    // Get PRs awaiting my review (from GitHub)
    // This would require GitHub API integration
    const awaitingMyReview: any[] = []

    return {
      data: {
        blockedTasks: blockedWithDays,
        dependencyChains: chains.map(c => ({
          rootIssueId: c.rootIssueId,
          rootIssueTitle: c.rootIssueTitle,
          chainLength: c.chainLength,
          riskScore: c.riskScore,
        })),
        awaitingMyReview: awaitingMyReview.length,
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_MY_BLOCKERS]', error)
    return { error: 'Failed to fetch blockers', data: null }
  }
}

/**
 * Get items needing immediate attention
 */
export const getAttentionItems = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    // Get high-priority unassigned issues
    const unassignedHighPriority = await db.issue.findMany({
      where: {
        projectId,
        assigneeId: null,
        priority: { in: ['CRITICAL', 'HIGH'] },
        isArchived: false,
        status: { not: 'DONE' },
      },
      select: {
        id: true,
        number: true,
        title: true,
        priority: true,
      },
      take: 5,
    })

    // Get overdue tasks (past sprint end date)
    const activeSprint = await db.sprint.findFirst({
      where: { projectId, status: 'ACTIVE' },
      select: { endDate: true },
    })

    const overdueCount = activeSprint?.endDate && activeSprint.endDate < new Date()
      ? await db.issue.count({
          where: {
            projectId,
            assigneeId: userId,
            status: { not: 'DONE' },
          },
        })
      : 0

    // Agent messages/notifications
    const agentMessages = await db.agentMessage.findMany({
      where: {
        projectId,
        toAgentId: userId,
        status: 'PENDING',
      },
      take: 5,
      orderBy: { createdAt: 'desc' },
    })

    return {
      data: {
        highPriorityUnassigned: unassignedHighPriority,
        overdueCount,
        agentNotifications: agentMessages.length,
        failingBuilds: 0, // Would come from GitHub Actions API
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_ATTENTION_ITEMS]', error)
    return { error: 'Failed to fetch attention items', data: null }
  }
}

/**
 * Get my pull requests from GitHub
 */
export const getMyPullRequests = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    const { getProjectPullRequests } = await import('@/app/(main)/(pages)/projects/_actions/project-github-actions')
    
    const user = await db.user.findUnique({
      where: { clerkId: userId },
      select: { email: true, name: true },
    })

    const prsResult = await getProjectPullRequests(projectId, { state: 'open', perPage: 30 })
    
    if (prsResult.error || !prsResult.data) {
      return { data: { draft: [], inReview: [], approved: [] }, error: null }
    }

    const allPRs = prsResult.data as any[]
    const myPRs = allPRs.filter(pr => 
      pr.user?.email === user?.email || 
      pr.user?.login?.toLowerCase().includes(user?.name?.toLowerCase() || '')
    )

    return {
      data: {
        draft: myPRs.filter(pr => pr.draft),
        inReview: myPRs.filter(pr => !pr.draft && !pr.merged_at),
        approved: myPRs.filter(pr => pr.merged_at),
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_MY_PULL_REQUESTS]', error)
    return { data: { draft: [], inReview: [], approved: [] }, error: null }
  }
}

/**
 * Get build and test statuses from GitHub Actions
 */
export const getBuildStatuses = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    // This would integrate with GitHub Actions API
    // For now, return mock data structure
    return {
      data: {
        lastBuildStatus: 'success', // success, failure, pending
        testPassRate: 95,
        flakyTestCount: 2,
        coverageTrend: [92, 93, 94, 95],
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_BUILD_STATUSES]', error)
    return { error: 'Failed to fetch build statuses', data: null }
  }
}

/**
 * Get deployment pipeline status
 */
export const getDeploymentStatus = async (projectId: string) => {
  const userId = await getCurrentUserId()
  if (!userId) {
    return { error: 'User not authenticated', data: null }
  }

  try {
    // This would integrate with GitHub Deployments API
    // For now, return mock data structure
    return {
      data: {
        staging: {
          status: 'deployed', // deployed, pending, failed
          timestamp: new Date().toISOString(),
          version: 'v2.1.0',
        },
        production: {
          status: 'deployed',
          timestamp: new Date(Date.now() - 86400000).toISOString(), // 1 day ago
          version: 'v2.0.5',
        },
        lastDeploymentByUser: {
          success: true,
          timestamp: new Date(Date.now() - 172800000).toISOString(), // 2 days ago
        },
      },
      error: null,
    }
  } catch (error) {
    console.error('[GET_DEPLOYMENT_STATUS]', error)
    return { error: 'Failed to fetch deployment status', data: null }
  }
}