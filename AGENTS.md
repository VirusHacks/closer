# AGENTS.md: working on Closer

Closer is project delivery for teams. It mirrors a Jira project, forecasts the release with a seeded Monte Carlo simulation of the team's real weekly pace, lets rule-based agents (quality, capacity, cost, commitment) critique every plan and an arbiter recommend one, and applies a plan only when the project manager approves. Every role view (PM, developer, finance, sales, executive) reads the same stored events. Read [README.md](README.md) for the product, [docs/architecture.md](docs/architecture.md) for the flow, then this file before changing code.

## Stack

Next.js 14.2 (App Router) · React 18 · TypeScript · Tailwind CSS + shadcn/ui · Clerk v5 · Prisma 6 on PostgreSQL · Inngest 3 · Vercel AI SDK 4 behind `src/lib/llm` · Vitest.

## Commands

```bash
npm install
scripts/dev-db.sh              # local PostgreSQL (PGlite) on :54330
npx prisma db push             # fresh database
npm run dev                    # http://localhost:3000
npm test                       # unit tests
scripts/test-db.sh             # integration tests on a throwaway PGlite (forecast jobs, network, Jira sync)
npx tsc --noEmit               # type check, keep at 0 errors
npm run build
```

Use **Node.js 22**.

## Where things are

| You want to change | Look in |
|---|---|
| The simulation (throughput, futures, interventions, money) | `src/lib/forecast/{throughput,simulate,interventions,money,scenarios}.ts` (pure, seeded) |
| Forecasts and plan comparison from the database | `src/lib/forecast/service.ts` (`getForecast`, `compareDeliveryOptions`, `compareCustomOption`) |
| Self-calibration, track record and backtest | `src/lib/forecast/{calibration,self-calibration,track-record,track-record-service}.ts`, `scripts/backtest-github.ts` |
| Evidence registry, tuning wording & receipts | `src/lib/evidence/{types,tuning,metrics}.ts`, `src/components/project/{Metric,EvidencePanel,StatusChip,Unknown,ProjectHeadline,AttentionList,CheckedLine,PlanCard}.tsx` |
| Attention rules, staleness & since-last-check | `src/lib/attention/{rules,staleness,checked,since-last-check}.ts`, `src/lib/network/fingerprint.ts` |
| Unified role evidence loader | `src/lib/project-views/load-project-view.ts` |
| The agent chain (delivery, options, cost, commitment, status, developer) | `src/lib/network/agents/*`, `src/lib/network/runner.ts` (`runChain`) |
| Router, experts, counter-plans, arbiter | `src/lib/network/negotiation/negotiate.ts`, `run.ts` |
| Approve, undo, reject (with stale-plan guard) | `src/lib/network/decisions.ts` (`StalePlanError`) |
| "Why this plan?" | `src/lib/network/explain.ts`, numbers checked by `number-guard.ts` |
| Event types and payloads | `src/lib/network/events.ts` (Zod schemas) |
| Jira import, sync and replay | `src/lib/sources/jira/*`, `src/lib/integrations/jira/sync.ts`, page `projects/import-jira` |
| Jira write-back | `src/lib/integrations/jira/writeback.ts` |
| Manager Home, Plan, Work, Team & Contract settings | `src/app/(main)/(pages)/projects/[projectId]/project-manager/{page.tsx,plan,board,backlog,issues,timeline,team,settings/contract}`, actions in `../_actions/` |
| Role views | `projects/[projectId]/{developer,qa-tester,finance,sales,executives}` (all read stored events via `loadProjectEvidenceBundle`) |
| The project bar ("View as" menu, Settings gear, Manager 4-tab row) | `projects/[projectId]/_components/project-nav.tsx`, `layout.tsx`; `page.tsx` sends you to your own role (`role-route.ts`) |
| Ticket list filters (kept in the URL) | `src/lib/tickets/filters.ts`, `project-manager/issues/_components/ticket-filters.tsx` |
| Schedules | `src/lib/inngest/functions.ts` |

## Rules (these are product guarantees; tests cover them)

- **Math first, never chat.** Every number shown comes from the forecast engine or the project's own data. Agents are deterministic rules; no language model decides anything.
- **Same futures for every plan.** Plans are compared on one seeded set of 10,000 futures. Re-running with the same inputs gives the same numbers and the same arbiter pick.
- **AI only writes words, and is checked.** Text from `src/lib/llm` passes `verifyNoInventedNumbers()` and `verifyNoOverclaiming()`; on failure, or with no AI key, fall back to the deterministic template.
- **Nothing changes without approval, and stale plans are blocked.** A plan is applied only by `approveAndApplyDecision` (which verifies the project's `loadInputsFingerprint` hash has not changed since the plan was made, throwing `StalePlanError` otherwise), and every applied change can be undone by `undoAppliedDecision`.
- **Single status scale & evidence receipts.** Every page and agent uses `classifyRiskBand` (`src/lib/network/constants.ts`: displayed whole percent `>= 85%` On track, `70–84%` Watch, `< 70%` At risk, `null` Not enough data). Displayed metrics come from `src/lib/evidence/` via `<Metric>` so every number has a receipt and missing data renders explicitly as unknown, never `0`. Untuned forecasts never say "safe date" or "85% likely".
- **Jira stays the source of truth.** Write-back is opt-in per connection, moves only fixVersions, and a failed write-back never undoes the change in Closer; it is reported on the decision.
- **Project access.** Check membership with `requireProjectAccess` (`src/lib/auth/project-access.ts`) in every new project action or route; some older pages still check ownership in their own way. For tickets and sprints use `requireWorkAccess(projectId, 'read' | 'edit' | 'manage')`: every member reads, everyone except viewers edits tickets, and only the owner, admins and the project manager archive tickets or change what is in the release. Jira tokens are encrypted with `src/lib/crypto/secret-box.ts` and never sent to the browser.
- **AI only through `src/lib/llm`.** Secrets never in `NEXT_PUBLIC_` variables or logs.

## Gotchas

- Route files may only export HTTP handlers and Next.js config; shared logic lives in `src/lib`.
- Throughput comes from `IssueStatusChange` rows. Jira imports rebuild them from the changelog with Jira's timestamps (`source = JIRA`); don't recompute them from `updatedAt`.
- Replay mode shifts every timestamp by one offset so "today" is halfway through the release. Keep that offset when adding fields that hold dates.
- `src/lib/delivery-engine` and `src/lib/agents` are an older engine and agent system still used by some dashboard widgets; new work goes in `src/lib/forecast` and `src/lib/network`. Role views read numbers from stored network events, never from the older engine, so they always match the forecast.
- New project pages get the project bar from `layout.tsx`; don't add another sticky header or a back-to-projects button, and add the page to `SECTIONS` in `project-nav.tsx` if it belongs in a role's row.
- `/dev/*` pages are capture and preview pages that return 404 outside `next dev`.
- Integration tests need `TEST_DATABASE_URL`, which `scripts/test-db.sh` sets; plain `npm test` skips them.
- Some screens and the Inngest app id still use the Commando name.
