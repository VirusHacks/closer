import { descriptionText, JiraClient, type JiraIssue, type JiraVersion } from './client'
import {
  extractTransitions,
  initialStatusOf,
  isNotDelivered,
  mapIssueType,
  mapPriority,
  mapStatus,
  type CommandoIssueType,
  type CommandoPriority,
  type CommandoStatus,
  type IssueTimeline,
} from './mapping'

export interface JiraPerson {
  externalId: string
  displayName: string
  email: string | null
}

export interface JiraIssueSnapshot {
  key: string
  id: string
  url: string
  title: string
  description: string | null
  type: CommandoIssueType
  priority: CommandoPriority
  priorityName: string | null
  labels: string[]
  updatedAt: Date | null
  resolutionName: string | null
  /** Done, but resolved as Won't Fix / Duplicate / etc. */
  notDelivered: boolean
  currentStatusName: string
  assignee: JiraPerson | null
  fixVersions: Array<{ id: string; name: string }>
  timeline: IssueTimeline
}

export interface JiraProjectSnapshot {
  baseUrl: string
  deployment: 'server' | 'cloud'
  projectKey: string
  jql: string
  versions: JiraVersion[]
  issues: JiraIssueSnapshot[]
  fetchedAt: Date
}

function personOf(ref: JiraIssue['fields']['assignee']): JiraPerson | null {
  if (!ref) return null
  const externalId = ref.accountId ?? ref.key ?? ref.name
  if (!externalId) return null
  return { externalId, displayName: ref.displayName ?? externalId, email: ref.emailAddress ?? null }
}

export function toIssueSnapshot(
  issue: JiraIssue,
  categoryByName: Map<string, string>,
  categoryById: Map<string, string>,
  browseUrl: (key: string) => string,
): JiraIssueSnapshot {
  const f = issue.fields
  const lookup = (name: string, id?: string | null) =>
    (id ? categoryById.get(id) : undefined) ?? categoryByName.get(name.toLowerCase())
  const currentCategory = f.status.statusCategory?.key ?? lookup(f.status.name, f.status.id)
  const currentStatus: CommandoStatus = mapStatus(currentCategory, f.status.name)
  const transitions = extractTransitions(issue.changelog?.histories ?? [], lookup)
  const resolutionName = f.resolution?.name ?? null
  return {
    key: issue.key,
    id: issue.id,
    url: browseUrl(issue.key),
    title: (f.summary ?? issue.key).slice(0, 200),
    description: descriptionText(f.description)?.slice(0, 4000) ?? null,
    type: mapIssueType(f.issuetype?.name, f.issuetype?.subtask ?? false),
    priority: mapPriority(f.priority?.name),
    priorityName: f.priority?.name ?? null,
    labels: f.labels ?? [],
    updatedAt: f.updated ? new Date(f.updated) : null,
    resolutionName,
    notDelivered: currentStatus === 'DONE' && isNotDelivered(resolutionName),
    currentStatusName: f.status.name,
    assignee: personOf(f.assignee),
    fixVersions: (f.fixVersions ?? []).map((v) => ({ id: v.id, name: v.name })),
    timeline: {
      createdAt: new Date(f.created),
      initialStatus: initialStatusOf(transitions, currentStatus),
      transitions,
      currentStatus,
      resolvedAt: f.resolutiondate ? new Date(f.resolutiondate) : null,
    },
  }
}

/** Reads one Jira project (or JQL filter) with full status history. */
export async function fetchJiraSnapshot(
  client: JiraClient,
  input: { projectKey: string; jql?: string; limit?: number },
): Promise<JiraProjectSnapshot> {
  const deployment = await client.detectDeployment()
  const jql = input.jql?.trim() || `project = "${input.projectKey}" ORDER BY created ASC`
  const [statuses, versions, issues] = await Promise.all([
    client.statuses(),
    client.versions(input.projectKey),
    client.searchAll(jql, { limit: input.limit }),
  ])
  const categoryByName = new Map(statuses.map((s) => [s.name.toLowerCase(), s.statusCategory.key]))
  const categoryById = new Map(statuses.map((s) => [s.id, s.statusCategory.key]))
  return {
    baseUrl: client.baseUrl,
    deployment,
    projectKey: input.projectKey,
    jql,
    versions,
    issues: issues.map((i) => toIssueSnapshot(i, categoryByName, categoryById, (k) => client.browseUrl(k))),
    fetchedAt: new Date(),
  }
}
