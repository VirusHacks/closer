'use server'

import { db } from '@/lib/db'
import { AccessError, requireProjectAccess } from '@/lib/auth/project-access'

/**
 * Get all issues in a project (for developer board view).
 * Returns all non-archived issues so the dev can see overall project progress.
 */
export const getAllProjectIssuesForDev = async (projectId: string) => {
  try {
    await requireProjectAccess(projectId)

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
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_ALL_PROJECT_ISSUES_FOR_DEV]', error)
    return { error: 'Failed to fetch project issues', data: null }
  }
}

/**
 * Get all issues assigned to the current user in a project
 */
export const getMyAssignedIssues = async (projectId: string) => {
  try {
    const { userId } = await requireProjectAccess(projectId)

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
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_MY_ASSIGNED_ISSUES]', error)
    return { error: 'Failed to fetch assigned issues', data: null }
  }
}

/**
 * Get a single issue with full details for the developer view
 */
export const getIssueDetails = async (issueId: string) => {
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

    await requireProjectAccess(issue.projectId)

    return { data: issue, error: null }
  } catch (error) {
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_ISSUE_DETAILS]', error)
    return { error: 'Failed to fetch issue details', data: null }
  }
}

/**
 * Get developer stats for the project
 */
export const getDevStats = async (projectId: string) => {
  try {
    const { userId } = await requireProjectAccess(projectId)

    const [total, todo, inProgress, inReview, done, critical, high] = await Promise.all([
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, status: 'TODO' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, status: 'IN_PROGRESS' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, status: 'IN_REVIEW' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, status: 'DONE' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, priority: 'CRITICAL' } }),
      db.issue.count({ where: { projectId, assigneeId: userId, isArchived: false, priority: 'HIGH' } }),
    ])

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
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_DEV_STATS]', error)
    return { error: 'Failed to fetch stats', data: null }
  }
}

/**
 * Get issues that were recently updated (last N minutes)
 */
export const getRecentlyUpdatedIssues = async (
  projectId: string,
  sinceMinutes: number = 5
) => {
  try {
    await requireProjectAccess(projectId)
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
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_RECENTLY_UPDATED_ISSUES]', error)
    return { error: 'Failed to fetch recently updated issues', data: null }
  }
}

/**
 * Get items needing immediate attention
 */
export const getAttentionItems = async (projectId: string) => {
  try {
    const { userId } = await requireProjectAccess(projectId)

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
        failingBuilds: 0,
      },
      error: null,
    }
  } catch (error) {
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_ATTENTION_ITEMS]', error)
    return { error: 'Failed to fetch attention items', data: null }
  }
}

/**
 * Get my open pull requests from GitHub, matched strictly to the user's connected GitHub account
 */
export const getMyPullRequests = async (projectId: string) => {
  try {
    const { userId } = await requireProjectAccess(projectId)
    const { getProjectPullRequests } = await import('@/app/(main)/(pages)/projects/_actions/project-github-actions')

    const githubConn = await db.gitHub.findFirst({
      where: { userId },
      select: { username: true },
    })

    if (!githubConn?.username) {
      return { data: { draft: [], inReview: [], approved: [] }, error: null }
    }

    const prsResult = await getProjectPullRequests(projectId, { state: 'open', perPage: 30 })

    if (prsResult.error || !prsResult.data) {
      return { data: { draft: [], inReview: [], approved: [] }, error: null }
    }

    const login = githubConn.username.toLowerCase()
    const allPRs = prsResult.data as any[]
    const myPRs = allPRs.filter((pr) => pr.user?.login?.toLowerCase() === login)

    return {
      data: {
        draft: myPRs.filter((pr) => pr.draft),
        inReview: myPRs.filter((pr) => !pr.draft && !pr.merged_at),
        approved: myPRs.filter((pr) => pr.merged_at),
      },
      error: null,
    }
  } catch (error) {
    if (error instanceof AccessError) {
      return { error: error.message, data: null }
    }
    console.error('[GET_MY_PULL_REQUESTS]', error)
    return { data: { draft: [], inReview: [], approved: [] }, error: null }
  }
}
