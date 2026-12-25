/**
 * Live workflow steps: Gmail, Google Calendar, GitHub and Slack, called directly
 * with the signed-in user's stored tokens. Used by real runs (Run now, schedule,
 * Drive trigger), which happen outside a browser session, so they cannot go
 * through the Clerk-guarded /api/gmail or /api/calendar routes.
 */
import { clerkClient } from '@clerk/nextjs/server'
import { google } from 'googleapis'
import { db } from '@/lib/db'

// ---------- Google ----------

export async function googleAuthFor(userId: string) {
  const client = await clerkClient()
  const user = await client.users.getUser(userId)
  const accessToken = user.privateMetadata?.googleAccessToken as string | undefined
  const refreshToken = user.privateMetadata?.googleRefreshToken as string | undefined
  if (!accessToken && !refreshToken) throw new Error('Google is not connected. Connect it on the Connections page.')

  const oauth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )
  oauth.setCredentials({ access_token: accessToken, refresh_token: refreshToken })
  oauth.on('tokens', (tokens) => {
    if (!tokens.access_token) return
    client.users
      .updateUserMetadata(userId, { privateMetadata: { googleAccessToken: tokens.access_token } })
      .catch(() => undefined)
  })
  return oauth
}

/** Gmail snippets arrive HTML-escaped ("we&#39;d"); turn them back into plain text. */
export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

function header(headers: { name?: string | null; value?: string | null }[] | undefined, name: string) {
  return headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? ''
}

export type GmailReadConfig = {
  maxResults?: number | string
  from?: string
  subject?: string
  label?: string
  isUnread?: boolean
  isStarred?: boolean
  hasAttachment?: boolean
  after?: string
  query?: string
  customQuery?: string
  newerThanDays?: number | string
}

export function gmailQuery(config: GmailReadConfig): string {
  const parts: string[] = []
  if (config.from) parts.push(`from:${config.from}`)
  if (config.subject) parts.push(`subject:${config.subject}`)
  if (config.label) parts.push(`label:${config.label}`)
  if (config.isUnread) parts.push('is:unread')
  if (config.isStarred) parts.push('is:starred')
  if (config.hasAttachment) parts.push('has:attachment')
  if (config.after) parts.push(`after:${config.after}`)
  if (config.newerThanDays) parts.push(`newer_than:${config.newerThanDays}d`)
  const extra = config.query || config.customQuery
  if (extra) parts.push(extra)
  return parts.join(' ')
}

export async function gmailRead(userId: string, config: GmailReadConfig) {
  const gmail = google.gmail({ version: 'v1', auth: await googleAuthFor(userId) })
  const q = gmailQuery(config)
  const maxResults = Math.min(Number(config.maxResults) || 10, 25)
  const list = await gmail.users.messages.list({ userId: 'me', q: q || undefined, maxResults })
  const ids = (list.data.messages ?? []).map((m) => m.id).filter(Boolean) as string[]
  const emails = await Promise.all(
    ids.map(async (id) => {
      const m = await gmail.users.messages.get({
        userId: 'me',
        id,
        format: 'metadata',
        metadataHeaders: ['From', 'Subject', 'Date'],
      })
      const h = m.data.payload?.headers ?? []
      return {
        id,
        from: header(h, 'From'),
        subject: header(h, 'Subject'),
        date: header(h, 'Date'),
        snippet: decodeEntities(m.data.snippet ?? ''),
        unread: (m.data.labelIds ?? []).includes('UNREAD'),
      }
    })
  )
  return { emails, emailCount: emails.length, query: q }
}

export async function gmailSend(
  userId: string,
  msg: { to: string; subject: string; body: string; cc?: string; bcc?: string; html?: boolean; draft?: boolean }
) {
  const gmail = google.gmail({ version: 'v1', auth: await googleAuthFor(userId) })
  // "me" = the connected Google account's own address
  const toSelf = msg.to.trim().toLowerCase() === 'me'
  if (toSelf) {
    const profile = await gmail.users.getProfile({ userId: 'me' })
    msg = { ...msg, to: profile.data.emailAddress ?? '' }
    if (!msg.to) throw new Error('Could not find your Gmail address')
  }
  const lines = [
    `To: ${msg.to}`,
    msg.cc ? `Cc: ${msg.cc}` : '',
    msg.bcc ? `Bcc: ${msg.bcc}` : '',
    `Subject: =?UTF-8?B?${Buffer.from(msg.subject).toString('base64')}?=`,
    'MIME-Version: 1.0',
    `Content-Type: ${msg.html ? 'text/html' : 'text/plain'}; charset="UTF-8"`,
    '',
    msg.body,
  ].filter((l, i, all) => l !== '' || i === all.length - 2)
  const raw = Buffer.from(lines.join('\r\n')).toString('base64url')
  if (msg.draft) {
    const d = await gmail.users.drafts.create({ userId: 'me', requestBody: { message: { raw } } })
    return { drafted: true, id: d.data.id, to: msg.to, subject: msg.subject }
  }
  const sent = await gmail.users.messages.send({ userId: 'me', requestBody: { raw } })
  return { sent: true, id: sent.data.id, to: msg.to, subject: msg.subject, toSelf }
}

