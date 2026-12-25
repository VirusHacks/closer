import { describe, expect, it, vi } from 'vitest'
import { JiraClient, descriptionText, normaliseBaseUrl } from './client'
import {
  completedAt,
  extractTransitions,
  initialStatusOf,
  isNotDelivered,
  mapIssueType,
  mapPriority,
  mapStatus,
  startedAt,
  statusAt,
  type IssueTimeline,
} from './mapping'
import { toIssueSnapshot, type JiraProjectSnapshot } from './snapshot'
import { incrementalJql, planReplay, primaryVersion } from '@/lib/integrations/jira/sync'

const categories = new Map([
  ['open', 'new'],
  ['reopened', 'new'],
  ['in progress', 'indeterminate'],
  ['patch available', 'indeterminate'],
  ['resolved', 'done'],
  ['closed', 'done'],
])
const lookup = (name: string) => categories.get(name.toLowerCase())

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
}

describe('Jira mapping', () => {
  it('maps statuses through their category, with review-like statuses as IN_REVIEW', () => {
    expect(mapStatus('new', 'Open')).toBe('TODO')
    expect(mapStatus('indeterminate', 'In Progress')).toBe('IN_PROGRESS')
    expect(mapStatus('indeterminate', 'Patch Available')).toBe('IN_REVIEW')
    expect(mapStatus('indeterminate', 'Code Review')).toBe('IN_REVIEW')
    expect(mapStatus('done', 'Resolved')).toBe('DONE')
    expect(mapStatus(undefined, 'Closed')).toBe('DONE')
  })

  it('maps priorities, types and non-delivery resolutions', () => {
    expect(mapPriority('Blocker')).toBe('CRITICAL')
    expect(mapPriority('Critical')).toBe('HIGH')
    expect(mapPriority('Major')).toBe('MEDIUM')
    expect(mapPriority('Minor')).toBe('LOW')
    expect(mapPriority('Highest')).toBe('CRITICAL')
    expect(mapIssueType('Bug')).toBe('BUG')
    expect(mapIssueType('Improvement')).toBe('TASK')
    expect(mapIssueType('Sub-task', true)).toBe('SUBTASK')
    expect(isNotDelivered("Won't Fix")).toBe(true)
    expect(isNotDelivered('Duplicate')).toBe(true)
    expect(isNotDelivered('Fixed')).toBe(false)
  })

  it('reconstructs status, start and completion at any point in time from the changelog', () => {
    const transitions = extractTransitions(
      [
        { created: '2023-03-21T10:00:00Z', items: [{ field: 'status', fromString: 'Open', toString: 'In Progress' }] },
        { created: '2023-04-01T10:00:00Z', items: [{ field: 'assignee', fromString: null, toString: 'x' }] },
        { created: '2023-04-10T10:00:00Z', items: [{ field: 'status', fromString: 'In Progress', toString: 'Patch Available' }] },
        { created: '2023-06-23T10:00:00Z', items: [{ field: 'status', fromString: 'Patch Available', toString: 'Resolved' }] },
        { created: '2023-07-01T10:00:00Z', items: [{ field: 'status', fromString: 'Resolved', toString: 'Closed' }] },
      ],
      lookup,
    )
    // Resolved -> Closed does not change the Commando status, so it is dropped.
    expect(transitions.map((t) => t.toStatus)).toEqual(['IN_PROGRESS', 'IN_REVIEW', 'DONE'])
    const t: IssueTimeline = {
      createdAt: new Date('2023-01-01T00:00:00Z'),
      initialStatus: initialStatusOf(transitions, 'DONE'),
      transitions,
      currentStatus: 'DONE',
      resolvedAt: new Date('2023-06-23T10:00:00Z'),
    }
    expect(statusAt(t, new Date('2022-12-01'))).toBeNull()
    expect(statusAt(t, new Date('2023-02-01'))).toBe('TODO')
    expect(statusAt(t, new Date('2023-04-05'))).toBe('IN_PROGRESS')
    expect(statusAt(t, new Date('2023-05-01'))).toBe('IN_REVIEW')
    expect(statusAt(t, new Date('2023-08-01'))).toBe('DONE')
    expect(completedAt(t, new Date('2023-05-01'))).toBeNull()
    expect(completedAt(t, new Date('2023-08-01'))?.toISOString()).toBe('2023-06-23T10:00:00.000Z')
    expect(startedAt(t, new Date('2023-08-01'))?.toISOString()).toBe('2023-03-21T10:00:00.000Z')
  })

  it('treats issues created already resolved (no transitions) as done at their resolution date', () => {
    const t: IssueTimeline = {
      createdAt: new Date('2023-01-01'),
      initialStatus: initialStatusOf([], 'DONE'),
      transitions: [],
      currentStatus: 'DONE',
      resolvedAt: new Date('2023-02-01'),
    }
    expect(statusAt(t, new Date('2023-01-15'))).toBe('TODO')
    expect(statusAt(t, new Date('2023-03-01'))).toBe('DONE')
    expect(completedAt(t, new Date('2023-03-01'))?.toISOString()).toBe(new Date('2023-02-01').toISOString())
  })

  it('reads plain text from Jira Cloud rich-text descriptions', () => {
    expect(descriptionText('plain')).toBe('plain')
    expect(
      descriptionText({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello ' }, { type: 'text', text: 'world' }] }] }),
    ).toBe('Hello world')
  })
})

describe('Jira client', () => {
  it('normalises pasted URLs and refuses plain http', () => {
    expect(normaliseBaseUrl('issues.apache.org/jira/browse/KAFKA-1')).toBe('https://issues.apache.org/jira')
    expect(normaliseBaseUrl('https://acme.atlassian.net/jira/software/projects/ABC/boards/1')).toBe('https://acme.atlassian.net')
    expect(() => normaliseBaseUrl('http://jira.example.com')).toThrow(/https/)
  })

  it('pages Jira Server search with startAt and fetches full changelogs when truncated', async () => {
    const calls: string[] = []
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      const u = String(url)
      calls.push(u.replace('https://jira.example.com', ''))
      if (u.includes('/search?')) {
        const startAt = Number(new URL(u).searchParams.get('startAt'))
        const issues = startAt === 0
          ? Array.from({ length: 100 }, (_, i) => ({ id: String(i), key: `A-${i}`, fields: { summary: 's', status: { name: 'Open' }, created: '2023-01-01' }, changelog: { total: 0, histories: [] } }))
          : [{ id: '100', key: 'A-100', fields: { summary: 's', status: { name: 'Open' }, created: '2023-01-01' }, changelog: { total: 3, histories: [] } }]
        return jsonResponse({ total: 101, maxResults: 100, issues })
      }
      if (u.includes('/issue/A-100')) return jsonResponse({ id: '100', key: 'A-100', fields: {}, changelog: { histories: [{ created: '2023-01-02', items: [] }, { created: '2023-01-03', items: [] }, { created: '2023-01-04', items: [] }] } })
      throw new Error(`unexpected ${u}`)
    })
    const client = new JiraClient({ baseUrl: 'https://jira.example.com', deployment: 'server', fetchImpl: fetchImpl as unknown as typeof fetch })
    const issues = await client.searchAll('project = A')
    expect(issues).toHaveLength(101)
    expect(calls.filter((c) => c.startsWith('/rest/api/2/search'))).toHaveLength(2)
    expect(issues[100].changelog?.histories).toHaveLength(3)
  })

  it('pages Jira Cloud search with nextPageToken on /rest/api/3/search/jql and sends basic auth', async () => {
    const seen: Array<{ url: string; auth: string | null }> = []
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: Parameters<typeof fetch>[1]) => {
      const u = String(url)
      seen.push({ url: u, auth: (init?.headers as Record<string, string>)?.Authorization ?? null })
      const token = new URL(u).searchParams.get('nextPageToken')
      const page = (key: string) => ({ id: key, key, fields: { summary: 's', status: { name: 'Open' }, created: '2023-01-01' } })
      return token ? jsonResponse({ issues: [page('B-2')], isLast: true }) : jsonResponse({ issues: [page('B-1')], nextPageToken: 'abc', isLast: false })
    })
    const client = new JiraClient({
      baseUrl: 'https://acme.atlassian.net',
      auth: { type: 'basic', email: 'pm@acme.test', token: 'secret' },
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    const issues = await client.searchAll('project = B')
    expect(issues.map((i) => i.key)).toEqual(['B-1', 'B-2'])
    expect(seen[0].url).toContain('/rest/api/3/search/jql?')
    expect(seen[1].url).toContain('nextPageToken=abc')
    expect(seen[0].auth).toBe(`Basic ${Buffer.from('pm@acme.test:secret').toString('base64')}`)
  })

  it('retries 429 honouring Retry-After, then surfaces a clear error on 401', async () => {
    const sleeps: number[] = []
    let n = 0
    const fetchImpl = vi.fn(async () => {
      n++
      if (n === 1) return jsonResponse({}, 429, { 'retry-after': '2' })
      if (n === 2) return jsonResponse([{ id: '1', name: 'Open', statusCategory: { key: 'new' } }])
      return jsonResponse({ errorMessages: ['Bad token'] }, 401)
    })
    const client = new JiraClient({
      baseUrl: 'https://jira.example.com',
      deployment: 'server',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      sleep: async (ms) => {
        sleeps.push(ms)
      },
    })
    expect(await client.statuses()).toHaveLength(1)
    expect(sleeps).toEqual([2000])
    await expect(client.versions('A')).rejects.toThrow(/rejected the credentials.*Bad token/)
  })

  it('moves fixVersions with a single update request (write-back)', async () => {
    const bodies: unknown[] = []
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: Parameters<typeof fetch>[1]) => {
      bodies.push(JSON.parse(String(init?.body)))
      return new Response(null, { status: 204 })
    })
    const client = new JiraClient({ baseUrl: 'https://acme.atlassian.net', deployment: 'cloud', fetchImpl: fetchImpl as unknown as typeof fetch })
    await client.moveFixVersion('ABC-7', '2.4', 'Next release')
    expect(fetchImpl.mock.calls[0][0]).toBe('https://acme.atlassian.net/rest/api/3/issue/ABC-7')
    expect(fetchImpl.mock.calls[0][1]?.method).toBe('PUT')
    expect(bodies[0]).toEqual({ update: { fixVersions: [{ remove: { name: '2.4' } }, { add: { name: 'Next release' } }] } })
  })

  it('transitions an issue by target status name and returns false when no transition matches', async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = []
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: Parameters<typeof fetch>[1]) => {
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      calls.push({ url: String(url), method, body })
      if (method === 'GET') {
        return jsonResponse({
          transitions: [
            { id: '21', name: 'Start Review', to: { name: 'In Review' } },
            { id: '31', name: 'Close', to: { name: 'Done' } },
          ],
        })
      }
      return new Response(null, { status: 204 })
    })

    const client = new JiraClient({
      baseUrl: 'https://northwind.atlassian.net',
      deployment: 'cloud',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    const moved = await client.transitionTo('NW-42', 'in review')
    expect(moved).toBe(true)
    expect(calls[1]).toEqual({
      url: 'https://northwind.atlassian.net/rest/api/3/issue/NW-42/transitions',
      method: 'POST',
      body: { transition: { id: '21' } },
    })

    const missing = await client.transitionTo('NW-42', 'Archived')
    expect(missing).toBe(false)
  })

  it('addComment sends ADF for cloud and plain string body for server', async () => {
    const bodies: unknown[] = []
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: Parameters<typeof fetch>[1]) => {
      bodies.push(JSON.parse(String(init?.body)))
      return jsonResponse({ id: '10001' }, 201)
    })

    const cloud = new JiraClient({
      baseUrl: 'https://northwind.atlassian.net',
      deployment: 'cloud',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    await cloud.addComment('NW-42', 'PR ready: https://github.com/acme/web/pull/7')
    expect(bodies[0]).toEqual({
      body: {
        type: 'doc',
        version: 1,
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'PR ready: https://github.com/acme/web/pull/7' }],
          },
        ],
      },
    })

    const server = new JiraClient({
      baseUrl: 'https://jira.example.com',
      deployment: 'server',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })
    await server.addComment('NW-42', 'PR ready: https://github.com/acme/web/pull/7')
    expect(bodies[1]).toEqual({
      body: 'PR ready: https://github.com/acme/web/pull/7',
    })
  })
})

