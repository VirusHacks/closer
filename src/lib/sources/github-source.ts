import type {
  IssueSource,
  SourceIssue,
  SourcePerson,
  SourceRelease,
  SourceStatusTransition,
} from './types'

export interface GitHubSourceConfig {
  owner: string
  repo: string
  token?: string
}

/**
 * GitHub implementation of `IssueSource` using the REST API.
 * Mirrors the release/issue extraction pattern used by `scripts/import-github-demo.ts`.
 */
export class GitHubIssueSource implements IssueSource {
  readonly kind = 'github' as const
  private readonly owner: string
  private readonly repo: string
  private readonly token?: string

  constructor(config: GitHubSourceConfig) {
    this.owner = config.owner
    this.repo = config.repo
    this.token = config.token ?? process.env.GITHUB_TOKEN
  }

  private async request<T>(path: string): Promise<T> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'commando-issue-source',
    }
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`
    }
    const res = await fetch(`https://api.github.com${path}`, { headers })
    if (!res.ok) {
      throw new Error(`GitHub API ${path} failed with ${res.status}`)
    }
    return (await res.json()) as T
  }

  async listReleases(): Promise<SourceRelease[]> {
    const rows = await this.request<
      Array<{
        id: number
        tag_name: string
        name: string | null
        published_at: string | null
        created_at: string
        draft: boolean
      }>
    >(`/repos/${this.owner}/${this.repo}/releases?per_page=30`)

    return rows.map((r, idx) => ({
      id: String(r.id),
      name: r.name || r.tag_name,
      publishedAt: r.published_at,
      createdAt: r.created_at,
      isActive: idx === 0 && r.draft,
    }))
  }

  async listIssues(release?: SourceRelease): Promise<SourceIssue[]> {
    const query = release ? `&milestone=${encodeURIComponent(release.name)}` : ''
    const rows = await this.request<
      Array<{
        id: number
        number: number
        title: string
        body: string | null
        state: 'open' | 'closed'
        created_at: string
        closed_at: string | null
        assignee: { login: string } | null
        labels: Array<{ name?: string }>
      }>
    >(`/repos/${this.owner}/${this.repo}/issues?state=all&per_page=100${query}`)

    return rows.map((item) => {
      const labels = (item.labels ?? []).map((l) => l.name ?? '').filter(Boolean)
      const lower = labels.map((l) => l.toLowerCase())
      const priority: SourceIssue['priority'] = lower.some((l) => l.includes('critical') || l.includes('p0'))
        ? 'CRITICAL'
        : lower.some((l) => l.includes('high') || l.includes('p1'))
          ? 'HIGH'
          : lower.some((l) => l.includes('low') || l.includes('p3'))
            ? 'LOW'
            : 'MEDIUM'

      return {
        externalId: String(item.id),
        number: item.number,
        title: item.title,
        description: item.body,
        status: item.state === 'closed' ? 'DONE' : 'TODO',
        priority,
        createdAt: item.created_at,
        completedAt: item.closed_at,
        releaseId: release?.id ?? null,
        assigneeExternalId: item.assignee?.login ?? null,
        labels,
      }
    })
  }

  async statusHistory(issue: SourceIssue): Promise<SourceStatusTransition[]> {
    const transitions: SourceStatusTransition[] = [
      {
        fromStatus: null,
        toStatus: 'TODO',
        changedAt: issue.createdAt,
        actorId: issue.assigneeExternalId,
      },
    ]
    if (issue.completedAt) {
      transitions.push({
        fromStatus: 'TODO',
        toStatus: 'DONE',
        changedAt: issue.completedAt,
        actorId: issue.assigneeExternalId,
      })
    }
    return transitions
  }

  async people(): Promise<SourcePerson[]> {
    const rows = await this.request<Array<{ id: number; login: string }>>(
      `/repos/${this.owner}/${this.repo}/contributors?per_page=30`
    )
    return rows.map((c) => ({
      externalId: c.login,
      displayName: c.login,
      email: null,
    }))
  }
}