function dayBounds(offsetDays = 0, timeZone?: string) {
  const now = new Date()
  // Local midnight on the server, shifted by offset. Good enough for a personal day view.
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays)
  const end = new Date(start.getTime() + 24 * 3600 * 1000)
  return { start, end, timeZone }
}

export async function calendarRead(
  userId: string,
  config: { readAction?: string; maxResults?: number | string; searchQuery?: string }
) {
  const cal = google.calendar({ version: 'v3', auth: await googleAuthFor(userId) })
  const action = config.readAction || 'today'
  let timeMin: Date
  let timeMax: Date
  if (action === 'tomorrow') {
    const b = dayBounds(1)
    timeMin = b.start
    timeMax = b.end
  } else if (action === 'past_week') {
    // the last 7 days including all of today (a Friday-evening review counts today's meetings)
    timeMin = new Date(Date.now() - 7 * 24 * 3600 * 1000)
    timeMax = dayBounds(0).end
  } else if (action === 'upcoming' || action === 'week' || action === 'list') {
    timeMin = new Date()
    timeMax = new Date(Date.now() + 7 * 24 * 3600 * 1000)
  } else {
    const b = dayBounds(0)
    timeMin = b.start
    timeMax = b.end
  }
  const res = await cal.events.list({
    calendarId: 'primary',
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: true,
    orderBy: 'startTime',
    maxResults: Math.min(Number(config.maxResults) || 15, 50),
    q: config.searchQuery || undefined,
  })
  const events = (res.data.items ?? []).map((e) => ({
    id: e.id,
    summary: e.summary ?? '(no title)',
    start: e.start?.dateTime ?? e.start?.date ?? '',
    end: e.end?.dateTime ?? e.end?.date ?? '',
    location: e.location ?? '',
    meetLink: e.hangoutLink ?? '',
    attendees: (e.attendees ?? []).length,
  }))
  return { events, eventCount: events.length, range: action }
}

export async function calendarCreate(
  userId: string,
  ev: { summary: string; description?: string; location?: string; start: Date; end: Date; timeZone?: string; attendees?: string[] }
) {
  const cal = google.calendar({ version: 'v3', auth: await googleAuthFor(userId) })
  const res = await cal.events.insert({
    calendarId: 'primary',
    requestBody: {
      summary: ev.summary,
      description: ev.description,
      location: ev.location,
      start: { dateTime: ev.start.toISOString(), timeZone: ev.timeZone },
      end: { dateTime: ev.end.toISOString(), timeZone: ev.timeZone },
      attendees: ev.attendees?.map((email) => ({ email })),
    },
  })
  return { created: true, id: res.data.id, link: res.data.htmlLink, summary: ev.summary, start: ev.start.toISOString() }
}

// ---------- GitHub ----------

export async function githubTokenFor(userId: string) {
  const gh = await db.gitHub.findFirst({ where: { userId } })
  if (!gh) throw new Error('GitHub is not connected. Connect it on the Connections page.')
  let token = gh.accessToken
  if (gh.tokenExpiresAt && gh.tokenExpiresAt.getTime() < Date.now() + 5 * 60 * 1000 && gh.refreshToken) {
    const { refreshAccessToken } = await import('@/lib/github-app')
    const fresh = await refreshAccessToken(gh.refreshToken)
    token = fresh.accessToken
    await db.gitHub.update({
      where: { id: gh.id },
      data: {
        accessToken: fresh.accessToken,
        ...(fresh.refreshToken ? { refreshToken: fresh.refreshToken } : {}),
        tokenExpiresAt: fresh.expiresIn ? new Date(Date.now() + fresh.expiresIn * 1000) : null,
      },
    })
  }
  return { token, username: gh.username }
}

type GhItem = { title: string; url: string; repo: string; number: number; updated: string; draft?: boolean }

async function ghSearch(token: string, q: string, perPage = 10): Promise<GhItem[]> {
  const res = await fetch(`https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=${perPage}&sort=updated`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`GitHub search failed (${res.status})`)
  const data = (await res.json()) as { items?: any[] }
  return (data.items ?? []).map((i) => ({
    title: i.title,
    url: i.html_url,
    repo: String(i.repository_url ?? '').split('/').slice(-2).join('/'),
    number: i.number,
    updated: i.updated_at,
    draft: i.draft,
  }))
}

