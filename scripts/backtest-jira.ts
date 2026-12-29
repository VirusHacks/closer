/**
 * Fresh-data backtest on public Apache Jira projects that were not used to build the forecaster.
 * Protocol: docs/validation/protocol.md. Output: docs/validation/results.{md,json}
 *   npx tsx scripts/backtest-jira.ts [--cache <dir>]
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
} from '../src/lib/forecast/calibration'
import { weeklyThroughput } from '../src/lib/forecast/throughput'

const BASE = 'https://issues.apache.org/jira/rest/api/2'
const PROJECTS = ['SPARK', 'FLINK', 'HIVE', 'HBASE', 'HADOOP', 'NIFI', 'CAMEL', 'SOLR', 'IGNITE', 'ZOOKEEPER']
const NOT_DELIVERED = /won.?t|duplicate|invalid|incomplete|cannot reproduce|not a |abandon|later|works for me|declined|obsolete|unresolved|information|auto closed/i
const DAY = 86_400_000
const WEEK = 7 * DAY
const cacheArg = process.argv.indexOf('--cache')
const CACHE = cacheArg > 0 ? process.argv[cacheArg + 1] : '.local/jira-backtest'

interface Version { id: string; name: string; released: boolean; releaseDate?: string }
interface Raw { key: string; created: string; done: string | null; resolution: string | null; versions: string[] }

async function get(url: string) {
  for (let i = 0; ; i++) {
    const r = await fetch(url)
    if (r.ok) return r.json()
    if (i >= 4 || (r.status !== 429 && r.status < 500)) throw new Error(`${r.status} ${url}`)
    await new Promise((s) => setTimeout(s, 2000 * (i + 1)))
  }
}

async function load(project: string): Promise<{ versions: Version[]; issues: Raw[] }> {
  const file = path.join(CACHE, `${project}.json`)
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'))
  const all = (await get(`${BASE}/project/${project}/versions`)) as Version[]
  const versions = all
    .filter((v) => v.released && v.releaseDate && v.releaseDate >= '2018-01-01' && /^(\w+-)?\d+\.\d+(\.0)?$/.test(v.name))
    .sort((a, b) => a.releaseDate!.localeCompare(b.releaseDate!))
    .slice(-20)
  const issues: Raw[] = []
  const jql = encodeURIComponent(`project = ${project} AND fixVersion in (${versions.map((v) => v.id).join(',')}) ORDER BY key ASC`)
  for (let start = 0; ; ) {
    const page: any = await get(`${BASE}/search?jql=${jql}&fields=created,resolutiondate,resolution,fixVersions&maxResults=1000&startAt=${start}`)
    for (const i of page.issues)
      issues.push({ key: i.key, created: i.fields.created, done: i.fields.resolutiondate, resolution: i.fields.resolution?.name ?? null, versions: i.fields.fixVersions.map((v: any) => v.id) })
    start += page.issues.length
    if (!page.issues.length || start >= page.total) break
  }
  fs.mkdirSync(CACHE, { recursive: true })
  fs.writeFileSync(file, JSON.stringify({ versions, issues }))
  return { versions, issues }
}

type Point = BacktestPoint & { project: string; spreadsheetWeeks: number }

function pointsFor(project: string, data: { versions: Version[]; issues: Raw[] }): { points: Point[]; releases: number } {
  const byVersion = new Map<string, Raw[]>()
  for (const issue of data.issues) {
    if (issue.done && issue.resolution && NOT_DELIVERED.test(issue.resolution)) continue
    const own = data.versions.find((v) => issue.versions.includes(v.id))
    if (own) byVersion.set(own.id, [...(byVersion.get(own.id) ?? []), issue])
  }
  const big = data.versions.filter((v) => (byVersion.get(v.id) ?? []).filter((i) => i.done).length >= 20)
  const points: Point[] = []
  let releases = 0
  const selected = big.slice(-14)
  for (const v of selected) {
    const idx = big.indexOf(v)
    const release = new Date(v.releaseDate!).getTime()
    const work: BacktestWorkItem[] = byVersion.get(v.id)!.filter((i) => i.done).map((i) => {
      const t = new Date(i.done!).getTime()
      return { createdAt: new Date(i.created), completedAt: new Date(t > release + WEEK ? release : t) }
    })
    const first = Math.min(...work.map((w) => w.completedAt!.getTime()))
    const start = idx > 0 ? new Date(big[idx - 1].releaseDate!).getTime() : first
    if (release - start < 4 * WEEK) continue
    const completions = work.map((w) => w.completedAt!)
    const ps = backtestMilestone({
      label: `${project} ${v.name}`,
      milestoneItems: work,
      teamCompletions: completions,
      checkpoints: [0.25, 0.5, 0.75].map((f) => new Date(start + f * (release - start))),
      historyWeeks: 12,
      runs: 4000,
    })
    if (ps.length) releases++
    for (const p of ps) {
      const h = weeklyThroughput(completions, { asOf: p.checkpoint, weeks: 12 }).map((b) => b.completed)
      const mean = h.reduce((a, b) => a + b, 0) / Math.max(1, h.length)
      points.push({ ...p, project, spreadsheetWeeks: p.remainingItems / Math.max(mean, 0.1) })
    }
  }
  return { points, releases }
}

const share = (n: number, d: number) => (d ? n / d : 0)
const met = (p: Point, w: number) => p.actualWeeks <= w

async function main() {
  const loaded = await Promise.all(PROJECTS.slice(0, 5).map(async (p) => [p, await load(p)] as const))
  loaded.push(...(await Promise.all(PROJECTS.slice(5).map(async (p) => [p, await load(p)] as const))))
  const all: Point[] = []
  const counts: Record<string, number> = {}
  for (const [p, d] of loaded) { const r = pointsFor(p, d); all.push(...r.points); counts[p] = r.releases }

  const pairs: { steady: Point; closer: Point }[] = []
  for (const p of all) {
    const cal = learnSelfCalibration(all.filter((q) => q.project === p.project && q.label !== p.label && q.checkpoint.getTime() + q.actualWeeks * WEEK <= p.checkpoint.getTime()))
    if (!cal) continue
    const w = applySelfCalibration(p.forecastWeeks.p50, cal)
    pairs.push({ steady: p, closer: { ...p, forecastWeeks: { p50: w.p50, p85: w.p85, p95: w.p95 } } })
  }
  const rates = (xs: typeof pairs) => ({
    n: xs.length,
    spreadsheet: share(xs.filter((x) => met(x.steady, x.steady.spreadsheetWeeks)).length, xs.length),
    steady85: share(xs.filter((x) => met(x.steady, x.steady.forecastWeeks.p85)).length, xs.length),
    closer85: share(xs.filter((x) => met(x.closer, x.closer.forecastWeeks.p85)).length, xs.length),
  })
  const byProject = PROJECTS.map((p) => ({ project: p, releases: counts[p], ...rates(pairs.filter((x) => x.steady.project === p)) }))
  // 95% interval: resample whole projects (forecasts inside a project are not independent).
  let s = 12345
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)
  const used = byProject.filter((b) => b.n)
  const boot = (k: 'spreadsheet' | 'steady85' | 'closer85') => {
    const xs = Array.from({ length: 5000 }, () => {
      const pick = Array.from({ length: used.length }, () => used[Math.floor(rnd() * used.length)])
      return pick.reduce((a, b) => a + b[k] * b.n, 0) / pick.reduce((a, b) => a + b.n, 0)
    }).sort((a, b) => a - b)
    return [xs[125], xs[4874]]
  }
  const out = {
    generatedAt: new Date().toISOString(),
    allForecasts: { ...summarizeCalibration(all), pitHistogram: undefined },
    compared: { ...rates(pairs), releases: new Set(pairs.map((x) => x.steady.label)).size, projects: used.length },
    interval95: { spreadsheet: boot('spreadsheet'), steady85: boot('steady85'), closer85: boot('closer85') },
    coverage: { steady: summarizeCalibration(pairs.map((x) => x.steady)).coverage, closer: summarizeCalibration(pairs.map((x) => x.closer)).coverage },
    medianP50Error: { steady: summarizeCalibration(pairs.map((x) => x.steady)).medianAbsoluteP50Error, closer: summarizeCalibration(pairs.map((x) => x.closer)).medianAbsoluteP50Error },
    byProject,
    forecasts: pairs.map((x) => ({ release: x.steady.label, checkpoint: x.steady.checkpoint, remaining: x.steady.remainingItems, actualWeeks: x.steady.actualWeeks, spreadsheetWeeks: x.steady.spreadsheetWeeks, steady85: x.steady.forecastWeeks.p85, closer50: x.closer.forecastWeeks.p50, closer85: x.closer.forecastWeeks.p85 })),
  }
  fs.mkdirSync('docs/validation', { recursive: true })
  fs.writeFileSync('docs/validation/results.json', JSON.stringify(out, null, 1))
  const { forecasts: _f, ...head } = out
  console.log(JSON.stringify(head, null, 1))
}
main().catch((e) => { console.error(e); process.exit(1) })