describe('Jira sync planning', () => {
  const versions = [
    { id: '1', name: '3.5.0', released: true, releaseDate: '2023-06-15' },
    { id: '2', name: '3.5.1', released: true, releaseDate: '2023-07-21' },
    { id: '3', name: '3.6.0', released: true, releaseDate: '2023-10-10' },
  ]
  const issue = (key: string, fix: string[], doneAt: string) =>
    toIssueSnapshot(
      {
        id: key,
        key,
        fields: {
          summary: key,
          status: { name: 'Resolved', statusCategory: { key: 'done' } },
          created: '2023-01-01T00:00:00Z',
          resolution: { name: 'Fixed' },
          resolutiondate: doneAt,
          fixVersions: fix.map((id) => ({ id, name: versions.find((v) => v.id === id)!.name })),
        },
        changelog: { histories: [{ created: doneAt, items: [{ field: 'status', fromString: 'Open', toString: 'Resolved' }] }] },
      },
      categories,
      new Map(),
      (k) => `https://jira.example.com/browse/${k}`,
    )

  it('assigns an issue to the release it first shipped in', () => {
    const map = new Map(versions.map((v) => [v.id, v]))
    expect(primaryVersion(issue('K-1', ['3', '2'], '2023-07-01T00:00:00Z'), map)?.name).toBe('3.5.1')
  })

  it('replays between the previous release and the ship date, ignoring late housekeeping', () => {
    const snapshot: JiraProjectSnapshot = {
      baseUrl: 'https://jira.example.com',
      deployment: 'server',
      projectKey: 'K',
      jql: 'project = K',
      versions,
      fetchedAt: new Date(),
      issues: [
        issue('K-1', ['2'], '2023-07-10T00:00:00Z'),
        issue('K-2', ['3'], '2023-08-01T00:00:00Z'),
        issue('K-3', ['3'], '2023-09-20T00:00:00Z'),
        issue('K-4', ['3'], '2024-05-01T00:00:00Z'), // resolved months after 3.6.0 shipped
      ],
    }
    const plan = planReplay(snapshot, '3.6.0', 0.5)
    expect(plan.start.toISOString().slice(0, 10)).toBe('2023-07-21')
    expect(plan.end.toISOString().slice(0, 10)).toBe('2023-10-10')
    expect(plan.replayAt.toISOString()).toBe('2023-08-30T12:00:00.000Z')
  })

  it('narrows JQL to recent updates for incremental syncs', () => {
    expect(incrementalJql('project = ABC ORDER BY created ASC', 25)).toBe('(project = ABC) AND updated >= -25m ORDER BY updated ASC')
  })
})
