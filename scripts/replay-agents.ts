/**
 * Agent test on public Apache Jira: does the arbiter's pick differ from the simplest plan, and does it protect bugs?
 * Protocol: docs/validation/protocol.md. Needs a throwaway DATABASE_URL (never a real one).
 *   npx tsx scripts/replay-agents.ts <replays.json> <out.json> <shard> <shards>
 */
import Module from 'node:module'
import fs from 'node:fs'
const orig = (Module as any)._load
;(Module as any)._load = function (r: string, p: unknown, m: boolean) { return r === 'server-only' ? {} : orig.call(this, r, p, m) }
if (!/127\.0\.0\.1|localhost/.test(process.env.DATABASE_URL ?? '')) throw new Error('Use a throwaway local database')

const [, , input, output, shard, shards] = process.argv
interface Replay { project: string; current: string; versions: string[] }

async function main() {
  const { db } = await import('@/lib/db')
  const { createProjectFromJira } = await import('@/lib/integrations/jira/sync')
  const { runChain } = await import('@/lib/network/runner')
  await db.user.create({ data: { clerkId: 'u1', email: 'u1@example.test', name: 'Owner' } })
  const replays = (JSON.parse(fs.readFileSync(input, 'utf8')) as Replay[]).filter((_, i) => i % Number(shards) === Number(shard))
  const rows: any[] = []
  for (const r of replays) {
    const name = `${r.project} ${r.current}`
    try {
      const res: any = await createProjectFromJira({
        ownerId: 'u1', baseUrl: 'https://issues.apache.org/jira', jiraProjectKey: r.project,
        jql: `project = ${r.project} AND fixVersion in (${r.versions.map((v) => `"${v}"`).join(', ')}) ORDER BY created ASC`,
        authType: 'none', email: null, token: null, projectName: name, mode: 'replay', currentVersion: r.current,
        replayFraction: 0.5, hourlyRate: 75, internal: true,
      } as any)
      const pid = res.projectId
      const run = async () => {
        await runChain(pid, { trigger: 'manual', actorId: 'u1', bypassDebounce: true })
        const [arb, fc] = await Promise.all(['ARBITRATED', 'FORECAST_UPDATED'].map((type) =>
          db.networkEvent.findFirst({ where: { projectId: pid, type: type as any }, orderBy: { createdAt: 'desc' } })))
        return { arb: arb?.payload as any, fc: fc?.payload as any }
      }
      const one = await run()
      if (!one.arb) { rows.push({ name, fetched: res.stats.fetched, odds: one.fc?.onTimeProbability ?? null, status: 'no plan needed or no forecast', forecast: one.fc?.status }); continue }
      const decisions = await db.agentDecision.findMany({ where: { projectId: pid } })
      const protectedIn = async (planId: string) => {
        const d = decisions.find((x) => (x.actionPayload as any)?.optionId === planId)
        const ids = ((d?.actionPayload as any)?.targetIssueIds ?? []) as string[]
        const issues = ids.length ? await db.issue.findMany({ where: { id: { in: ids } }, select: { type: true, priority: true } }) : []
        return { cut: ids.length, bugs: issues.filter((i) => i.type === 'BUG').length, protected: issues.filter((i) => i.type === 'BUG' || i.priority === 'HIGH' || i.priority === 'CRITICAL').length }
      }
      const simplest = one.arb.ranking.find((p: any) => p.planId.startsWith('cut') && p.proposedBy === 'OPTIONS')
      const pick = one.arb.ranking.find((p: any) => p.planId === one.arb.winnerPlanId)
      const two = await run()
      rows.push({
        name, status: 'ok', fetched: res.stats.fetched, open: one.fc.remainingItems, odds: one.fc.onTimeProbability, calibrated: one.fc.calibrationApplied,
        simplest: simplest ? { name: simplest.planName, ...(await protectedIn(simplest.planId)) } : null,
        pick: pick ? { name: pick.planName, id: pick.planId, proposedBy: pick.proposedBy, objections: pick.objections, ...(await protectedIn(pick.planId)) } : null,
        same: two.arb?.winnerPlanId === one.arb.winnerPlanId && two.arb?.winnerName === one.arb.winnerName,
      })
    } catch (e) { rows.push({ name, status: 'failed', error: String(e).slice(0, 200) }) }
    fs.writeFileSync(output, JSON.stringify(rows, null, 1))
  }
  fs.writeFileSync(output, JSON.stringify(rows, null, 1))
  await db.$disconnect()
}
main().catch((e) => { console.error(e); process.exit(1) })
