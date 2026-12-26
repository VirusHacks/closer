/**
 * Turns a model's workflow draft into a runnable canvas: known step types only,
 * each step's settings stored under the metadata key the executor reads,
 * a trigger first, steps laid out left to right and linked in order.
 */

export type StepSpec = { kind: 'Trigger' | 'Action'; description: string; metadataKey?: string; configHelp?: string }

export const STEP_TYPES: Record<string, StepSpec> = {
  'Schedule Trigger': {
    kind: 'Trigger',
    description: 'Start the workflow on a schedule',
    metadataKey: 'scheduleConfig',
    configHelp: '{"type":"daily"|"weekly"|"interval","timeOfDay":"HH:MM","dayOfWeek":["mon",...],"interval":1,"intervalUnit":"hours","timezone":"IANA zone, e.g. Asia/Kolkata"}',
  },
  'Google Drive': { kind: 'Trigger', description: 'Start when a file changes in Google Drive' },
  Trigger: { kind: 'Trigger', description: 'Start manually' },
  'Gmail Read': {
    kind: 'Action',
    description: 'Read emails from your Gmail',
    metadataKey: 'gmailReadConfig',
    configHelp: '{"isUnread":true,"newerThanDays":1,"from":"","subject":"","maxResults":10}',
  },
  'Google Calendar': {
    kind: 'Action',
    description: "Read today's or upcoming events, or create an event",
    metadataKey: 'calendarConfig',
    configHelp: '{"action":"read","readAction":"today"|"tomorrow"|"upcoming"} or {"action":"create","title":"","date":"YYYY-MM-DD","time":"HH:MM","duration":30}',
  },
  GitHub: {
    kind: 'Action',
    description: 'Get pull requests waiting for your review, your open PRs and issues assigned to you',
    metadataKey: 'githubConfig',
    configHelp: '{"include":["review_requests","my_prs","assigned_issues"]}',
  },
  AI: {
    kind: 'Action',
    description: 'Use AI to summarise, prioritise or draft text from earlier steps',
    metadataKey: 'aiConfig',
    configHelp: '{"prompt":"instruction; write {{gathered}} where all earlier steps\' data should go","outputFormat":"text"|"bullet_points"}',
  },
  Slack: {
    kind: 'Action',
    description: 'Send a Slack message (to you as a direct message unless a channel is set)',
    metadataKey: 'slackConfig',
    configHelp: '{"message":"{{previousOutput}}"}',
  },
  'Gmail Send': {
    kind: 'Action',
    description: 'Send an email or save a draft from your Gmail',
    metadataKey: 'gmailSendConfig',
    configHelp: '{"action":"send"|"draft","to":"me" (the person themself) or an email address,"subject":"","bodyText":"{{previousOutput}}"}',
  },
  Discord: { kind: 'Action', description: 'Post to your Discord channel', metadataKey: 'discordConfig', configHelp: '{"message":"{{previousOutput}}"}' },
  Notion: { kind: 'Action', description: 'Add a page to your Notion database', metadataKey: 'notionConfig', configHelp: '{"content":"{{previousOutput}}"}' },
  Wait: { kind: 'Action', description: 'Pause before the next step', metadataKey: 'waitConfig', configHelp: '{"value":5,"unit":"minutes"}' },
  Condition: {
    kind: 'Action',
    description: 'Continue only if a condition holds',
    metadataKey: 'conditionConfig',
    configHelp: '{"field":"emailCount","operator":"greater_than","value":"0"}',
  },
}

export type DraftStep = { type?: string; title?: string; description?: string; config?: Record<string, unknown> }
export type Draft = { name?: string; description?: string; nodes?: DraftStep[]; steps?: DraftStep[]; suggestions?: string[] }

export type CanvasNode = {
  type: string
  title: string
  description: string
  position: { x: number; y: number }
  metadata: Record<string, unknown>
}

const DEFAULT_AI_PROMPT =
  'Using the data below, write a short, friendly summary of what needs my attention, most urgent first. Use "- " bullets.\n\n{{gathered}}'