export async function githubMyWork(userId: string, config: { include?: string[]; maxResults?: number | string } = {}) {
  const { token, username } = await githubTokenFor(userId)
  const per = Math.min(Number(config.maxResults) || 8, 20)
  const want = new Set(config.include?.length ? config.include : ['review_requests', 'my_prs', 'assigned_issues'])
  const [reviewRequests, myPullRequests, assignedIssues] = await Promise.all([
    want.has('review_requests') ? ghSearch(token, `is:open is:pr review-requested:${username} archived:false`, per) : [],
    want.has('my_prs') ? ghSearch(token, `is:open is:pr author:${username} archived:false`, per) : [],
    want.has('assigned_issues') ? ghSearch(token, `is:open is:issue assignee:${username} archived:false`, per) : [],
  ])
  return {
    username,
    reviewRequests,
    myPullRequests,
    assignedIssues,
    counts: { reviewRequests: reviewRequests.length, myPullRequests: myPullRequests.length, assignedIssues: assignedIssues.length },
  }
}

// ---------- Slack ----------

export async function slackSend(userId: string, text: string, channel?: string) {
  const slack = await db.slack.findFirst({ where: { userId } })
  if (!slack) throw new Error('Slack is not connected. Connect it on the Connections page.')
  // No channel picked: send it to the person as a direct message from the Commando app.
  const target = channel || slack.authedUserId
  const res = await fetch('https://slack.com/api/chat.postMessage', {
    method: 'POST',
    headers: { Authorization: `Bearer ${slack.slackAccessToken}`, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ channel: target, text, unfurl_links: false }),
  })
  const data = (await res.json()) as { ok: boolean; error?: string; ts?: string; channel?: string }
  if (!data.ok) throw new Error(`Slack: ${data.error ?? 'message not sent'}`)
  return { sent: true, channel: data.channel, ts: data.ts, directMessage: !channel, team: slack.teamName }
}

// ---------- Notion ----------

type NotionBlock = Record<string, unknown>

/** Plain text (with "- " bullets and "# " headings) → Notion blocks. */
export function textToNotionBlocks(text: string): NotionBlock[] {
  const rich = (t: string) => [{ type: 'text', text: { content: t.slice(0, 1900) } }]
  return text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0)
    .slice(0, 90)
    .map((line) => {
      const t = line.trim()
      if (/^[-*•]\s+/.test(t)) return { object: 'block', type: 'bulleted_list_item', bulleted_list_item: { rich_text: rich(t.replace(/^[-*•]\s+/, '')) } }
      if (/^#{1,3}\s+/.test(t)) return { object: 'block', type: 'heading_3', heading_3: { rich_text: rich(t.replace(/^#{1,3}\s+/, '')) } }
      return { object: 'block', type: 'paragraph', paragraph: { rich_text: rich(t.replace(/\*\*/g, '')) } }
    })
}

export async function notionCreatePage(userId: string, opts: { title: string; body: string; databaseId?: string }) {
  const { Client } = await import('@notionhq/client')
  const conn = await db.notion.findFirst({ where: { userId } })
  if (!conn) throw new Error('Notion is not connected. Connect it on the Connections page.')
  const databaseId = opts.databaseId || conn.databaseId
  if (!databaseId) throw new Error('No Notion database is shared with Commando. Share one with the integration in Notion.')
  const notion = new Client({ auth: conn.accessToken })
  const database: any = await notion.databases.retrieve({ database_id: databaseId })
  const titleProp = Object.entries(database.properties ?? {}).find(([, p]: [string, any]) => p.type === 'title')?.[0] ?? 'Name'
  // Fill the first date column (if any) with today, so pages sort by when they were written
  const dateProp = Object.entries(database.properties ?? {}).find(([, p]: [string, any]) => p.type === 'date')?.[0]
  const properties: Record<string, unknown> = {
    [titleProp]: { title: [{ type: 'text', text: { content: opts.title.slice(0, 200) } }] },
    ...(dateProp ? { [dateProp]: { date: { start: new Date().toISOString().slice(0, 10) } } } : {}),
  }
  const page: any = await notion.pages.create({
    parent: { database_id: databaseId },
    properties: properties as any,
    children: textToNotionBlocks(opts.body) as any,
  })
  const dbName = (database.title ?? []).map((t: any) => t.plain_text).join('') || 'your Notion database'
  return { created: true, url: page.url as string, database: dbName, title: opts.title }
}
