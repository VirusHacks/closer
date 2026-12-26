/**
 * Import a real public GitHub project's delivery history as a replayable demo project.
 *
 *   GITHUB_TOKEN=$(gh auth token) DATABASE_URL=... npx tsx scripts/import-github-demo.ts \
 *     [--repo mattermost/mattermost-webapp] [--from v7.3.0] [--current v7.7.0] [--at 0.5]
 *     [--owner <clerkId> --owner-email <email> --owner-name <name>] [--name "Project name"] [--internal]
 *
 * What is real: every work item, when it was created and when it was finished
 * (merged PRs and completed issues), and which release it shipped in. Each release
 * milestone becomes a sprint. The "current" release is replayed from its halfway
 * point, so the team's real later progress is the known outcome.
 *
 * What is shifted: all timestamps move by one constant offset so the replay point
 * is today. Every interval between events is unchanged.
 *
 * Planned scope: open-source releases attach most items late, but a client project
 * agrees its scope up front. So the current release's final contents are treated as
 * the plan at the replay point: items written after it are imported as planned to-dos
 * created at the replay point. History, pace and the real finish date are unchanged.
 *
 * What is illustrative (scenario inputs, stated in the project description):
 * team hourly rates, the contract value, the budget, and the promised date,
 * which is set to the date a spreadsheet would give (work left / average pace).
 *
 * Writes docs/demo-replay.json with the replay facts (promise vs. what really happened).
 */

import fs from 'node:fs'
import path from 'node:path'
import { db } from '../src/lib/db'
import { withStatusChangeContext } from '../src/lib/issue-status/transitions'
import { startOfIsoWeek, weeklyThroughput, WEEK_MS, DAY_MS } from '../src/lib/forecast/throughput'

const args = Object.fromEntries(
  process.argv.slice(2).reduce<[string, string][]>((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] ?? ''])
    return acc
  }, []),
)
const REPO = args.repo || 'mattermost/mattermost-webapp'
const FROM = args.from || 'v7.3.0'
const CURRENT = args.current || 'v7.7.0'
const OWNER = args.owner || 'demo-owner'
const OWNER_EMAIL = args['owner-email'] || `${OWNER}@example.test`
const OWNER_NAME = args['owner-name'] || 'Demo owner'
const REPLAY_FRACTION = Number(args.at || 0.5)
const PROJECT_NAME = args.name || ''
// --internal: an in-house product team (no client contract): budget only, so cost and budget risk show and margin does not.
const INTERNAL = process.argv.includes('--internal')
const TOKEN = process.env.GITHUB_TOKEN
const CACHE_DIR = path.join(process.cwd(), '.cache', 'backtest')

interface GhMilestone { number: number; title: string; created_at: string; closed_at: string | null }
interface GhItem {
  number: number
  title: string
  created_at: string
  closed_at: string | null
  state: 'open' | 'closed'
  state_reason?: string | null
  pull_request?: { merged_at: string | null }
  labels?: { name: string }[]
}

async function gh<T>(endpoint: string): Promise<T> {
  fs.mkdirSync(CACHE_DIR, { recursive: true })
  const file = path.join(CACHE_DIR, endpoint.replace(/[^a-z0-9]+/gi, '_') + '.json')
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) as T
  const res = await fetch(`https://api.github.com/${endpoint}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'forecast-demo-import', ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}) },
  })
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${endpoint}`)
  const data = (await res.json()) as T
  fs.writeFileSync(file, JSON.stringify(data))
  return data
}

async function milestoneItems(number: number): Promise<GhItem[]> {
  const all: GhItem[] = []
  for (let page = 1; page <= 5; page++) {
    const batch = await gh<GhItem[]>(`repos/${REPO}/issues?milestone=${number}&state=all&per_page=100&page=${page}`)
    all.push(...batch)
    if (batch.length < 100) break
  }
  return all
}

function deliveredAt(item: GhItem): Date | null {
  if (item.state !== 'closed' || !item.closed_at) return null
  if (item.pull_request) return item.pull_request.merged_at ? new Date(item.pull_request.merged_at) : null
  if (item.state_reason === 'not_planned') return null
  return new Date(item.closed_at)
}

function versionKey(title: string): number {
  const m = title.match(/v(\d+)\.(\d+)\.(\d+)/)
  return m ? Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]) : -1
}

