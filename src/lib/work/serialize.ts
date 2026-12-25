import type { Criterion, Decision } from './types'

export interface WorkItemWithSources {
  id: string
  title: string
  ask: string
  requesterName: string
  requesterAddress: string
  dueAt: Date | null
  status: string
  kind: string
  criteria: unknown
  decisions: unknown
  jiraKey: string | null
  repoFullName: string | null
  branch: string | null
  prUrl: string | null
  sources: {
    provider: string
    author: string
    sentAt: Date
    excerpt: string
    url: string | null
  }[]
}

export interface BriefJson {
  id: string
  title: string
  ask: string
  requester: {
    name: string
    address: string
  }
  dueAt: string | null
  status: string
  kind: string
  criteria: Criterion[]
  decisions: Decision[]
  sources: {
    provider: string
    author: string
    sentAt: string
    excerpt: string
    url: string | null
  }[]
  jiraKey: string | null
  repoFullName: string | null
  branch: string | null
  prUrl: string | null
  briefText: string
}

function clean(s: string): string {
  return s.replace(/\*\*/g, '').trim()
}

export function formatBriefText(b: Omit<BriefJson, 'briefText'>): string {
  const lines: string[] = []
  lines.push(clean(b.title))
  lines.push(
    `Requested by: ${clean(b.requester.name)}${b.requester.address ? ` (${b.requester.address})` : ''}`,
  )
  if (b.dueAt) lines.push(`Due: ${b.dueAt}`)
  if (b.jiraKey) lines.push(`Jira: ${b.jiraKey}`)
  if (b.repoFullName || b.branch) {
    lines.push(`Repo/Branch: ${[b.repoFullName, b.branch].filter(Boolean).join(' @ ')}`)
  }
  lines.push('')
  lines.push('The ask:')
  lines.push(clean(b.ask))
  lines.push('')
  lines.push('Done when:')
  if (b.criteria.length === 0) {
    lines.push('(No explicit quoted criteria yet)')
  } else {
    b.criteria.forEach((c, i) => {
      const mark =
        c.status === 'met'
          ? '[met]'
          : c.status === 'unmet'
            ? '[unmet]'
            : c.status === 'unclear'
              ? '[unclear]'
              : '[ ]'
      lines.push(`${i + 1}. ${mark} ${clean(c.text)}`)
      lines.push(`   Quote: "${clean(c.sourceQuote)}"`)
      if (c.explanation) {
        lines.push(`   Check: ${clean(c.explanation)}`)
      }
    })
  }

  if (b.decisions.length > 0) {
    lines.push('')
    lines.push('Decisions so far:')
    for (const d of b.decisions) {
      lines.push(`- ${clean(d.text)} ("${clean(d.sourceQuote)}")`)
    }
  }

  if (b.sources.length > 0) {
    lines.push('')
    lines.push('Sources:')
    for (const s of b.sources) {
      lines.push(
        `- ${s.provider} from ${s.author} (${s.sentAt})${s.url ? ` ${s.url}` : ''}`,
      )
    }
  }

  return lines.join('\n')
}

export function serializeBrief(item: WorkItemWithSources): BriefJson {
  const criteria: Criterion[] = Array.isArray(item.criteria)
    ? (item.criteria as Criterion[])
    : []
  const decisions: Decision[] = Array.isArray(item.decisions)
    ? (item.decisions as Decision[])
    : []

  const base: Omit<BriefJson, 'briefText'> = {
    id: item.id,
    title: clean(item.title),
    ask: clean(item.ask),
    requester: {
      name: clean(item.requesterName),
      address: item.requesterAddress,
    },
    dueAt: item.dueAt ? item.dueAt.toISOString() : null,
    status: item.status,
    kind: item.kind,
    criteria,
    decisions,
    sources: item.sources.map((s) => ({
      provider: s.provider,
      author: s.author,
      sentAt: s.sentAt.toISOString(),
      excerpt: s.excerpt,
      url: s.url,
    })),
    jiraKey: item.jiraKey,
    repoFullName: item.repoFullName,
    branch: item.branch,
    prUrl: item.prUrl,
  }

  return {
    ...base,
    briefText: formatBriefText(base),
  }
}
