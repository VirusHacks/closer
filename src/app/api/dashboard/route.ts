import { auth, clerkClient } from '@clerk/nextjs/server'
import { decodeEntities } from '@/lib/workflow/live-steps'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { google } from 'googleapis'
import { Client } from '@notionhq/client'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

// Helper to get Google OAuth client
async function getGoogleOAuthClient(userId: string) {
  const client = await clerkClient()
  const user = await client.users.getUser(userId)
  const googleAccessToken = user.privateMetadata?.googleAccessToken as string | undefined
  const googleRefreshToken = user.privateMetadata?.googleRefreshToken as string | undefined

  if (!googleAccessToken) {
    return null
  }

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )

  oauth2Client.setCredentials({
    access_token: googleAccessToken,
    refresh_token: googleRefreshToken,
  })

  // Handle token refresh
  oauth2Client.on('tokens', async (tokens) => {
    if (tokens.access_token) {
      try {
        await client.users.updateUser(userId, {
          privateMetadata: {
            ...user.privateMetadata,
            googleAccessToken: tokens.access_token,
          },
        })
      } catch (e) {
        console.error('Failed to update refreshed token:', e)
      }
    }
  })

  return oauth2Client
}

// Fetch Gmail unread emails
async function fetchGmailUnread(userId: string) {
  try {
    const oauth2Client = await getGoogleOAuthClient(userId)
    if (!oauth2Client) {
      return { success: false, error: 'Google not connected', data: null }
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })
    
    const response = await gmail.users.messages.list({
      userId: 'me',
      q: 'is:unread',
      maxResults: 10,
    })

    const messages = response.data.messages || []
    
    if (messages.length === 0) {
      return { success: true, data: { emails: [], unreadCount: 0 } }
    }

    // Fetch full message details
    const fullMessages = await Promise.all(
      messages.slice(0, 5).map(async (msg) => {
        try {
          const full = await gmail.users.messages.get({
            userId: 'me',
            id: msg.id!,
            format: 'full',
          })

          const headers = full.data.payload?.headers || []
          const getHeader = (name: string) =>
            headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || ''

          return {
            id: full.data.id,
            threadId: full.data.threadId,
            subject: getHeader('Subject'),
            from: getHeader('From'),
            snippet: decodeEntities(full.data.snippet || ''),
            date: new Date(parseInt(full.data.internalDate || '0')).toISOString(),
            isUnread: full.data.labelIds?.includes('UNREAD') || false,
          }
        } catch (error) {
          console.error('Error fetching email details:', error)
          return null
        }
      })
    )

    const validMessages = fullMessages.filter(Boolean)
    
    return {
      success: true,
      data: {
        emails: validMessages,
        unreadCount: messages.length,
      },
    }
  } catch (error: any) {
    console.error('Gmail fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch emails',
      data: null,
    }
  }
}

// Fetch Calendar events
async function fetchCalendarEvents(userId: string) {
  try {
    const oauth2Client = await getGoogleOAuthClient(userId)
    if (!oauth2Client) {
      return { success: false, error: 'Google not connected', data: null }
    }

    const calendar = google.calendar({ version: 'v3', auth: oauth2Client })
    
    const now = new Date()
    const today = new Date(now)
    today.setHours(0, 0, 0, 0)
    
    // Fetch events from 30 days ago to 60 days in the future for calendar view
    const timeMin = new Date(today)
    timeMin.setDate(timeMin.getDate() - 30)
    
    const timeMax = new Date(today)
    timeMax.setDate(timeMax.getDate() + 60)
    timeMax.setHours(23, 59, 59, 999)

    const response = await calendar.events.list({
      calendarId: 'primary',
      timeMin: timeMin.toISOString(),
      timeMax: timeMax.toISOString(),
      maxResults: 250, // Increased to get more events for calendar view
      singleEvents: true,
      orderBy: 'startTime',
    })

    const allEvents = (response.data.items || [])
      .filter((event) => event.start) // Filter out events without start time
      .map((event) => ({
        id: event.id,
        summary: event.summary || 'No Title',
        description: event.description || '',
        start: event.start?.dateTime || event.start?.date || '',
        end: event.end?.dateTime || event.end?.date || '',
        location: event.location || '',
        htmlLink: event.htmlLink || '',
        attendees: event.attendees?.map((a) => ({
          email: a.email,
          displayName: a.displayName,
        })) || [],
        isAllDay: !event.start?.dateTime,
      }))

    // Count today's events
    const todayEvents = allEvents.filter((event) => {
      if (!event.start) return false
      const eventStart = new Date(event.start)
      return eventStart >= today && eventStart < new Date(today.getTime() + 24 * 60 * 60 * 1000)
    })

    return {
      success: true,
      data: {
        events: allEvents,
        todayCount: todayEvents.length,
      },
    }
  } catch (error: any) {
    console.error('Calendar fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch calendar events',
      data: null,
    }
  }
}

