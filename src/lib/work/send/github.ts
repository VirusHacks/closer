import { Octokit } from '@octokit/rest'
import { githubTokenFor } from '@/lib/workflow/live-steps'
import type { BriefJson } from '../serialize'

export function prBody(item: BriefJson): string {
  const lines: string[] = []
  lines.push(`Requested by ${item.requester.name}`)
  lines.push('')
  lines.push(item.ask)
  lines.push('')
  lines.push('### Done when')
  if (item.criteria.length === 0) {
    lines.push('- [x] Request addressed')
  } else {
    for (const c of item.criteria) {
      const box = c.status === 'met' ? '[x]' : '[ ]'
      lines.push(`- ${box} ${c.text}`)
    }
  }

  if (item.jiraKey) {
    lines.push('')
    lines.push(`Jira: ${item.jiraKey}`)
  }

  if (item.sources.length > 0) {
    lines.push('')
    lines.push('Sources:')
    for (const s of item.sources) {
      if (s.url) {
        lines.push(`- ${s.provider} (${s.author}): ${s.url}`)
      } else {
        lines.push(`- ${s.provider} (${s.author})`)
      }
    }
  }

  return lines.join('\n')
}

export interface OpenPullRequestParams {
  repoFullName: string
  head: string
  base?: string
  title: string
  body: string
}

export interface OpenPullRequestDeps {
  octokit?: {
    repos: {
      get: (params: { owner: string; repo: string }) => Promise<{ data: { default_branch?: string } }>
    }
    pulls: {
      create: (params: {
        owner: string
        repo: string
        title: string
        head: string
        base: string
        body: string
      }) => Promise<{ data: { html_url: string; number: number } }>
    }
  }
}

export async function openPullRequest(
  userId: string,
  p: OpenPullRequestParams,
  deps?: OpenPullRequestDeps,
): Promise<{ url: string; number: number }> {
  const [owner, repo] = p.repoFullName.split('/')
  if (!owner || !repo) {
    throw new Error(`Invalid repository name: ${p.repoFullName}`)
  }

  const octokit =
    deps?.octokit ??
    new Octokit({
      auth: (await githubTokenFor(userId)).token,
    })

  let base = p.base?.trim()
  if (!base) {
    const repoInfo = await octokit.repos.get({ owner, repo })
    base = repoInfo.data.default_branch || 'main'
  }

  const created = await octokit.pulls.create({
    owner,
    repo,
    title: p.title,
    head: p.head,
    base,
    body: p.body,
  })

  return {
    url: created.data.html_url,
    number: created.data.number,
  }
}
