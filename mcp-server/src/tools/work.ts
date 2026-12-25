import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { api } from '../api.js'
import {
  collectDiff,
  currentBranch,
  detectRepoFullName,
  runTests,
  switchOrCreateBranch,
} from '../git.js'

function textResult(text: string) {
  return { content: [{ type: 'text' as const, text }] }
}

function errorResult(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err)
  return { content: [{ type: 'text' as const, text: msg }], isError: true }
}

export function registerWorkTools(server: McpServer) {
  server.tool(
    'list_my_work',
    'List your open Commando work briefs (requests caught from Gmail, Slack, and Jira).',
    {},
    async () => {
      try {
        const res = await api<{
          items: {
            id: string
            title: string
            requester: string
            dueAt: string | null
            status: string
            done: number
            total: number
          }[]
        }>('/api/v1/work')

        if (!res.items || res.items.length === 0) {
          return textResult('No open work briefs.')
        }

        const lines = res.items.map(
          (i) =>
            `${i.id} | ${i.title} | from ${i.requester} | ${i.status} | ${i.done}/${i.total} done${
              i.dueAt ? ` | due ${i.dueAt}` : ''
            }`,
        )
        return textResult(lines.join('\n'))
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.tool(
    'get_brief',
    'Fetch the full work brief (the ask, quoted Done-when criteria, decisions, sources) by id.',
    {
      id: z.string().describe('Work item id from list_my_work'),
    },
    async ({ id }) => {
      try {
        const brief = await api<{ briefText: string }>(`/api/v1/work/${encodeURIComponent(id)}`)
        return textResult(brief.briefText)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.tool(
    'start_work',
    'Mark a brief as in_progress and record its branch/repo. If branch is given and does not exist locally, creates it.',
    {
      id: z.string().describe('Work item id'),
      branch: z.string().optional().describe('Git branch name to switch to or create'),
      cwd: z.string().optional().describe('Workspace directory (defaults to process.cwd())'),
    },
    async ({ id, branch, cwd }) => {
      try {
        const dir = cwd || process.cwd()
        if (branch) {
          await switchOrCreateBranch(dir, branch)
        }
        const activeBranch = branch || (await currentBranch(dir))
        const repoFullName = await detectRepoFullName(dir)

        const brief = await api<{ briefText: string }>(
          `/api/v1/work/${encodeURIComponent(id)}/start`,
          {
            method: 'POST',
            body: JSON.stringify({
              branch: activeBranch,
              repoFullName,
            }),
          },
        )
        return textResult(brief.briefText)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.tool(
    'suggest_tests',
    'Suggest unit tests directly from a brief’s Done-when points.',
    {
      id: z.string().describe('Work item id'),
      language: z.string().optional().describe('Target language (default: typescript)'),
    },
    async ({ id, language }) => {
      try {
        const tests = await api<
          { criterionId: string; testName: string; code: string }[]
        >(`/api/v1/work/${encodeURIComponent(id)}/tests`, {
          method: 'POST',
          body: JSON.stringify({ language: language || 'typescript' }),
        })

        if (!Array.isArray(tests) || tests.length === 0) {
          return textResult('No suggested tests returned for this brief.')
        }

        const formatted = tests
          .map((t) => `[${t.criterionId}] ${t.testName}\n${t.code}`)
          .join('\n\n')
        return textResult(formatted)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.tool(
    'check_my_work',
    'Collect the git diff (and optional test run) from the local workspace and check it against the brief’s Done-when criteria.',
    {
      id: z.string().describe('Work item id'),
      base: z.string().optional().describe('Git base ref (defaults to merge-base with origin/HEAD)'),
      testCommand: z.string().optional().describe('Optional shell command to run tests before checking'),
      notes: z.string().optional().describe('Optional notes for the checker'),
      cwd: z.string().optional().describe('Workspace directory (defaults to process.cwd())'),
    },
    async ({ id, base, testCommand, notes, cwd }) => {
      try {
        const dir = cwd || process.cwd()
        const { diff } = await collectDiff(dir, base)
        const testOutput = testCommand ? await runTests(dir, testCommand) : undefined

        const result = await api<{
          criteria: {
            id: string
            status: string
            evidence?: string
            explanation: string
          }[]
          summary: string
          truncated: boolean
        }>(`/api/v1/work/${encodeURIComponent(id)}/check`, {
          method: 'POST',
          body: JSON.stringify({ diff, testOutput, notes }),
        })

        const lines: string[] = [result.summary, '']
        for (const c of result.criteria) {
          const mark = c.status === 'met' ? '✓' : c.status === 'unmet' ? '✗' : '?'
          lines.push(`${mark} ${c.id} (${c.status}): ${c.explanation}`)
          if (c.evidence) lines.push(`  evidence: ${c.evidence}`)
        }
        return textResult(lines.join('\n'))
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.tool(
    'close_the_loop',
    'Draft or send the closing actions (GitHub PR, Jira In Review + comment, threaded reply). Never sends unless confirm: true.',
    {
      id: z.string().describe('Work item id'),
      confirm: z
        .boolean()
        .optional()
        .describe('Must be true to actually send. Omit or false to preview drafts.'),
      steps: z
        .object({
          pr: z.boolean().optional(),
          jira: z.boolean().optional(),
          reply: z.boolean().optional(),
          prTitle: z.string().optional(),
          prBody: z.string().optional(),
          replyBody: z.string().optional(),
        })
        .optional()
        .describe('Optional step selections and edited draft overrides'),
    },
    async ({ id, confirm, steps }) => {
      try {
        const payload = confirm
          ? { confirm: true, ...(steps ?? {}) }
          : { confirm: false }

        const res = await api<any>(`/api/v1/work/${encodeURIComponent(id)}/close`, {
          method: 'POST',
          body: JSON.stringify(payload),
        })

        if (!confirm) {
          return textResult(
            `${JSON.stringify(res, null, 2)}\n\nNothing has been sent. Call again with confirm: true to send.`,
          )
        }

        return textResult(JSON.stringify(res, null, 2))
      } catch (err) {
        return errorResult(err)
      }
    },
  )
}
