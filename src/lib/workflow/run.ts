/**
 * Real workflow runs: Run now, the schedule, and Google Drive changes all come through here.
 * Each run is recorded in WorkflowRun with a one-line summary per step.
 */
import { db } from '@/lib/db'
import { executeWorkflow, type ExecutionLog, type WorkflowEdge, type WorkflowNode } from '@/lib/workflow-executor'

export type RunTrigger = 'manual' | 'schedule' | 'drive'

export type RunStep = {
  nodeId: string
  type: string
  title: string
  status: 'completed' | 'error'
  ms: number
  summary: string
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A short, plain sentence about what one step produced. */
export function summarizeStep(type: string, output: any, error?: string): string {
  if (error) return error
  if (output == null) return 'Done'
  switch (type) {
    case 'Gmail Read':
      return output.emailCount != null ? `Read ${plural(output.emailCount, 'email')}` : 'Read mail'
    case 'Google Calendar':
      if (output.eventCount != null) {
        const when = { today: 'today', tomorrow: 'tomorrow', past_week: 'this past week', upcoming: 'in the next 7 days' }[output.range as string] ?? ''
        return `Found ${plural(output.eventCount, 'event')} ${when}`.trim()
      }
      return output.created ? `Created “${output.summary}”` : 'Done'
    case 'GitHub': {
      const c = output.counts ?? {}
      return `${plural(c.reviewRequests ?? 0, 'review')} waiting · ${plural(c.myPullRequests ?? 0, 'open PR')} · ${plural(c.assignedIssues ?? 0, 'issue')}`
    }
    case 'AI': {
      const text = typeof output === 'string' ? output : JSON.stringify(output)
      return `Wrote ${text.split(/\s+/).filter(Boolean).length} words`
    }
    case 'Slack':
      return output.directMessage ? 'Sent to you on Slack' : 'Posted to Slack'
    case 'Gmail Send':
      return output.drafted ? 'Saved a draft in Gmail' : output.toSelf ? 'Emailed it to you' : 'Email sent'
    case 'Email':
      return `Emailed ${output.to ?? ''}`.trim()
    case 'Discord':
      return 'Posted to Discord'
    case 'Notion':
      return output.database ? `Added “${output.title}” to ${output.database}` : 'Added a page to Notion'
    case 'Schedule Trigger':
      return 'Started on schedule'
    case 'Trigger':
    case 'Google Drive':
      return 'Started'
    default:
      return 'Done'
  }
}

/** Turn the executor's started/completed log pairs into one row per step. */
export function stepsFromLogs(logs: ExecutionLog[], nodes: WorkflowNode[]): RunStep[] {
  const titles = new Map(nodes.map((n) => [n.id, n.data?.title || n.type]))
  const started = new Map<string, number>()
  const steps: RunStep[] = []
  for (const log of logs) {
    if (log.nodeId === 'system') continue
    const t = new Date(log.timestamp).getTime()
    if (log.status === 'started') {
      started.set(log.nodeId, t)
      continue
    }
    if (log.status !== 'completed' && log.status !== 'error') continue
    steps.push({
      nodeId: log.nodeId,
      type: log.nodeType,
      title: titles.get(log.nodeId) ?? log.nodeType,
      status: log.status,
      ms: Math.max(0, t - (started.get(log.nodeId) ?? t)),
      summary: summarizeStep(log.nodeType, log.output, log.error),
    })
  }
  return steps
}

export async function runWorkflow(opts: {
  workflowId: string
  userId: string
  trigger: RunTrigger
  triggerData?: Record<string, unknown>
}) {
  const workflow = await db.workflows.findUnique({ where: { id: opts.workflowId } })
  if (!workflow || workflow.userId !== opts.userId) throw new Error('Workflow not found')

  const nodes: WorkflowNode[] = workflow.nodes ? JSON.parse(workflow.nodes) : []
  const edges: WorkflowEdge[] = workflow.edges ? JSON.parse(workflow.edges) : []
  if (!nodes.length) throw new Error('This workflow has no steps yet')

  const [discord, notion] = await Promise.all([
    db.discordWebhook.findFirst({ where: { userId: opts.userId }, select: { url: true } }),
    db.notion.findFirst({ where: { userId: opts.userId }, select: { accessToken: true, databaseId: true } }),
  ])

  const startedAt = new Date()
  const result = await executeWorkflow(
    nodes,
    edges,
    { type: opts.trigger, timestamp: startedAt.toISOString(), ...(opts.triggerData ?? {}) },
    {
      userId: opts.userId,
      discordWebhookUrl: discord?.url,
      slackChannels: workflow.slackChannels ?? [],
      notionAccessToken: workflow.notionAccessToken || notion?.accessToken,
      notionDbId: workflow.notionDbId || notion?.databaseId,
    },
    {
      discordTemplate: workflow.discordTemplate,
      slackTemplate: workflow.slackTemplate,
      notionTemplate: workflow.notionTemplate,
    },
    false
  )
  const durationMs = Date.now() - startedAt.getTime()
  const startedBy = { manual: 'Started by Run now', schedule: 'Started on schedule', drive: 'Started by a Drive change' }[opts.trigger]
  const steps = stepsFromLogs(result.logs, nodes).map((st) =>
    ['Schedule Trigger', 'Trigger', 'Google Drive'].includes(st.type) && st.status === 'completed' ? { ...st, summary: startedBy } : st
  )
  // What the run produced: the AI's text if there is one (that is what people read), else the last step's output
  const aiLog = [...result.logs].reverse().find((l) => l.nodeType === 'AI' && l.status === 'completed')
  const produced = aiLog?.output ?? result.finalOutput
  const output = produced === undefined ? null : JSON.parse(JSON.stringify(produced ?? null))

  const [run] = await db.$transaction([
    db.workflowRun.create({
      data: {
        workflowId: workflow.id,
        userId: opts.userId,
        trigger: opts.trigger,
        status: result.success ? 'success' : 'error',
        error: result.error ?? null,
        startedAt,
        durationMs,
        steps,
        output,
      },
    }),
    db.workflows.update({
      where: { id: workflow.id },
      data: {
        lastRunAt: startedAt,
        totalRuns: { increment: 1 },
        ...(result.success ? { successfulRuns: { increment: 1 } } : {}),
      },
    }),
  ])

  return { run, success: result.success, error: result.error, steps, output, durationMs }
}

// ---------- schedule ----------

export type ScheduleConfig = {
  type?: 'interval' | 'daily' | 'weekly' | 'cron'
  interval?: number | string
  intervalUnit?: 'minutes' | 'hours' | 'days'
  timeOfDay?: string
  timezone?: string
  dayOfWeek?: string[]
  cronExpression?: string
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']

/** Wall-clock parts of `at` in a time zone. */
function zoned(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  }).formatToParts(at)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')),
    weekday: get('weekday').slice(0, 3).toLowerCase(),
  }
}

