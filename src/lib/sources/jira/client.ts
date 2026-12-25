/**
 * Minimal Jira REST client for Jira Server / Data Center (REST v2) and Jira Cloud (REST v3).
 *
 * - Public sites (e.g. issues.apache.org/jira) work with no credentials.
 * - Jira Cloud: email + API token (basic auth).
 * - Jira Server / Data Center: personal access token (bearer) or email/username + token (basic).
 *
 * Retries 429 (honouring Retry-After) and 5xx with backoff. Never logs credentials.
 */

export type JiraDeployment = 'server' | 'cloud'

export type JiraAuth =
  | { type: 'none' }
  | { type: 'basic'; email: string; token: string }
  | { type: 'bearer'; token: string }

export interface JiraClientOptions {
  baseUrl: string
  auth?: JiraAuth
  deployment?: JiraDeployment
  fetchImpl?: typeof fetch
  /** Milliseconds; default 30s per request. */
  timeoutMs?: number
  /** For tests: skip real sleeping between retries. */
  sleep?: (ms: number) => Promise<void>
}

export interface JiraStatus {
  id: string
  name: string
  statusCategory: { key: string; name?: string }
}

export interface JiraVersion {
  id: string
  name: string
  released: boolean
  archived?: boolean
  releaseDate?: string
  startDate?: string
}

export interface JiraUserRef {
  accountId?: string
  key?: string
  name?: string
  displayName?: string
  emailAddress?: string
}

export interface JiraIssueFields {
  summary: string
  description?: unknown
  status: { id?: string; name: string; statusCategory?: { key: string } }
  priority?: { name: string } | null
  issuetype?: { name: string; subtask?: boolean } | null
  created: string
  updated?: string
  resolutiondate?: string | null
  resolution?: { name: string } | null
  assignee?: JiraUserRef | null
  fixVersions?: Array<{ id: string; name: string; released?: boolean; releaseDate?: string }>
  labels?: string[]
}

export interface JiraChangelog {
  startAt?: number
  maxResults?: number
  total?: number
  histories: Array<{
    id?: string
    created: string
    author?: JiraUserRef | null
    items: Array<{ field: string; fieldtype?: string; from?: string | null; fromString?: string | null; to?: string | null; toString?: string | null }>
  }>
}

export interface JiraIssue {
  id: string
  key: string
  fields: JiraIssueFields
  changelog?: JiraChangelog
}

export const ISSUE_FIELDS = [
  'summary',
  'description',
  'status',
  'priority',
  'issuetype',
  'created',
  'updated',
  'resolutiondate',
  'resolution',
  'assignee',
  'fixVersions',
  'labels',
]

export class JiraApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly path: string,
  ) {
    super(message)
    this.name = 'JiraApiError'
  }
}

export function normaliseBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '')
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  const u = new URL(withScheme)
  if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) {
    throw new Error('Jira URL must use https')
  }
  // Drop anything after a typical Jira UI path so pasted browse links work.
  const path = u.pathname.replace(/\/(browse|projects|secure|issues|jira\/software)(\/.*)?$/i, '')
  return `${u.origin}${path}`.replace(/\/+$/, '')
}

export class JiraClient {
  readonly baseUrl: string
  private auth: JiraAuth
  private deployment: JiraDeployment | undefined
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number
  private readonly sleep: (ms: number) => Promise<void>

  constructor(opts: JiraClientOptions) {
    this.baseUrl = normaliseBaseUrl(opts.baseUrl)
    this.auth = opts.auth ?? { type: 'none' }
    this.deployment = opts.deployment
    this.fetchImpl = opts.fetchImpl ?? fetch
    this.timeoutMs = opts.timeoutMs ?? 30_000
    this.sleep = opts.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  }

  private headers(json = false): Record<string, string> {
    const h: Record<string, string> = { Accept: 'application/json', 'User-Agent': 'commando-jira-connector' }
    if (json) h['Content-Type'] = 'application/json'
    if (this.auth.type === 'basic') {
      h.Authorization = `Basic ${Buffer.from(`${this.auth.email}:${this.auth.token}`).toString('base64')}`
    } else if (this.auth.type === 'bearer') {
      h.Authorization = `Bearer ${this.auth.token}`
    }
    return h
  }