// Fetch Google Drive files
async function fetchDriveFiles(userId: string) {
  try {
    const oauth2Client = await getGoogleOAuthClient(userId)
    if (!oauth2Client) {
      return { success: false, error: 'Google not connected', data: null }
    }

    const drive = google.drive({ version: 'v3', auth: oauth2Client })
    
    const response = await drive.files.list({
      pageSize: 10,
      fields: 'files(id, name, mimeType, iconLink, webViewLink, createdTime, modifiedTime, size)',
      orderBy: 'modifiedTime desc',
    })

    const files = (response.data.files || []).map((file) => ({
      id: file.id,
      name: file.name || 'Untitled',
      mimeType: file.mimeType || '',
      iconLink: file.iconLink || '',
      webViewLink: file.webViewLink || '',
      createdTime: file.createdTime || '',
      modifiedTime: file.modifiedTime || '',
      size: file.size || '0',
    }))

    return {
      success: true,
      data: {
        files,
        totalCount: files.length,
      },
    }
  } catch (error: any) {
    console.error('Drive fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch Drive files',
      data: null,
    }
  }
}

// Fetch Notion pages
async function fetchNotionPages(userId: string) {
  try {
    const notion = await db.notion.findFirst({
      where: { userId },
      select: { accessToken: true, databaseId: true },
    })

    if (!notion || !notion.accessToken) {
      return { success: false, error: 'Notion not connected', data: null }
    }

    const notionClient = new Client({ auth: notion.accessToken })

    // Search for recent pages
    const response = await notionClient.search({
      sort: {
        direction: 'descending',
        timestamp: 'last_edited_time',
      },
      page_size: 10,
    })

    const pages = response.results
      .filter((page: any) => page.object === 'page')
      .slice(0, 5)
      .map((page: any) => ({
        id: page.id,
        title: page.properties?.title?.title?.[0]?.plain_text || 'Untitled',
        url: page.url,
        lastEditedTime: page.last_edited_time,
        createdTime: page.created_time,
      }))

    return {
      success: true,
      data: {
        pages,
        totalCount: response.results.length,
      },
    }
  } catch (error: any) {
    console.error('Notion fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch Notion pages',
      data: null,
    }
  }
}

// Fetch workflows
async function fetchWorkflows(userId: string) {
  try {
    const workflows = await db.workflows.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        description: true,
        publish: true,
        createdAt: true,
        updatedAt: true,
        lastRunAt: true,
        totalRuns: true,
        successfulRuns: true,
      },
      take: 10,
      orderBy: { updatedAt: 'desc' },
    })

    return {
      success: true,
      data: {
        workflows,
        totalCount: workflows.length,
        activeCount: workflows.filter((w) => w.publish).length,
      },
    }
  } catch (error: any) {
    console.error('Workflows fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch workflows',
      data: null,
    }
  }
}

