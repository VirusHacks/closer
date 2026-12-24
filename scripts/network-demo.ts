/**
 * Demo & verification helper for the Agent Network on "Web app relaunch".
 *
 * Uses the real deterministic engines (never hard-codes numbers).
 *
 * Usage (with local PGlite running via scripts/dev-db.sh):
 *   PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx tsx scripts/network-demo.ts
 *   PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx tsx scripts/network-demo.ts --reset
 *   PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx tsx scripts/network-demo.ts --verify-3x
 */
import Module from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

// Load .env.local safely without leaking secrets and stub `server-only` for CLI execution.
function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n')
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let val = line.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) {
      process.env[key] = val
    }
  }
}

loadEnvLocal()

// Guard: never run against anything other than local PGlite (port 54330 or 54329)
const dbUrl = process.env.DATABASE_URL ?? ''
if (!dbUrl.includes('127.0.0.1:54330') && !dbUrl.includes('localhost:54330') && !dbUrl.includes('127.0.0.1:54329')) {
  console.error('ABORT: scripts/network-demo.ts only runs against the local PGlite database (port 54330).')
  process.exit(1)
}

// Stub Next.js `server-only` when invoked from tsx CLI
const origLoad = (Module as any)._load
;(Module as any)._load = function (request: string, parent: unknown, isMain: boolean) {
  if (request === 'server-only') return {}
  return origLoad.call(this, request, parent, isMain)
}

const DEFAULT_PROJECT_ID = '42c32a8c-a2ab-4f6f-9ca2-ac000461b124'

async function resetProject(projectId: string, actorId: string) {
  const { db } = await import('@/lib/db')
  const { undoAppliedDecision } = await import('@/lib/network/decisions')

  // First undo any executed network decisions so issues/allocations/config restore cleanly
  const executed = await db.agentDecision.findMany({
    where: {
      projectId,
      relatedThreadId: { startsWith: 'network:' },
      wasExecuted: true,
    },
    orderBy: { executedAt: 'desc' },
  })
  for (const dec of executed) {
    try {
      await undoAppliedDecision(projectId, dec.id, actorId)
    } catch {
      // Already undone or no snapshot
    }
  }

  // Ensure no leftover empty "Next release" sprint or stale network events/decisions remain
  const nextRelease = await db.sprint.findFirst({
    where: { projectId, name: 'Next release', status: 'PLANNED' },
    include: { issues: { select: { id: true } } },
  })
  if (nextRelease) {
    const activeSprint = await db.sprint.findFirst({
      where: { projectId, status: 'ACTIVE' },
    })
    if (nextRelease.issues.length > 0 && activeSprint) {
      await db.issue.updateMany({
        where: { sprintId: nextRelease.id },
        data: { sprintId: activeSprint.id },
      })
    }
    await db.sprint.delete({ where: { id: nextRelease.id } })
  }

  await db.networkEvent.deleteMany({ where: { projectId } })
  await db.agentDecision.deleteMany({
    where: { projectId, relatedThreadId: { startsWith: 'network:' } },
  })
  await db.resourceAuditLog.deleteMany({
    where: { projectId, action: { startsWith: 'NETWORK_DECISION_' } },
  })
}

