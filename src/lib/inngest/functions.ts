// ==========================================
// Inngest Functions — Agent Orchestration
// ==========================================
// These functions are triggered by events and handle
// the core agent thinking loop, message routing,
// and planning cycles.

import { inngest } from './client'
import { db } from '@/lib/db'
import { getAgent } from '@/lib/agents/factory'
import { buildAgentContext } from '@/lib/agents/context-builder'
import { processThinkResult, getProjectAgents, expireOldMessages } from '@/lib/agents/message-bus'
import { listActiveProjectIds, runDailyForecast } from '@/lib/forecast/jobs'
import { runChain } from '@/lib/network/runner'
import { syncJiraConnection } from '@/lib/integrations/jira/sync'
import { runDueSchedules } from '@/lib/workflow/run'
import { catchRequests } from '@/lib/work/catch'

// ==========================================
// 1. Agent Think Cycle
// ==========================================
// Triggered per-agent on schedule or by events.

export const agentThink = inngest.createFunction(
  {
    id: 'agent-think',
    name: 'Agent Think Cycle',
    throttle: {
      key: 'event.data.agentId',
      limit: 1,
      period: '30s', // Max once per 30s per agent
    },
    retries: 2,
  },
  { event: 'agent/think' },
  async ({ event, step }) => {
    const { agentId, projectId } = event.data

    // Step 1: Load agent profile
    const agent = await step.run('load-agent', async () => {
      return db.agentProfile.findUnique({
        where: { id: agentId },
      })
    })

    if (!agent || agent.status !== 'ACTIVE') {
      return { status: 'skipped', reason: 'Agent not found or inactive' }
    }

    // Step 2: Build context
    const context = await step.run('build-context', async () => {
      return buildAgentContext(agentId)
    })

    // Step 3: Think (call LLM)
    const thinkResult = await step.run('think', async () => {
      const agentImpl = getAgent(agent.agentType)
      return agentImpl.think(context)
    })

    // Step 4: Process results (persist messages, decisions, state)
    const { messageIds, decisionIds } = await step.run('process-results', async () => {
      return processThinkResult(agentId, projectId, thinkResult)
    })

    // Step 5: Fan-out — trigger think cycles for agents who received messages
    if (messageIds.length > 0) {
      await step.run('fan-out-messages', async () => {
        const messages = await db.agentMessage.findMany({
          where: { id: { in: messageIds } },
          select: { toAgentId: true },
        })

        const events = []
        for (const msg of messages) {
          if (msg.toAgentId) {
            // Direct message: wake up the recipient
            events.push({
              name: 'agent/think' as const,
              data: { agentId: msg.toAgentId, projectId, trigger: 'message_received' as const },
            })
          }
        }

        // Deduplicate
        const uniqueEvents = events.filter(
          (e, i, arr) => arr.findIndex(x => x.data.agentId === e.data.agentId) === i
        )

        if (uniqueEvents.length > 0) {
          await inngest.send(uniqueEvents)
        }
      })
    }

    return {
      status: 'completed',
      agentType: agent.agentType,
      actionsCount: thinkResult.actions.length,
      messagesSent: messageIds.length,
      decisionsProposed: decisionIds.length,
      reasoning: thinkResult.reasoning.substring(0, 200),
    }
  }
)

// ==========================================
// 2. Planning Cycle — Runs all agents in sequence
// ==========================================
// Triggered manually or on schedule. Runs optimizer
// first, then manager, then all developers.

export const planningCycle = inngest.createFunction(
  {
    id: 'planning-cycle',
    name: 'Full Planning Cycle',
    throttle: {
      key: 'event.data.projectId',
      limit: 1,
      period: '2m', // Max once per 2 min per project
    },
    retries: 1,
  },
  { event: 'agent/planning.cycle' },
  async ({ event, step }) => {
    const { projectId } = event.data

    // Step 1: Cleanup old messages
    await step.run('cleanup', async () => {
      return expireOldMessages(projectId, 48)
    })

    // Step 2: Get all agents
    const agents = await step.run('get-agents', async () => {
      return getProjectAgents(projectId)
    })

    const optimizer = agents.find((a: { agentType: string }) => a.agentType === 'OPTIMIZER')
    const manager = agents.find((a: { agentType: string }) => a.agentType === 'MANAGER')
    const developers = agents.filter((a: { agentType: string }) => a.agentType === 'DEVELOPER')

    // Step 3: Run optimizer first (gets the big picture)
    if (optimizer) {
      await step.run('run-optimizer', async () => {
        const ctx = await buildAgentContext(optimizer.id)
        const agentImpl = getAgent('OPTIMIZER')
        const result = await agentImpl.think(ctx)
        await processThinkResult(optimizer.id, projectId, result)
        return { actions: result.actions.length }
      })
    }

    // Step 4: Run manager (processes optimizer's output)
    if (manager) {
      await step.run('run-manager', async () => {
        const ctx = await buildAgentContext(manager.id)
        const agentImpl = getAgent('MANAGER')
        const result = await agentImpl.think(ctx)
        await processThinkResult(manager.id, projectId, result)
        return { actions: result.actions.length }
      })
    }

    // Step 5: Run all developer agents
    const devResults = []
    for (const dev of developers) {
      const devResult = await step.run(`run-dev-${dev.id.slice(0, 8)}`, async () => {
        const ctx = await buildAgentContext(dev.id)
        const agentImpl = getAgent('DEVELOPER')
        const result = await agentImpl.think(ctx)
        await processThinkResult(dev.id, projectId, result)
        return { userId: dev.userId, actions: result.actions.length }
      })
      devResults.push(devResult)
    }

    return {
      status: 'completed',
      agentCount: agents.length,
      optimizerRan: !!optimizer,
      managerRan: !!manager,
      developersRan: devResults.length,
    }
  }
)