// Fetch user's assigned tasks
async function fetchMyTasks(userId: string) {
  try {
    const tasks = await db.issue.findMany({
      where: {
        assigneeId: userId,
        isArchived: false,
      },
      select: {
        id: true,
        number: true,
        title: true,
        type: true,
        status: true,
        priority: true,
        dueDate: true,
        project: {
          select: {
            id: true,
            name: true,
            key: true,
          },
        },
      },
      orderBy: [
        { dueDate: 'asc' },
        { priority: 'desc' },
      ],
      take: 20,
    })

    // Count by status
    const overdueTasks = tasks.filter(
      (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'DONE'
    ).length

    const dueTodayTasks = tasks.filter((t) => {
      if (!t.dueDate || t.status === 'DONE') return false
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const tomorrow = new Date(today)
      tomorrow.setDate(tomorrow.getDate() + 1)
      const dueDate = new Date(t.dueDate)
      return dueDate >= today && dueDate < tomorrow
    }).length

    return {
      success: true,
      data: {
        tasks,
        overdueTasks,
        dueTodayTasks,
        inProgressTasks: tasks.filter((t) => t.status === 'IN_PROGRESS').length,
        inReviewTasks: tasks.filter((t) => t.status === 'IN_REVIEW').length,
      },
    }
  } catch (error: any) {
    console.error('Tasks fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch tasks',
      data: null,
    }
  }
}

// Fetch project health data
async function fetchProjectHealth(userId: string) {
  try {
    // Get projects where user is owner or member
    const projects = await db.project.findMany({
      where: {
        OR: [
          { ownerId: userId },
          { members: { some: { userId } } },
        ],
        isArchived: false,
      },
      select: {
        id: true,
        name: true,
        key: true,
        sprints: {
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            name: true,
            startDate: true,
            endDate: true,
            status: true,
          },
          take: 1,
        },
        issues: {
          where: { isArchived: false },
          select: {
            id: true,
            status: true,
            priority: true,
          },
        },
        deliveryPredictions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            confidence: true,
            p50Date: true,
          },
        },
      },
      take: 10,
    })

    const projectsWithHealth = projects.map((project) => {
      const issues = project.issues
      const totalIssues = issues.length
      const doneIssues = issues.filter((i) => i.status === 'DONE').length
      const inProgressIssues = issues.filter((i) => i.status === 'IN_PROGRESS').length
      const blockers = issues.filter((i) => i.priority === 'CRITICAL' && i.status !== 'DONE').length

      // Determine health status
      let healthStatus: 'ON_TRACK' | 'AT_RISK' | 'BEHIND' = 'ON_TRACK'
      const completionRate = totalIssues > 0 ? doneIssues / totalIssues : 0

      if (blockers > 2 || completionRate < 0.3) {
        healthStatus = 'BEHIND'
      } else if (blockers > 0 || completionRate < 0.5) {
        healthStatus = 'AT_RISK'
      }

      // Get current sprint if exists
      const currentSprint = project.sprints[0]
      let sprintData = null
      
      if (currentSprint) {
        const sprintIssues = issues // In a real app, filter by sprintId
        const completedPoints = sprintIssues.filter((i) => i.status === 'DONE').length
        const totalPoints = sprintIssues.length

        sprintData = {
          id: currentSprint.id,
          name: currentSprint.name,
          startDate: currentSprint.startDate?.toISOString() || new Date().toISOString(),
          endDate: currentSprint.endDate?.toISOString() || new Date().toISOString(),
          status: currentSprint.status,
          completedPoints,
          totalPoints,
        }
      }

      return {
        id: project.id,
        name: project.name,
        key: project.key,
        currentSprint: sprintData,
        healthStatus,
        blockersCount: blockers,
        deliveryConfidence: project.deliveryPredictions[0]?.confidence === 'HIGH' ? 85 :
                           project.deliveryPredictions[0]?.confidence === 'MEDIUM' ? 65 : 45,
        issueStats: {
          total: totalIssues,
          done: doneIssues,
          inProgress: inProgressIssues,
        },
      }
    })

    return {
      success: true,
      data: {
        projects: projectsWithHealth,
      },
    }
  } catch (error: any) {
    console.error('Project health fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch project health',
      data: null,
    }
  }
}

// Fetch AI recommendations
async function fetchRecommendations(userId: string) {
  try {
    // Get user's projects
    const userProjects = await db.project.findMany({
      where: {
        OR: [
          { ownerId: userId },
          { members: { some: { userId } } },
        ],
      },
      select: { id: true, name: true },
    })

    const projectIds = userProjects.map((p) => p.id)

    if (projectIds.length === 0) {
      return {
        success: true,
        data: {
          recommendations: [],
          atRiskCommitments: [],
        },
      }
    }

    // Fetch recommendations for user's projects
    const recommendations = await db.recommendation.findMany({
      where: {
        snapshot: {
          projectId: { in: projectIds },
        },
        status: 'PENDING',
      },
      select: {
        id: true,
        type: true,
        title: true,
        description: true,
        status: true,
        deliveryProbabilityChange: true,
        costImpactPercent: true,
        burnoutRiskChange: true,
        snapshot: {
          select: {
            project: {
              select: { name: true },
            },
          },
        },
      },
      orderBy: [
        { deliveryProbabilityChange: 'desc' },
      ],
      take: 10,
    })

    // Fetch at-risk commitments
    const atRiskCommitments = await db.deliveryCommitment.findMany({
      where: {
        projectId: { in: projectIds },
        status: { in: ['AT_RISK', 'DELAYED'] },
      },
      select: {
        id: true,
        committedDate: true,
        status: true,
        riskLevel: true,
        revenueImpact: true,
        project: {
          select: { name: true },
        },
      },
      take: 5,
    })

    const formattedRecommendations = recommendations.map((rec) => ({
      id: rec.id,
      type: rec.type,
      title: rec.title || '',
      description: rec.description || '',
      status: rec.status,
      deliveryProbabilityChange: rec.deliveryProbabilityChange,
      costImpactPercent: rec.costImpactPercent,
      burnoutRiskChange: rec.burnoutRiskChange,
      projectName: rec.snapshot.project.name,
    }))

    const formattedCommitments = atRiskCommitments.map((comm) => ({
      id: comm.id,
      projectName: comm.project.name,
      dueDate: comm.committedDate.toISOString(),
      status: comm.status,
      riskLevel: comm.riskLevel,
      revenueImpact: comm.revenueImpact,
    }))

    return {
      success: true,
      data: {
        recommendations: formattedRecommendations,
        atRiskCommitments: formattedCommitments,
      },
    }
  } catch (error: any) {
    console.error('Recommendations fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch recommendations',
      data: null,
    }
  }
}