async function main() {
  const args = process.argv.slice(2)
  const isReset = args.includes('--reset')
  const isVerify3x = args.includes('--verify-3x')
  const projectArgIdx = args.indexOf('--project')
  const projectId =
    projectArgIdx !== -1 && args[projectArgIdx + 1]
      ? args[projectArgIdx + 1]
      : DEFAULT_PROJECT_ID

  const { db } = await import('@/lib/db')
  const { getForecast } = await import('@/lib/forecast/service')
  const {
    approveAndApplyDecision,
    formatDay,
    formatMoney,
    formatPercent,
    getNetworkSnapshot,
    getRoleFeedEvents,
    roundProb,
    runChain,
    undoAppliedDecision,
  } = await import('@/lib/network')

  const project = await db.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { id: true, name: true, ownerId: true },
  })

  if (isReset) {
    await resetProject(project.id, project.ownerId)
    const f = await getForecast(project.id, { type: 'PROJECT' })
    console.log(
      `Reset "${project.name}" (${project.id}). Baseline: ${f.remainingItems} items, ` +
        `${f.target ? `${formatDay(f.target.date)} ${formatPercent(f.target.onTimeProbability)} on time` : 'no target'}, ` +
        `safe date ${formatDay(f.dates.p85)}.`
    )
    await db.$disconnect()
    return
  }

  if (isVerify3x) {
    console.log(`==> Running 3x end-to-end verification on "${project.name}" (${project.id})...`)
    const signatures: string[] = []

    for (let run = 1; run <= 3; run++) {
      await resetProject(project.id, project.ownerId)

      // Step 1: Run check now
      const check = await runChain(project.id, {
        trigger: 'manual',
        actorId: project.ownerId,
        enableLlmPhrasing: false,
      })
      const directBefore = await getForecast(project.id, { type: 'PROJECT' })
      const forecastBeforeEv = check.events.find((e) => e.type === 'FORECAST_UPDATED')!
      const beforePayload = forecastBeforeEv.payload as any

      if (beforePayload.onTimeProbability !== roundProb(directBefore.target!.onTimeProbability)) {
        throw new Error(`Run ${run}: Before odds mismatch between Network and Delivery forecast`)
      }

      // Step 2: Approve "Move N lowest-priority items"
      const snap = await getNetworkSnapshot(project.id, check.chainId)
      const reduceDec = snap.pendingDecisions.find((d) => d.kind === 'REDUCE_SCOPE')
      if (!reduceDec) throw new Error(`Run ${run}: Missing REDUCE_SCOPE decision`)

      const approved = await approveAndApplyDecision(project.id, reduceDec.id, project.ownerId)
      const directAfter = await getForecast(project.id, { type: 'PROJECT' })
      const afterEv = approved.followUpChain!.events.find((e) => e.type === 'FORECAST_UPDATED')!
      const afterPayload = afterEv.payload as any

      if (afterPayload.onTimeProbability !== roundProb(directAfter.target!.onTimeProbability)) {
        throw new Error(`Run ${run}: After odds mismatch between Network and Delivery forecast`)
      }
      if (afterPayload.remainingItems !== directAfter.remainingItems) {
        throw new Error(`Run ${run}: Remaining items mismatch after approval`)
      }

      // Verify all role feeds agree
      const [devFeed, finFeed, salesFeed, execFeed] = await Promise.all([
        getRoleFeedEvents(project.id, 'DEVELOPER', 5),
        getRoleFeedEvents(project.id, 'FINANCE', 5),
        getRoleFeedEvents(project.id, 'SALES', 5),
        getRoleFeedEvents(project.id, 'EXECUTIVE', 5),
      ])
      const execStatus = execFeed.find((e) => e.type === 'STATUS_PUBLISHED')!
      if ((execStatus.payload as any).onTimeProbability !== afterPayload.onTimeProbability) {
        throw new Error(`Run ${run}: Executive status odds differ from Delivery forecast`)
      }
      if (!devFeed.some((e) => e.type === 'WORK_CHANGED')) {
        throw new Error(`Run ${run}: Developer feed missing WORK_CHANGED`)
      }
      if (!finFeed.some((e) => e.type === 'COST_ASSESSED')) {
        throw new Error(`Run ${run}: Finance feed missing COST_ASSESSED`)
      }
      if (!salesFeed.some((e) => e.type === 'COMMITMENT_ASSESSED')) {
        throw new Error(`Run ${run}: Sales feed missing COMMITMENT_ASSESSED`)
      }

      if (run === 1) {
        const beforeStatus = check.events.find((e) => e.type === 'STATUS_PUBLISHED')?.title
        const beforeCommit = check.events.find((e) => e.type === 'COMMITMENT_ASSESSED')?.title
        const afterStatus = approved.followUpChain!.events.find((e) => e.type === 'STATUS_PUBLISHED')?.title
        const afterCommit = approved.followUpChain!.events.find((e) => e.type === 'COMMITMENT_ASSESSED')?.title
        const afterCost = approved.followUpChain!.events.find((e) => e.type === 'COST_ASSESSED')?.title
        const workEv = devFeed.find((e) => e.type === 'WORK_CHANGED')
        console.log(`  [Before] Status: ${beforeStatus}`)
        console.log(`  [Before] Commitment: ${beforeCommit}`)
        console.log(`  [After]  Status: ${afterStatus}`)
        console.log(`  [After]  Commitment: ${afterCommit}`)
        console.log(`  [After]  Finance: ${afterCost}`)
        console.log(`  [After]  Developer: ${workEv?.title}`)
      }

      // Step 3: Undo and verify exact restoration
      await undoAppliedDecision(project.id, reduceDec.id, project.ownerId)
      const directRestored = await getForecast(project.id, { type: 'PROJECT' })
      if (
        directRestored.remainingItems !== directBefore.remainingItems ||
        roundProb(directRestored.target!.onTimeProbability) !==
          roundProb(directBefore.target!.onTimeProbability)
      ) {
        throw new Error(`Run ${run}: Undo did not restore exact starting forecast`)
      }

      const sig = JSON.stringify({
        beforeRemaining: beforePayload.remainingItems,
        beforeOdds: beforePayload.onTimeProbability,
        beforeSafe: beforePayload.p85Date.slice(0, 10),
        beforeOverBudget: beforePayload.overBudgetProbability,
        afterRemaining: afterPayload.remainingItems,
        afterOdds: afterPayload.onTimeProbability,
        afterSafe: afterPayload.p85Date.slice(0, 10),
        restoredRemaining: directRestored.remainingItems,
        restoredOdds: roundProb(directRestored.target!.onTimeProbability),
      })
      signatures.push(sig)
      console.log(
        `  Run ${run}/3 OK: ${beforePayload.remainingItems} items (${formatPercent(beforePayload.onTimeProbability)}) ` +
          `-> Approve (${afterPayload.remainingItems} items, ${formatPercent(afterPayload.onTimeProbability)}, ` +
          `safe ${formatDay(afterPayload.p85Date)}) -> Undo (${directRestored.remainingItems} items, ` +
          `${formatPercent(directRestored.target!.onTimeProbability)}) [${check.durationMs}ms]`
      )
    }

    if (signatures[0] !== signatures[1] || signatures[1] !== signatures[2]) {
      throw new Error(`Mismatch across 3 runs:\n${signatures.join('\n')}`)
    }

    console.log('==> PASS: All 3 runs produced identical numbers across every screen and restored cleanly.')
    await db.$disconnect()
    return
  }

  // Default: seed first realistic chain on the demo project
  await resetProject(project.id, project.ownerId)
  const result = await runChain(project.id, {
    trigger: 'manual',
    actorId: project.ownerId,
    enableLlmPhrasing: false,
  })
  const f = result.events.find((e) => e.type === 'FORECAST_UPDATED')!.payload as any
  const opts = result.events.filter((e) => e.type === 'OPTION_PROPOSED')
  console.log(`Seeded chain ${result.chainId} on "${project.name}" in ${result.durationMs}ms:`)
  console.log(
    `  Delivery: ${f.targetDate ? `${formatDay(f.targetDate)} ${formatPercent(f.onTimeProbability)} on time` : 'no target'}, ` +
      `likely ${formatDay(f.p50Date)}, safe ${formatDay(f.p85Date)}, ${f.remainingItems} items @ ${f.weeklyMean}/wk`
  )
  console.log(
    `  Budget: ${f.budget ? formatMoney(f.budget) : 'none'}, over-budget ${f.overBudgetProbability != null ? formatPercent(f.overBudgetProbability) : 'n/a'}`
  )
  console.log(`  Options (${opts.length}):`)
  for (const o of opts) {
    console.log(`    - ${o.title}`)
  }

  await db.$disconnect()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