  async request<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
    const url = `${this.baseUrl}${path}`
    let attempt = 0
    for (;;) {
      attempt++
      let res: Response
      try {
        res = await this.fetchImpl(url, {
          method,
          headers: this.headers(body !== undefined),
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: AbortSignal.timeout(this.timeoutMs),
        })
      } catch (err) {
        if (attempt < 4) {
          await this.sleep(500 * 2 ** attempt)
          continue
        }
        throw new JiraApiError(`Could not reach Jira (${(err as Error).message})`, 0, path)
      }
      if (res.status === 429 || res.status >= 500) {
        if (attempt < 5) {
          const retryAfter = Number(res.headers.get('retry-after'))
          await this.sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 750 * 2 ** attempt)
          continue
        }
      }
      if (res.status === 204) return undefined as T
      if (!res.ok) {
        let detail = ''
        try {
          const data = (await res.json()) as { errorMessages?: string[]; errors?: Record<string, string> }
          detail = [...(data.errorMessages ?? []), ...Object.values(data.errors ?? {})].join('; ')
        } catch {
          /* non-JSON error body */
        }
        const hint =
          res.status === 401
            ? 'Jira rejected the credentials.'
            : res.status === 403
              ? 'These credentials cannot see this.'
              : res.status === 404
                ? 'Not found on this Jira site.'
                : `Jira returned ${res.status}.`
        throw new JiraApiError(detail ? `${hint} ${detail}` : hint, res.status, path)
      }
      return (await res.json()) as T
    }
  }

  private get api(): string {
    return this.deployment === 'cloud' ? '/rest/api/3' : '/rest/api/2'
  }

  /** Detects Cloud vs Server from serverInfo (cached). */
  async detectDeployment(): Promise<JiraDeployment> {
    if (this.deployment) return this.deployment
    const host = new URL(this.baseUrl).hostname
    if (host.endsWith('.atlassian.net') || host.endsWith('.jira.com')) {
      this.deployment = 'cloud'
      return this.deployment
    }
    const info = await this.request<{ deploymentType?: string }>('GET', '/rest/api/2/serverInfo')
    this.deployment = info.deploymentType?.toLowerCase() === 'cloud' ? 'cloud' : 'server'
    return this.deployment
  }

  async serverInfo(): Promise<{ deploymentType?: string; version?: string; serverTitle?: string }> {
    await this.detectDeployment()
    return this.request('GET', `${this.api}/serverInfo`)
  }

  /** The authenticated user, or null for anonymous access. */
  async myself(): Promise<JiraUserRef | null> {
    if (this.auth.type === 'none') return null
    await this.detectDeployment()
    return this.request<JiraUserRef>('GET', `${this.api}/myself`)
  }

  async project(key: string): Promise<{ id: string; key: string; name: string }> {
    await this.detectDeployment()
    return this.request('GET', `${this.api}/project/${encodeURIComponent(key)}`)
  }

  async statuses(): Promise<JiraStatus[]> {
    await this.detectDeployment()
    return this.request('GET', `${this.api}/status`)
  }

  async versions(projectKey: string): Promise<JiraVersion[]> {
    await this.detectDeployment()
    return this.request('GET', `${this.api}/project/${encodeURIComponent(projectKey)}/versions`)
  }

  /**
   * All issues matching the JQL, with their changelogs. Server uses startAt paging on
   * /search; Cloud uses nextPageToken paging on /search/jql.
   */
  async searchAll(jql: string, opts: { fields?: string[]; limit?: number; withChangelog?: boolean } = {}): Promise<JiraIssue[]> {
    const deployment = await this.detectDeployment()
    const fields = (opts.fields ?? ISSUE_FIELDS).join(',')
    const limit = opts.limit ?? 5000
    const out: JiraIssue[] = []
    const pageSize = 100

    if (deployment === 'cloud') {
      let token: string | undefined
      do {
        const q = new URLSearchParams({ jql, fields, maxResults: String(pageSize) })
        if (opts.withChangelog !== false) q.set('expand', 'changelog')
        if (token) q.set('nextPageToken', token)
        const page = await this.request<{ issues: JiraIssue[]; nextPageToken?: string; isLast?: boolean }>(
          'GET',
          `/rest/api/3/search/jql?${q}`,
        )
        out.push(...page.issues)
        token = page.isLast === false || (page.isLast === undefined && page.nextPageToken) ? page.nextPageToken : undefined
      } while (token && out.length < limit)
    } else {
      let startAt = 0
      for (;;) {
        const q = new URLSearchParams({ jql, fields, maxResults: String(pageSize), startAt: String(startAt) })
        if (opts.withChangelog !== false) q.set('expand', 'changelog')
        const page = await this.request<{ issues: JiraIssue[]; total: number; maxResults: number }>(
          'GET',
          `/rest/api/2/search?${q}`,
        )
        out.push(...page.issues)
        startAt += page.issues.length
        if (page.issues.length === 0 || startAt >= page.total || out.length >= limit) break
      }
    }

    if (opts.withChangelog !== false) {
      for (const issue of out) {
        const cl = issue.changelog
        if (cl && typeof cl.total === 'number' && cl.histories.length < cl.total) {
          issue.changelog = { histories: await this.fullChangelog(issue.key), total: cl.total }
        }
      }
    }
    return out.slice(0, limit)
  }

  /** How many issues a JQL filter matches (approximate on Cloud). */
  async countIssues(jql: string): Promise<number> {
    const deployment = await this.detectDeployment()
    if (deployment === 'cloud') {
      const res = await this.request<{ count: number }>('POST', '/rest/api/3/search/approximate-count', { jql })
      return res.count
    }
    const q = new URLSearchParams({ jql, maxResults: '0' })
    const res = await this.request<{ total: number }>('GET', `/rest/api/2/search?${q}`)
    return res.total
  }

  /** Every changelog entry for one issue (search truncates long histories on Cloud). */
  async fullChangelog(issueKey: string): Promise<JiraChangelog['histories']> {
    const deployment = await this.detectDeployment()
    if (deployment === 'cloud') {
      const all: JiraChangelog['histories'] = []
      let startAt = 0
      for (;;) {
        const page = await this.request<{ values: JiraChangelog['histories']; total: number; isLast?: boolean }>(
          'GET',
          `/rest/api/3/issue/${encodeURIComponent(issueKey)}/changelog?startAt=${startAt}&maxResults=100`,
        )
        all.push(...page.values)
        startAt += page.values.length
        if (page.isLast || page.values.length === 0 || startAt >= page.total) break
      }
      return all
    }
    const issue = await this.request<JiraIssue>(
      'GET',
      `/rest/api/2/issue/${encodeURIComponent(issueKey)}?fields=summary&expand=changelog`,
    )
    return issue.changelog?.histories ?? []
  }

  /** Creates the fixVersion if it does not exist; returns its name. */
  async ensureVersion(projectKey: string, name: string): Promise<JiraVersion> {
    const existing = (await this.versions(projectKey)).find((v) => v.name === name)
    if (existing) return existing
    const project = await this.project(projectKey)
    return this.request<JiraVersion>('POST', `${this.api}/version`, {
      name,
      projectId: Number(project.id),
      project: projectKey,
      description: 'Scope deferred by Commando (approved by the project manager).',
    })
  }

  /** Moves one issue from one fixVersion to another (either may be null). */
  async moveFixVersion(issueKey: string, from: string | null, to: string | null): Promise<void> {
    const ops: Array<Record<string, { name: string }>> = []
    if (from) ops.push({ remove: { name: from } })
    if (to) ops.push({ add: { name: to } })
    if (ops.length === 0) return
    await this.detectDeployment()
    await this.request('PUT', `${this.api}/issue/${encodeURIComponent(issueKey)}`, { update: { fixVersions: ops } })
  }

  /** Lists available workflow transitions for an issue. */
  async transitions(issueKey: string): Promise<{ id: string; name: string; to: string }[]> {
    await this.detectDeployment()
    const res = await this.request<{
      transitions?: Array<{ id: string; name: string; to?: { name?: string } }>
    }>('GET', `${this.api}/issue/${encodeURIComponent(issueKey)}/transitions`)
    return (res.transitions ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      to: t.to?.name ?? '',
    }))
  }

  /** Transitions an issue to the first available transition matching `targetStatus` (case-insensitive). */
  async transitionTo(issueKey: string, targetStatus: string): Promise<boolean> {
    const list = await this.transitions(issueKey)
    const wanted = targetStatus.trim().toLowerCase()
    const match = list.find((t) => t.to.trim().toLowerCase() === wanted)
    if (!match) return false
    await this.request('POST', `${this.api}/issue/${encodeURIComponent(issueKey)}/transitions`, {
      transition: { id: match.id },
    })
    return true
  }

  /** Posts a comment on an issue (ADF for Jira Cloud v3, plain string for Jira Server v2). */
  async addComment(issueKey: string, text: string): Promise<void> {
    const deployment = await this.detectDeployment()
    const payload =
      deployment === 'cloud'
        ? {
            body: {
              type: 'doc',
              version: 1,
              content: [
                {
                  type: 'paragraph',
                  content: [{ type: 'text', text }],
                },
              ],
            },
          }
        : { body: text }
    await this.request('POST', `${this.api}/issue/${encodeURIComponent(issueKey)}/comment`, payload)
  }

  browseUrl(issueKey: string): string {
    return `${this.baseUrl}/browse/${issueKey}`
  }
}

/** Plain text from a v2 string description or a v3 Atlassian Document Format object. */
export function descriptionText(description: unknown): string | null {
  if (description == null) return null
  if (typeof description === 'string') return description
  const parts: string[] = []
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    const n = node as { type?: string; text?: string; content?: unknown[] }
    if (typeof n.text === 'string') parts.push(n.text)
    if (Array.isArray(n.content)) {
      n.content.forEach(walk)
      if (n.type === 'paragraph' || n.type === 'heading') parts.push('\n')
    }
  }
  walk(description)
  const text = parts.join('').trim()
  return text || null
}