export function normalizeDraft(draft: Draft, opts: { timeZone?: string } = {}) {
  const raw = (draft.nodes ?? draft.steps ?? []).filter((s): s is DraftStep => Boolean(s && typeof s === 'object'))
  const known = raw.filter((s) => s.type && STEP_TYPES[s.type])

  // Exactly one trigger, first.
  const triggers = known.filter((s) => STEP_TYPES[s.type!].kind === 'Trigger')
  const actions = known.filter((s) => STEP_TYPES[s.type!].kind === 'Action')
  const trigger: DraftStep = triggers[0] ?? { type: 'Trigger', title: 'Start', description: 'Start this workflow' }
  const ordered = [trigger, ...actions]

  const nodes: CanvasNode[] = ordered.map((step, i) => {
    const spec = STEP_TYPES[step.type!]
    const config = { ...(step.config ?? {}) }
    if (step.type === 'AI' && !config.prompt) config.prompt = DEFAULT_AI_PROMPT
    // Mail you sent yourself is not something to be reminded of
    if (step.type === 'Gmail Read' && !config.query) config.query = '-from:me'
    if (step.type === 'AI' && !config.model) config.model = 'auto-smart'
    if (step.type === 'AI') {
      // People read this text (email, Notion, Slack): plain text, short.
      if (!config.outputFormat || config.outputFormat === 'json') config.outputFormat = 'text'
      if (!/words/i.test(String(config.prompt))) config.prompt = `${config.prompt}\n\nKeep it under 150 words. Plain text with "- " bullets. Return only the text, never JSON.`
      if (!config.maxTokens) config.maxTokens = 1500
    }
    if (step.type === 'Slack' && !config.message) config.message = '{{previousOutput}}'
    if (step.type === 'Schedule Trigger') {
      const days = Array.isArray(config.dayOfWeek) ? (config.dayOfWeek as string[]) : []
      // "Every weekday" arrives as daily + a list of days: that is a weekly schedule.
      if (config.type === 'daily' && days.length > 0 && days.length < 7) config.type = 'weekly'
      if (opts.timeZone && (!config.timezone || config.timezone === 'UTC')) config.timezone = opts.timeZone
    }
    if (step.type === 'Google Calendar' && !config.action) config.action = 'read'
    if (step.type === 'Google Calendar' && config.action === 'read' && !config.readAction) config.readAction = 'today'
    return {
      type: step.type!,
      title: (step.title || step.type!).slice(0, 60),
      description: step.description || spec.description,
      position: { x: 300, y: 60 + i * 170 }, // a column: steps connect top to bottom
      metadata: spec.metadataKey ? { [spec.metadataKey]: config } : {},
    }
  })

  const edges = nodes.slice(1).map((_, i) => ({ sourceIndex: i, targetIndex: i + 1 }))

  return {
    name: draft.name || 'New workflow',
    description: draft.description || 'Built from your description',
    nodes,
    edges,
    suggestions: Array.isArray(draft.suggestions) ? draft.suggestions.slice(0, 3) : [],
    dropped: raw.length - known.length,
  }
}

export function generatorSystemPrompt() {
  const lines = Object.entries(STEP_TYPES).map(
    ([name, s]) => `- "${name}" (${s.kind}): ${s.description}${s.configHelp ? `. config: ${s.configHelp}` : ''}`
  )
  return [
    'You build personal productivity automations for one person in Commando.',
    'Turn their request into a short linear workflow: one trigger first, then the steps in the order they run.',
    'Use only these step types, with the config shape shown:',
    ...lines,
    'Rules: read data first (Gmail Read, Google Calendar, GitHub), then AI to summarise or decide, then deliver (Slack, Gmail Send, Notion, Discord).',
    'In AI prompts write {{gathered}} where every earlier step\'s data should go. In delivery steps use {{previousOutput}} for the AI text.',
    'For "every morning" use Schedule Trigger with type "daily". "Email me" means Gmail Send with to "me". Keep it to 6 steps or fewer.',
    'Return JSON only: {"name": string, "description": string, "nodes": [{"type","title","description","config"}], "suggestions": [string]}',
  ].join('\n')
}