// ==========================================
// 3. Scheduled Agent Heartbeat
// ==========================================
// Runs every 10 minutes. Checks which agents are
// due for their next run and triggers think cycles.

export const agentHeartbeat = inngest.createFunction(
  {
    id: 'agent-heartbeat',
    name: 'Agent Heartbeat',
    retries: 1,
  },
  { cron: '*/10 * * * *' }, // Every 10 minutes
  async ({ step }) => {
    // Find all agents that are due for a run
    const dueAgents = await step.run('find-due-agents', async () => {
      const now = new Date()
      return db.agentProfile.findMany({
        where: {
          status: 'ACTIVE',
          OR: [
            { lastRunAt: null },
            { lastRunAt: { lt: new Date(now.getTime() - 10 * 60 * 1000) } },
          ],
        },
        select: { id: true, projectId: true },
        take: 50,
      }) as Promise<{ id: string; projectId: string }[]>
    })

    if (dueAgents.length === 0) {
      return { status: 'no-agents-due' }
    }

    // Send think events for each due agent
    await step.run('trigger-agents', async () => {
      const events = dueAgents.map(a => ({
        name: 'agent/think' as const,
        data: {
          agentId: a.id,
          projectId: a.projectId,
          trigger: 'scheduled' as const,
        },
      }))
      await inngest.send(events)
    })

    return { status: 'triggered', count: dueAgents.length }
  }
)

// ==========================================
// 4. Daily Forecast Refresh
// ==========================================
// Every morning: re-forecast each active project from real history, re-score
// delivery commitments, measure recommendation outcomes, record last week's
// real velocity, and raise slip / budget-risk alerts.

export const dailyForecastFanOut = inngest.createFunction(
  { id: 'forecast-daily-fan-out', name: 'Daily Forecast: schedule projects', retries: 1 },
  { cron: 'TZ=UTC 0 5 * * *' },
  async ({ step }) => {
    const projectIds = await step.run('list-active-projects', () => listActiveProjectIds())
    if (projectIds.length === 0) return { status: 'no-active-projects' }
    await step.sendEvent(
      'refresh-projects',
      projectIds.map((projectId) => ({ name: 'forecast/project.refresh' as const, data: { projectId } })),
    )
    return { status: 'scheduled', count: projectIds.length }
  },
)

export const refreshProjectForecast = inngest.createFunction(
  {
    id: 'forecast-project-refresh',
    name: 'Daily Forecast: refresh one project',
    retries: 2,
    concurrency: { limit: 5 },
    // Collapse bursts (e.g. many status changes) into one run per project.
    debounce: { key: 'event.data.projectId', period: '2m' },
  },
  { event: 'forecast/project.refresh' },
  async ({ event, step }) => {
    const { projectId } = event.data as { projectId: string }
    const forecastSummary = await step.run('run-daily-forecast', () => runDailyForecast(projectId))
    const networkSummary = await step.run('run-network-chain', () =>
      runChain(projectId, { trigger: 'daily_schedule' })
    )
    return { forecastSummary, networkChainId: networkSummary.chainId, skipped: networkSummary.skipped }
  },
)

// ==========================================
// 5. Agent Network Check (Manual / Status Change)
// ==========================================
export const networkCheck = inngest.createFunction(
  {
    id: 'network-check',
    name: 'Agent Network: run deterministic chain',
    retries: 2,
    concurrency: { limit: 5 },
    debounce: { key: 'event.data.projectId', period: '10m' },
  },
  { event: 'network/check.requested' },
  async ({ event, step }) => {
    const { projectId, trigger, actorId, bypassDebounce } = event.data as {
      projectId: string
      trigger?: 'manual' | 'daily_schedule' | 'status_change' | 'sprint_change'
      actorId?: string
      bypassDebounce?: boolean
    }
    return step.run('run-network-chain', () =>
      runChain(projectId, {
        trigger: trigger ?? 'status_change',
        actorId,
        bypassDebounce: Boolean(bypassDebounce),
      })
    )
  },
)

