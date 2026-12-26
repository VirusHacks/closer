/**
 * Calibration backtest on real public GitHub projects.
 *
 * For each closed milestone we go back to checkpoints at 25%, 50% and 75% of
 * its life, forecast using only what was known then (the team's throughput of
 * milestone work before the checkpoint, and items that existed by then), and
 * compare with when the known work actually finished.
 *
 *   GITHUB_TOKEN=$(gh auth token) npx tsx scripts/backtest-github.ts
 *
 * Writes docs/forecast-calibration.md and docs/forecast-calibration.json.
 * Raw API responses are cached in .cache/backtest/ (git-ignored).
 *
 * Known limitation: GitHub only exposes an item's FINAL milestone, not when it
 * was added, so "scope known at the checkpoint" is approximated by creation
 * date. Items re-milestoned late make real scope look larger than it was.
 */

import fs from 'node:fs'
import path from 'node:path'
import {
  applySelfCalibration,
  backtestMilestone,
  learnSelfCalibration,
  summarizeCalibration,
  type BacktestPoint,
  type BacktestWorkItem,
} from '../src/lib/forecast'

const REPOS = [
  'pandas-dev/pandas',
  'matplotlib/matplotlib',
  'scikit-learn/scikit-learn',
  'napari/napari',
  'jupyterlab/jupyterlab',
  'grafana/grafana',
  'home-assistant/frontend',
  'astropy/astropy',
  'nextcloud/server',
  'mattermost/mattermost-webapp',
]
const MILESTONES_PER_REPO = 15
const MIN_ITEMS = 20
const MAX_ITEMS = 400
const CHECKPOINT_FRACTIONS = [0.25, 0.5, 0.75]
const CACHE_DIR = path.join(process.cwd(), '.cache', 'backtest')
const TOKEN = process.env.GITHUB_TOKEN
/**
 * 'milestone' (default): throughput = the milestone's own delivered items, i.e. a
 * dedicated team, exactly how the product forecasts a project from its own history.
 * 'repo': throughput = all milestone work in the repository (shared team).
 */
const MODE = (process.env.THROUGHPUT_MODE ?? 'milestone') as 'milestone' | 'repo'

interface GhMilestone {
  number: number
  title: string
  created_at: string
  closed_at: string | null
  open_issues: number
  closed_issues: number
}
interface GhItem {
  number: number
  created_at: string
  closed_at: string | null
  state: 'open' | 'closed'
  state_reason?: string | null
  pull_request?: { merged_at: string | null }
}

async function gh<T>(endpoint: string): Promise<T> {
  fs.mkdirSync(CACHE_DIR, { recursive: true })
  const file = path.join(CACHE_DIR, endpoint.replace(/[^a-z0-9]+/gi, '_') + '.json')
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')) as T
  const res = await fetch(`https://api.github.com/${endpoint}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'forecast-backtest',
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
    },
  })
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${endpoint}`)
  const data = (await res.json()) as T
  fs.writeFileSync(file, JSON.stringify(data))
  return data
}

async function milestoneItems(repo: string, number: number): Promise<GhItem[]> {
  const all: GhItem[] = []
  for (let page = 1; page <= 5; page++) {
    const batch = await gh<GhItem[]>(`repos/${repo}/issues?milestone=${number}&state=all&per_page=100&page=${page}`)
    all.push(...batch)
    if (batch.length < 100) break
  }
  return all
}

/** Did this item represent delivered work? (excludes "not planned" and unmerged PRs) */
function deliveredAt(item: GhItem): Date | null {
  if (item.state !== 'closed' || !item.closed_at) return null
  if (item.pull_request) return item.pull_request.merged_at ? new Date(item.pull_request.merged_at) : null
  if (item.state_reason === 'not_planned') return null
  return new Date(item.closed_at)
}
function isDropped(item: GhItem): boolean {
  return item.state === 'closed' && deliveredAt(item) === null
}

