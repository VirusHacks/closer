import { JiraClient, type JiraClientOptions } from './jira/client'
import { completedAt, statusAt } from './jira/mapping'
import { fetchJiraSnapshot, type JiraProjectSnapshot } from './jira/snapshot'
import type { IssueSource, SourceIssue, SourcePerson, SourceRelease, SourceStatusTransition } from './types'

export interface JiraSourceConfig extends JiraClientOptions {
  projectKey: string
  jql?: string
}

/**
 * Jira implementation of `IssueSource` (Jira Server/Data Center REST v2 and Jira Cloud REST v3).
 * Releases are Jira fixVersions. The full importer lives in `src/lib/integrations/jira`.
 */
export class JiraIssueSource implements IssueSource {
  readonly kind = 'jira' as const
  private readonly client: JiraClient
  private snapshotPromise: Promise<JiraProjectSnapshot> | null = null

  constructor(private readonly config: JiraSourceConfig) {
    this.client = new JiraClient(config)
  }

  snapshot(): Promise<JiraProjectSnapshot> {
    this.snapshotPromise ??= fetchJiraSnapshot(this.client, { projectKey: this.config.projectKey, jql: this.config.jql })
    return this.snapshotPromise
  }

  async listReleases(): Promise<SourceRelease[]> {
    const snap = await this.snapshot()
    const firstUnreleased = snap.versions.find((v) => !v.released && !v.archived)
    return snap.versions.map((v) => ({
      id: v.id,
      name: v.name,
      publishedAt: v.released && v.releaseDate ? new Date(v.releaseDate).toISOString() : null,
      createdAt: v.startDate ? new Date(v.startDate).toISOString() : null,
      isActive: v.id === firstUnreleased?.id,
    }))
  }

  async listIssues(release?: SourceRelease): Promise<SourceIssue[]> {
    const snap = await this.snapshot()
    const now = new Date()
    return snap.issues
      .filter((i) => !release || i.fixVersions.some((v) => v.id === release.id))
      .map((i) => {
        const num = Number(i.key.split('-').pop())
        return {
          externalId: i.key,
          number: Number.isFinite(num) ? num : 0,
          title: i.title,
          description: i.description,
          status: statusAt(i.timeline, now) ?? i.timeline.currentStatus,
          priority: i.priority,
          createdAt: i.timeline.createdAt.toISOString(),
          completedAt: completedAt(i.timeline, now)?.toISOString() ?? null,
          releaseId: i.fixVersions[0]?.id ?? null,
          assigneeExternalId: i.assignee?.externalId ?? null,
          labels: i.labels,
        }
      })
  }

  async statusHistory(issue: SourceIssue): Promise<SourceStatusTransition[]> {
    const snap = await this.snapshot()
    const found = snap.issues.find((i) => i.key === issue.externalId)
    return (found?.timeline.transitions ?? []).map((t) => ({
      fromStatus: t.fromStatus,
      toStatus: t.toStatus,
      changedAt: t.changedAt.toISOString(),
      actorId: t.actorExternalId,
    }))
  }

  async people(): Promise<SourcePerson[]> {
    const snap = await this.snapshot()
    const byId = new Map<string, SourcePerson>()
    for (const i of snap.issues) {
      if (i.assignee && !byId.has(i.assignee.externalId)) {
        byId.set(i.assignee.externalId, {
          externalId: i.assignee.externalId,
          displayName: i.assignee.displayName,
          email: i.assignee.email,
        })
      }
    }
    return Array.from(byId.values())
  }
}