// Fetch integration connection status
async function fetchIntegrationStatus(userId: string) {
  try {
    // Check Google OAuth (covers Gmail, Calendar, Drive)
    const client = await clerkClient()
    const user = await client.users.getUser(userId)
    const googleAccessToken = user.privateMetadata?.googleAccessToken as string | undefined
    const hasGoogle = !!googleAccessToken

    // Check Notion connection
    const notion = await db.notion.findFirst({
      where: { userId },
      select: { accessToken: true },
    })
    const hasNotion = !!notion?.accessToken

    // Check Slack connection
    const slack = await db.slack.findFirst({
      where: { userId },
      select: { slackAccessToken: true },
    })
    const hasSlack = !!slack?.slackAccessToken

    // Check Discord connection
    const discord = await db.discordWebhook.findFirst({
      where: { userId },
      select: { url: true },
    })
    const hasDiscord = !!discord?.url

    return {
      success: true,
      data: {
        google: hasGoogle,
        gmail: hasGoogle, // Gmail requires Google OAuth
        calendar: hasGoogle, // Calendar requires Google OAuth
        drive: hasGoogle, // Drive requires Google OAuth
        notion: hasNotion,
        slack: hasSlack,
        discord: hasDiscord,
      },
    }
  } catch (error: any) {
    console.error('Integration status fetch error:', error)
    return {
      success: false,
      error: error.message || 'Failed to fetch integration status',
      data: null,
    }
  }
}

// Main dashboard API route
export async function GET(request: NextRequest) {
  try {
    const { userId } = auth()
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Fetch all data in parallel
    const [
      gmailData,
      calendarData,
      driveData,
      notionData,
      workflowsData,
      tasksData,
      projectsData,
      recommendationsData,
      integrationsData,
    ] = await Promise.all([
      fetchGmailUnread(userId),
      fetchCalendarEvents(userId),
      fetchDriveFiles(userId),
      fetchNotionPages(userId),
      fetchWorkflows(userId),
      fetchMyTasks(userId),
      fetchProjectHealth(userId),
      fetchRecommendations(userId),
      fetchIntegrationStatus(userId),
    ])

    // Calculate stats
    const stats = {
      unreadEmails: gmailData.success ? gmailData.data?.unreadCount || 0 : 0,
      todayEvents: calendarData.success ? calendarData.data?.todayCount || 0 : 0,
      recentFiles: driveData.success ? driveData.data?.totalCount || 0 : 0,
      notionPages: notionData.success ? notionData.data?.totalCount || 0 : 0,
      totalWorkflows: workflowsData.success ? workflowsData.data?.totalCount || 0 : 0,
      activeWorkflows: workflowsData.success ? workflowsData.data?.activeCount || 0 : 0,
      myTasks: tasksData.success ? tasksData.data?.tasks.length || 0 : 0,
      overdueTasks: tasksData.success ? tasksData.data?.overdueTasks || 0 : 0,
      activeProjects: projectsData.success ? projectsData.data?.projects.length || 0 : 0,
      pendingRecommendations: recommendationsData.success ? 
        (recommendationsData.data?.recommendations.length || 0) +
        (recommendationsData.data?.atRiskCommitments.length || 0) : 0,
    }

    return NextResponse.json({
      success: true,
      data: {
        stats,
        gmail: gmailData,
        calendar: calendarData,
        drive: driveData,
        notion: notionData,
        workflows: workflowsData,
        tasks: tasksData,
        projects: projectsData,
        recommendations: recommendationsData,
        integrations: integrationsData,
      },
    })
  } catch (error: any) {
    console.error('Dashboard API error:', error)
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to fetch dashboard data',
      },
      { status: 500 }
    )
  }
}

