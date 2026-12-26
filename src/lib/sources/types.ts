/**
 * Source-agnostic issue/release tracking interface.
 *
 * GitHub implements this today (`github-source.ts`). Jira (Apache public Jira
 * REST v2 or a team's Jira Cloud site) can implement the exact same interface
 * in the next build without touching the forecasting engine or Agent Network.
 */

export interface SourceRelease {
  id: string
  name: string
  publishedAt: string | null
  createdAt: string | null
  isActive: boolean
}

export interface SourceStatusTransition {
  fromStatus: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | null
  toStatus: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'
  changedAt: string
  actorId: string | null
}

export interface SourceIssue {
  externalId: string
  number: number
  title: string
  description: string | null
  status: 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  createdAt: string
  completedAt: string | null
  releaseId: string | null
  assigneeExternalId: string | null
  labels: string[]
}

export interface SourcePerson {
  externalId: string
  displayName: string
  email: string | null
  roleHint?: string
}

export interface IssueSource {
  readonly kind: 'github' | 'jira'
  listReleases(): Promise<SourceRelease[]>
  listIssues(release?: SourceRelease): Promise<SourceIssue[]>
  statusHistory(issue: SourceIssue): Promise<SourceStatusTransition[]>
  people(): Promise<SourcePerson[]>
}