async function main() {
  const points: BacktestPoint[] = []
  const perRepo: { repo: string; milestones: number; points: number }[] = []

  for (const repo of REPOS) {
    const milestones = (await gh<GhMilestone[]>(`repos/${repo}/milestones?state=closed&per_page=100&sort=due_on&direction=desc`))
      .filter((m) => m.closed_at && m.open_issues + m.closed_issues >= MIN_ITEMS && m.open_issues + m.closed_issues <= MAX_ITEMS)
      .sort((a, b) => (b.closed_at! > a.closed_at! ? 1 : -1))
      .slice(0, MILESTONES_PER_REPO)

    const itemsByMilestone = new Map<number, GhItem[]>()
    for (const m of milestones) itemsByMilestone.set(m.number, await milestoneItems(repo, m.number))

    // Team throughput = delivery of planned (milestone) work across the repo.
    const teamCompletions: Date[] = []
    for (const items of Array.from(itemsByMilestone.values())) {
      for (const it of items) {
        const d = deliveredAt(it)
        if (d) teamCompletions.push(d)
      }
    }

    let repoPoints = 0
    let repoMilestones = 0
    for (const m of milestones) {
      const items = itemsByMilestone.get(m.number) ?? []
      const work: BacktestWorkItem[] = items
        .filter((it) => !isDropped(it))
        .map((it) => ({ createdAt: new Date(it.created_at), completedAt: deliveredAt(it) }))
      if (work.length < MIN_ITEMS) continue
      const lastDone = Math.max(...work.filter((w) => w.completedAt).map((w) => w.completedAt!.getTime()))
      // A milestone's life starts when it was created (older items were waiting, not in progress).
      const start = Math.max(new Date(m.created_at).getTime(), Math.min(...work.map((w) => w.createdAt.getTime())))
      if (!Number.isFinite(lastDone) || lastDone <= start) continue
      const checkpoints = CHECKPOINT_FRACTIONS.map((f) => new Date(start + f * (lastDone - start)))
      const ownCompletions = work.filter((w) => w.completedAt).map((w) => w.completedAt!)
      const ps = backtestMilestone({
        label: `${repo} ${m.title}`,
        milestoneItems: work,
        teamCompletions: MODE === 'repo' ? teamCompletions : ownCompletions,
        checkpoints,
        historyWeeks: 12,
        runs: 4000,
      })
      if (ps.length) repoMilestones++
      repoPoints += ps.length
      points.push(...ps)
    }
    perRepo.push({ repo, milestones: repoMilestones, points: repoPoints })
    console.log(`${repo}: ${repoMilestones} milestones, ${repoPoints} checkpoints`)
  }

  // Self-calibration, evaluated fairly: each checkpoint may only learn from
  // checkpoints of OTHER milestones in the same repo whose work had already
  // finished before this checkpoint (no peeking at the future).
  const calibrated: BacktestPoint[] = []
  for (const p of points) {
    const repo = p.label.split(' ')[0]
    const past = points.filter(
      (q) =>
        q.label.split(' ')[0] === repo &&
        q.label !== p.label &&
        q.checkpoint.getTime() + q.actualWeeks * 7 * 24 * 3600 * 1000 <= p.checkpoint.getTime(),
    )
    const cal = learnSelfCalibration(past)
    if (!cal) continue
    const w = applySelfCalibration(p.forecastWeeks.p50, cal)
    calibrated.push({ ...p, forecastWeeks: { p50: w.p50, p85: w.p85, p95: w.p95 } })
  }
  const steadyOnSameSet = summarizeCalibration(
    points.filter((p) => calibrated.some((c) => c.label === p.label && c.checkpoint.getTime() === p.checkpoint.getTime())),
  )
  const selfCalibrated = summarizeCalibration(calibrated)

  const overall = summarizeCalibration(points)
  const byRepo = perRepo.map((r) => ({ ...r, summary: summarizeCalibration(points.filter((p) => p.label.startsWith(r.repo + ' '))) }))
  const enough = points.filter((p) => p.historyWeeks >= 8)
  const withHistory = summarizeCalibration(enough)

  const pct = (x: number) => `${Math.round(x * 100)}%`
  const md = [
    '# Forecast calibration on real GitHub projects',
    '',
    `Generated ${new Date().toISOString().slice(0, 10)} by \`scripts/backtest-github.ts\` (throughput mode: ${MODE}).`,
    '',
    'For each closed milestone we went back to 25%, 50% and 75% of its life, forecast with only what was known',
    'then, and checked when the known work actually finished. A well-calibrated forecaster meets its P85 date',
    'about 85% of the time.',
    '',
    '| Set | Milestones | Checkpoints | P50 met | P85 met | P95 met | Median P50 error | Verdict |',
    '|---|---|---|---|---|---|---|---|',
    `| All | ${overall.milestones} | ${overall.points} | ${pct(overall.coverage.p50)} | ${pct(overall.coverage.p85)} | ${pct(overall.coverage.p95)} | ${pct(overall.medianAbsoluteP50Error)} | ${overall.verdict} |`,
    `| ≥ 8 weeks history | ${withHistory.milestones} | ${withHistory.points} | ${pct(withHistory.coverage.p50)} | ${pct(withHistory.coverage.p85)} | ${pct(withHistory.coverage.p95)} | ${pct(withHistory.medianAbsoluteP50Error)} | ${withHistory.verdict} |`,
    '',
    '## Self-calibration (learning from the team\'s own finished milestones)',
    '',
    'Same checkpoints, two methods. Self-calibration may only use milestones that had finished before the checkpoint.',
    '',
    '| Method | Checkpoints | P50 met | P85 met | P95 met | Median P50 error | Verdict |',
    '|---|---|---|---|---|---|---|',
    `| Steady pace only | ${steadyOnSameSet.points} | ${pct(steadyOnSameSet.coverage.p50)} | ${pct(steadyOnSameSet.coverage.p85)} | ${pct(steadyOnSameSet.coverage.p95)} | ${pct(steadyOnSameSet.medianAbsoluteP50Error)} | ${steadyOnSameSet.verdict} |`,
    `| Self-calibrated | ${selfCalibrated.points} | ${pct(selfCalibrated.coverage.p50)} | ${pct(selfCalibrated.coverage.p85)} | ${pct(selfCalibrated.coverage.p95)} | ${pct(selfCalibrated.medianAbsoluteP50Error)} | ${selfCalibrated.verdict} |`,
    '',
    '## By repository',
    '',
    '| Repository | Milestones | Checkpoints | P50 met | P85 met | P95 met | Median P50 error |',
    '|---|---|---|---|---|---|---|',
    ...byRepo.map(
      (r) =>
        `| ${r.repo} | ${r.summary.milestones} | ${r.summary.points} | ${pct(r.summary.coverage.p50)} | ${pct(r.summary.coverage.p85)} | ${pct(r.summary.coverage.p95)} | ${pct(r.summary.medianAbsoluteP50Error)} |`,
    ),
    '',
    '## Calibration histogram (where actual finishes fell inside the forecast)',
    '',
    'Ideal: about 10% in each bucket. Too much on the right = forecasts too optimistic; on the left = too pessimistic.',
    '',
    '| Forecast percentile | ' + overall.pitHistogram.map((_, i) => `${i * 10}-${i * 10 + 10}%`).join(' | ') + ' |',
    '|---|' + overall.pitHistogram.map(() => '---').join('|') + '|',
    '| Share of actual finishes | ' + overall.pitHistogram.map((v) => pct(v)).join(' | ') + ' |',
    '',
    '## Method and limitations',
    '',
    '- Throughput: delivered milestone work (merged PRs and completed issues) per week across the repository; items closed as "not planned" and unmerged PRs are excluded.',
    '- Scope at a checkpoint: milestone items created by then. GitHub does not expose when an item was added to a milestone, so late re-milestoning inflates scope and makes forecasts look optimistic.',
    '- Open-source release milestones mix volunteer pace, release freezes and bulk moves; client projects with a stable team are expected to be more predictable.',
    '- 4,000 simulations per checkpoint, Bayesian-bootstrap weekly throughput, last 12 weeks of history.',
    '',
  ].join('\n')

  fs.mkdirSync('docs', { recursive: true })
  const suffix = MODE === 'milestone' ? '' : `-${MODE}`
  fs.writeFileSync(`docs/forecast-calibration${suffix}.md`, md)
  fs.writeFileSync(
    `docs/forecast-calibration${suffix}.json`,
    JSON.stringify({ generatedAt: new Date().toISOString(), mode: MODE, overall, withHistory, steadyOnSameSet, selfCalibrated, byRepo, points }, null, 2),
  )
  // Small summary the app shows as evidence (kept in the bundle; the full report stays in docs/).
  if (MODE === 'milestone') {
    const evidence = {
      generatedAt: new Date().toISOString().slice(0, 10),
      repositories: REPOS.length,
      milestones: new Set(calibrated.map((p) => p.label)).size,
      checkpoints: selfCalibrated.points,
      steadyPace: steadyOnSameSet.coverage,
      selfCalibrated: selfCalibrated.coverage,
      medianP50Error: { steadyPace: steadyOnSameSet.medianAbsoluteP50Error, selfCalibrated: selfCalibrated.medianAbsoluteP50Error },
    }
    fs.writeFileSync('src/lib/forecast/calibration-evidence.json', JSON.stringify(evidence, null, 2) + '\n')
  }
  console.log('\n' + md)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