/**
 * Is a scheduled workflow due at `now`, given when it last ran?
 * Daily and weekly runs fire once, at the first check after the chosen time.
 */
export function isScheduleDue(config: ScheduleConfig, lastRunAt: Date | null, now: Date): boolean {
  const type = config.type ?? 'interval'
  if (type === 'interval') {
    const n = Math.max(1, Number(config.interval) || 1)
    const unitMs = config.intervalUnit === 'days' ? 86_400_000 : config.intervalUnit === 'minutes' ? 60_000 : 3_600_000
    const everyMs = Math.max(5 * 60_000, n * unitMs) // never more often than every 5 minutes
    return !lastRunAt || now.getTime() - lastRunAt.getTime() >= everyMs
  }
  if (type === 'daily' || type === 'weekly') {
    const tz = config.timezone || 'UTC'
    const [h, m] = String(config.timeOfDay || '09:00').split(':').map(Number)
    const target = (h || 0) * 60 + (m || 0)
    const today = zoned(now, tz)
    if (type === 'weekly') {
      const days = (config.dayOfWeek?.length ? config.dayOfWeek : ['mon']).map((d) => d.slice(0, 3).toLowerCase())
      if (!days.includes(today.weekday)) return false
    }
    if (today.minutes < target) return false
    return !lastRunAt || zoned(lastRunAt, tz).day !== today.day || zoned(lastRunAt, tz).minutes < target
  }
  return false // custom cron expressions are not run automatically yet
}

/** Plain-language description of a schedule, for the editor and the film. */
export function describeSchedule(config: ScheduleConfig): string {
  const type = config.type ?? 'interval'
  if (type === 'interval') return `Every ${config.interval || 1} ${config.intervalUnit || 'hours'}`
  if (type === 'daily') return `Every day at ${config.timeOfDay || '09:00'}`
  if (type === 'weekly') {
    const days = (config.dayOfWeek ?? ['mon']).map((d) => d.slice(0, 3).toLowerCase())
    const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri']
    const label =
      days.length === 5 && weekdays.every((d) => days.includes(d))
        ? 'Every weekday'
        : days.length === 1
          ? `Every ${{ mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }[days[0]] ?? days[0]}`
          : days.map((d) => d[0].toUpperCase() + d.slice(1)).join(', ')
    return `${label} at ${config.timeOfDay || '09:00'}`
  }
  return `Cron ${config.cronExpression ?? ''}`.trim()
}

export function scheduleOf(nodes: WorkflowNode[]): ScheduleConfig | null {
  const node = nodes.find((n) => n.type === 'Schedule Trigger')
  if (!node) return null
  return (node.data?.metadata?.scheduleConfig as ScheduleConfig) ?? { type: 'interval', interval: 1, intervalUnit: 'hours' }
}

/** Run every published workflow whose schedule is due. Returns what ran. */
export async function runDueSchedules(now = new Date()) {
  const candidates = await db.workflows.findMany({
    where: { publish: true, nodes: { contains: 'Schedule Trigger' } },
    select: { id: true, userId: true, nodes: true, lastRunAt: true },
  })
  const ran: { workflowId: string; success: boolean; error?: string }[] = []
  for (const wf of candidates) {
    let nodes: WorkflowNode[] = []
    try {
      nodes = JSON.parse(wf.nodes ?? '[]')
    } catch {
      continue
    }
    const schedule = scheduleOf(nodes)
    if (!schedule || !isScheduleDue(schedule, wf.lastRunAt, now)) continue
    try {
      const r = await runWorkflow({ workflowId: wf.id, userId: wf.userId, trigger: 'schedule', triggerData: { scheduledTime: now.toISOString() } })
      ran.push({ workflowId: wf.id, success: r.success, error: r.error })
    } catch (e) {
      ran.push({ workflowId: wf.id, success: false, error: (e as Error).message })
    }
  }
  return ran
}