// ==========================================
// 6. Jira sync (scheduled + webhook-triggered)
// ==========================================
export const jiraSyncFanOut = inngest.createFunction(
  { id: 'jira-sync-fan-out', name: 'Jira: schedule syncs', retries: 1 },
  { cron: '*/15 * * * *' },
  async ({ step }) => {
    const ids = await step.run('list-live-connections', async () =>
      (await db.jiraConnection.findMany({ where: { mode: 'live' }, select: { id: true } })).map((c) => c.id),
    )
    if (ids.length === 0) return { status: 'no-connections' }
    await step.sendEvent(
      'sync-connections',
      ids.map((connectionId) => ({ name: 'jira/sync.requested' as const, data: { connectionId } })),
    )
    return { status: 'scheduled', count: ids.length }
  },
)

export const jiraSync = inngest.createFunction(
  {
    id: 'jira-sync',
    name: 'Jira: sync one connection',
    retries: 2,
    concurrency: { limit: 3 },
    // Collapse webhook bursts (bulk edits in Jira) into one sync.
    debounce: { key: 'event.data.connectionId', period: '30s' },
  },
  { event: 'jira/sync.requested' },
  async ({ event, step }) => {
    const { connectionId } = event.data as { connectionId: string }
    return step.run('sync-and-check', async () => {
      const stats = await syncJiraConnection(connectionId, {
        afterSync: async (projectId) => {
          await runChain(projectId, { trigger: 'source_sync', bypassDebounce: true })
        },
      })
      return { created: stats.created, updated: stats.updated, changed: stats.changed }
    })
  },
)

// Export all functions for the serve handler
// ==========================================
// 7. Personal workflows on a schedule
// ==========================================
export const workflowSchedules = inngest.createFunction(
  { id: 'workflow-schedules', name: 'Workflows: run scheduled workflows', retries: 0 },
  { cron: '*/5 * * * *' },
  async ({ step }) => step.run('run-due-workflows', () => runDueSchedules()),
)

// ==========================================
// 8. Request -> Done: periodic request catch
// ==========================================
export const workCatchFanOut = inngest.createFunction(
  { id: 'work-catch-fan-out', name: 'Work: schedule request catch per user', retries: 1 },
  { cron: '*/10 * * * *' },
  async ({ step }) => {
    const userIds = await step.run('list-connected-users', async () => {
      const [slackUsers, googleCreds, jiraAssignees, cursorUsers] = await Promise.all([
        db.slack.findMany({ select: { userId: true } }),
        db.user.findMany({
          where: { OR: [{ localGoogleId: { not: null } }, { LocalGoogleCredential: { isNot: null } }] },
          select: { clerkId: true },
        }),
        db.issue.findMany({
          where: {
            externalSource: 'jira',
            assigneeId: { not: null },
            isArchived: false,
            status: { not: 'DONE' },
          },
          select: { assigneeId: true },
        }),
        db.catchCursor.findMany({ select: { userId: true } }),
      ])

      const ids = new Set<string>()
      for (const s of slackUsers) ids.add(s.userId)
      for (const u of googleCreds) ids.add(u.clerkId)
      for (const i of jiraAssignees) {
        if (i.assigneeId) ids.add(i.assigneeId)
      }
      for (const c of cursorUsers) ids.add(c.userId)
      return Array.from(ids)
    })

    if (userIds.length === 0) return { status: 'no-connected-users' }

    await step.sendEvent(
      'trigger-work-catch',
      userIds.map((userId) => ({
        name: 'work/catch.requested' as const,
        data: { userId },
      })),
    )

    return { status: 'scheduled', count: userIds.length }
  },
)

export const workCatch = inngest.createFunction(
  {
    id: 'work-catch',
    name: 'Work: catch requests for one user',
    retries: 2,
    concurrency: { limit: 3 },
    debounce: { key: 'event.data.userId', period: '60s' },
  },
  { event: 'work/catch.requested' },
  async ({ event, step }) => {
    const { userId } = event.data as { userId: string }
    return step.run('catch-requests', () => catchRequests(userId))
  },
)

export const inngestFunctions = [
  workflowSchedules,
  workCatchFanOut,
  workCatch,
  jiraSyncFanOut,
  jiraSync,
  agentThink,
  planningCycle,
  agentHeartbeat,
  dailyForecastFanOut,
  refreshProjectForecast,
  networkCheck,
]
