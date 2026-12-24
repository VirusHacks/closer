/**
 * Create a Commando project from a Jira project, then run the Agent network on it.
 *
 * Live (a team's current Jira):
 *   npx tsx scripts/import-jira.ts --url https://yourteam.atlassian.net --project ABC \
 *     --email you@company.com --token-env JIRA_API_TOKEN [--owner <clerkId>]
 *
 * Replay (a past release of a public Jira, for demos and backtests):
 *   npx tsx scripts/import-jira.ts --url https://issues.apache.org/jira --project KAFKA \
 *     --jql 'project = KAFKA AND fixVersion in (3.4.0, 3.5.0, 3.6.0)' \
 *     --mode replay --current 3.6.0 --at 0.5 --name "Streaming platform 3.6" --owner <clerkId>
 *
 * The token is read from the environment variable named by --token-env, never from argv.
 * Only runs against the local PGlite database.
 */
import Module from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return
  for (const raw of fs.readFileSync(envPath, 'utf-8').split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let val = line.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1)
    if (!process.env[key]) process.env[key] = val
  }
}
loadEnvLocal()

const dbUrl = process.env.DATABASE_URL ?? ''
if (!/(127\.0\.0\.1|localhost):5433[09]/.test(dbUrl)) {
  console.error('ABORT: scripts/import-jira.ts only runs against the local PGlite database.')
  process.exit(1)
}

const origLoad = (Module as any)._load
;(Module as any)._load = function (request: string, parent: unknown, isMain: boolean) {
  if (request === 'server-only') return {}
  return origLoad.call(this, request, parent, isMain)
}

const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true'])
    return acc
  }, []),
)

async function main() {
  const { db } = await import('@/lib/db')
  const { createProjectFromJira } = await import('@/lib/integrations/jira/sync')
  const { runChain } = await import('@/lib/network/runner')

  if (!args.url || !args.project) throw new Error('Pass --url and --project')
  let owner: string | undefined = args.owner
  if (!owner) {
    // Default to the owner of the existing demo project, so the signed-in user can open it.
    const demo = await db.project.findFirst({ where: { name: 'Web app relaunch' }, select: { ownerId: true } })
    owner = demo?.ownerId
  }
  if (!owner) throw new Error('Pass --owner <clerkId>')

  const token = args['token-env'] ? process.env[args['token-env']] : undefined
  const started = Date.now()
  const result = await createProjectFromJira({
    ownerId: owner as string,
    baseUrl: args.url,
    jiraProjectKey: args.project,
    jql: args.jql,
    authType: token ? (args.email ? 'basic' : 'bearer') : 'none',
    email: args.email ?? null,
    token: token ?? null,
    projectName: args.name,
    mode: args.mode === 'replay' ? 'replay' : 'live',
    currentVersion: args.current ?? null,
    replayFraction: args.at ? Number(args.at) : 0.5,
    hourlyRate: args.rate ? Number(args.rate) : 75,
    internal: args.client !== 'true',
  })
  const chain = await runChain(result.projectId, { trigger: 'source_sync', actorId: owner, bypassDebounce: true })
  const out = { ...result, network: { chainId: chain.chainId, durationMs: chain.durationMs }, totalMs: Date.now() - started }
  console.log(JSON.stringify(out, null, 2))
  if (args.out) {
    fs.writeFileSync(args.out, JSON.stringify(out, null, 2) + '\n')
  }
  await db.$disconnect()
}

main().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