async function main() {
  const all = await gh<GhMilestone[]>(`repos/${REPO}/milestones?state=closed&per_page=100&sort=due_on&direction=desc`)
  const lo = versionKey(FROM)
  const hi = versionKey(CURRENT)
  const milestones = all
    .filter((m) => m.closed_at && versionKey(m.title) >= lo && versionKey(m.title) <= hi)
    .sort((a, b) => versionKey(a.title) - versionKey(b.title))
  const current = milestones.find((m) => m.title.startsWith(CURRENT))
  if (!current) throw new Error(`Milestone ${CURRENT} not found in ${REPO}`)

  const itemsBy = new Map<number, GhItem[]>()
  for (const m of milestones) itemsBy.set(m.number, (await milestoneItems(m.number)).filter((i) => deliveredAt(i)))

  // Replay point: REPLAY_FRACTION of the way through the current release.
  const cur = itemsBy.get(current.number)!
  const curStart = new Date(current.created_at).getTime()
  const curEnd = Math.max(...cur.map((i) => deliveredAt(i)!.getTime()))
  const replayAt = new Date(curStart + REPLAY_FRACTION * (curEnd - curStart))
  const offset = Date.now() - replayAt.getTime()
  const shift = (d: Date | string) => new Date(new Date(d).getTime() + offset)

  // Team pace at the replay point (real), for the spreadsheet promise.
  const delivered = Array.from(itemsBy.values()).flat().map((i) => deliveredAt(i)!)
  const history = weeklyThroughput(delivered, { asOf: replayAt, weeks: 12 }).map((b) => b.completed)
  const mean = history.reduce((a, b) => a + b, 0) / history.length
  // Planned scope at the replay point = everything the release eventually shipped that was not done yet.
  const remainingCurrent = cur.filter((i) => deliveredAt(i)!.getTime() > replayAt.getTime()).length
  const spreadsheetWeeks = remainingCurrent / Math.max(mean, 0.1)
  const promised = new Date(replayAt.getTime() + spreadsheetWeeks * WEEK_MS)

  // Illustrative economics: 5-person agency team, priced at 20% margin on the spreadsheet plan.
  const team = [
    { id: `${OWNER}`, name: null as string | null, rate: 95 },
    { id: 'demo-dev-1', name: 'Asha (demo)', rate: 75 },
    { id: 'demo-dev-2', name: 'Marco (demo)', rate: 70 },
    { id: 'demo-dev-3', name: 'Lena (demo)', rate: 65 },
    { id: 'demo-dev-4', name: 'Ravi (demo)', rate: 60 },
  ]
  const weeklyCost = team.reduce((s, m) => s + m.rate * 40, 0)
  const historyStart = new Date(Math.min(...milestones.map((m) => new Date(m.created_at).getTime())))
  const plannedWeeks = (promised.getTime() - historyStart.getTime()) / WEEK_MS
  const budget = Math.round((weeklyCost * plannedWeeks) / 1000) * 1000
  const contractValue = Math.round((budget * 1.25) / 1000) * 1000

  const key = `MM${String(Date.now()).slice(-4)}`
  const description =
    `Replay of ${REPO} releases ${FROM} to ${CURRENT}. Work items and completion times are real (merged PRs and completed issues), ` +
    `shifted so that ${Math.round(REPLAY_FRACTION * 100)}% through ${CURRENT} is today; ${CURRENT}'s final contents are treated as its planned scope. Team rates, ${INTERNAL ? '' : 'contract value, '}budget and the ` +
    `promised date (work left divided by average pace) are illustrative.`

  for (const m of team) {
    const isOwner = m.id === OWNER
    await db.user.upsert({
      where: { clerkId: m.id },
      update: {},
      create: {
        clerkId: m.id,
        email: isOwner ? OWNER_EMAIL : `${m.id}@example.test`,
        name: isOwner ? OWNER_NAME : m.name ?? m.id,
      },
    })
  }
  const project = await db.project.create({
    data: {
      name: PROJECT_NAME || `Client portal (replay of ${REPO.split('/')[1]} ${CURRENT})`,
      key,
      description,
      ownerId: OWNER,
      createdAt: shift(historyStart),
      contractType: INTERNAL ? 'INTERNAL' : 'FIXED_PRICE',
      contractValue: INTERNAL ? null : contractValue,
      totalBudget: budget,
      budgetStartDate: shift(historyStart),
      targetDate: (() => {
        const p = shift(promised)
        return new Date(Date.UTC(p.getUTCFullYear(), p.getUTCMonth(), p.getUTCDate()))
      })(),
    },
  })
  for (const m of team.slice(1)) {
    await db.projectMember.create({ data: { projectId: project.id, userId: m.id, role: 'MEMBER' } })
  }
  for (const m of team) {
    await db.resourceAllocation.create({
      data: { projectId: project.id, userId: m.id, hourlyRate: m.rate, allocatedHours: 40, totalCapacityHours: 40, availableHours: 0 },
    })
  }

  let number = 1
  let created = 0
  await withStatusChangeContext({ source: 'IMPORT' }, async () => {
    for (const m of milestones) {
      const items = itemsBy.get(m.number)!
      const finishedBeforeReplay = items.every((i) => deliveredAt(i)!.getTime() <= replayAt.getTime())
      const sprint = await db.sprint.create({
        data: {
          projectId: project.id,
          name: m.title,
          status: finishedBeforeReplay ? 'COMPLETED' : 'ACTIVE',
          startDate: shift(m.created_at),
          endDate: finishedBeforeReplay ? shift(new Date(Math.max(...items.map((i) => deliveredAt(i)!.getTime())))) : null,
        },
      })
      for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx]
        const doneAt = deliveredAt(it)!
        let createdAt = new Date(it.created_at)
        if (createdAt.getTime() > replayAt.getTime()) {
          // Later releases did not exist yet; the current release's later items are its planned scope.
          if (m.number !== current.number) continue
          createdAt = replayAt
        }
        const isDone = doneAt.getTime() <= replayAt.getTime()
        const inFlight = !isDone && doneAt.getTime() - replayAt.getTime() < 7 * DAY_MS
        await db.issue.create({
          data: {
            number: number++,
            title: it.title.slice(0, 200),
            type: it.labels?.some((l: { name: string }) => /bug/i.test(l.name)) ? 'BUG' : 'TASK',
            status: isDone ? 'DONE' : inFlight ? 'IN_PROGRESS' : 'TODO',
            priority: 'MEDIUM',
            projectId: project.id,
            reporterId: OWNER,
            assigneeId: team[idx % team.length].id,
            sprintId: sprint.id,
            createdAt: shift(createdAt),
            ...(isDone ? { completedAt: shift(doneAt), startedAt: shift(new Date(Math.max(createdAt.getTime(), doneAt.getTime() - 3 * DAY_MS))) } : {}),
            ...(inFlight ? { startedAt: shift(new Date(replayAt.getTime() - DAY_MS)) } : {}),
          },
        })
        created++
      }
    }
  })

  const actualFinish = shift(new Date(curEnd))
  const replay = {
    repo: REPO,
    releases: milestones.map((m) => m.title),
    currentRelease: CURRENT,
    projectId: project.id,
    projectKey: key,
    replayPoint: shift(replayAt).toISOString(),
    originalReplayPoint: replayAt.toISOString(),
    shiftDays: Math.round(offset / DAY_MS),
    importedItems: created,
    remainingInCurrentRelease: remainingCurrent,
    paceAtReplay: { weekly: history, mean },
    spreadsheetPromise: shift(promised).toISOString(),
    actualFinishOfCurrentRelease: actualFinish.toISOString(),
    actualDaysAfterPromise: Math.round((actualFinish.getTime() - shift(promised).getTime()) / DAY_MS),
    illustrative: { weeklyTeamCost: weeklyCost, budget, contractValue, team: team.map((t) => ({ id: t.id, rate: t.rate })) },
    lastFullWeek: startOfIsoWeek(new Date()).toISOString(),
  }
  fs.mkdirSync('docs', { recursive: true })
  fs.writeFileSync('docs/demo-replay.json', JSON.stringify(replay, null, 2) + '\n')
  console.log(JSON.stringify(replay, null, 2))
  await db.$disconnect()
}

main().catch(async (e) => {
  console.error(e)
  await db.$disconnect()
  process.exit(1)
})
