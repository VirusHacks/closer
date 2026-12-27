# Project pages redesign: build log

Spec: [project-pages-spec.md](project-pages-spec.md)  
Started: 2026-12-27 (base commit `04981da`)

## Baseline (before Phase 0)

- `npm test`: 8 passed, 6 skipped (77 passed, 21 skipped)
- `bash scripts/test-db.sh`: 6 passed (21/21 integration tests) — note: `scripts/test-db.sh` lacked `+x`, invoked via `bash scripts/test-db.sh`
- `npx tsc --noEmit`: 0 errors
- `npm run lint`: exited 1 with 3 pre-existing errors outside the project pages scope (`no-unreachable` in `developer-actions` / existing files, `NodeJS` not defined, `React` not defined)

---

## Phase 0: Stop showing things that aren't true

### Changes
- **T1**: Fixed `dashboard-client.tsx` to read `DONE`, `IN_PROGRESS` + `IN_REVIEW`, and `TODO` instead of mismatched keys (`Done`, `In Progress`, `Todo`).
- **T2**: Removed the always-empty `Blocked: []` field from `dashboard-actions.tsx` and removed `BlockersRisksCard` from `dashboard-client.tsx`.
- **T3**: Removed invented `assignedIssues * 15` (capped at 120) team capacity calculation and `TeamCapacityCard` from `dashboard-client.tsx`.
- **T4**: Computed real average open backlog age in `dashboard-actions.tsx` (`backlog.avgAgeDays: number | null`) instead of hardcoded `14`, and removed hardcoded `unestimated = 0` and arbitrary health score from `BacklogHealthCard`.
- **T5–T10**: Removed `getBuildStatuses`, `getDeploymentStatus`, `getFocusTimeAnalysis`, `getMyBlockers`, `getMyCodeQualityMetrics`, and `getDeveloperVelocity` from `developer-actions.tsx`, `developer/page.tsx`, and `developer-dashboard-client.tsx`. Matched `getMyPullRequests` strictly to the user's connected GitHub username (`db.gitHub.username`).
- **T11**: Unified `getBudgetOverview` in `finance-actions.tsx` to call `loadProjectSignals(projectId)` so cost-to-date matches `project-data.ts` (`weeklyTeamCost * weeksElapsed + approvedExpenses`), showing `"Not known: no hourly rates set"` instead of `$0` when rates are absent.
- **T12–T13**: Removed `getROIMetrics`, `getBurnRateData`, `getCostOptimizationSuggestions`, `ROIMetricsCard`, `BurnRateMonitorCard`, `CostOptimizationPanel`, and the `999` runway days fallback from `finance-actions.tsx`, `finance/page.tsx`, `finance-dashboard-client.tsx`, and `budget-overview-card.tsx`.
- **T14**: Removed `<ForecastMetricsCards />` from `PredictionDashboard.tsx` and removed hardcoded `mape = 0.00` / `97%` / `35` / `"Excellent"` values from `ForecastMetrics.tsx` and `ForecastMetricsCards.tsx`.
- **T15–T16**: Removed `calculateHealthScore()` and the Project Health Score card from `resource-planning-client.tsx`. Wired "Apply This Fix", "Not Now", "Learn More", "View Tasks", "Review Task", and all 4 Quick Presets to real server actions / routes.
- **Access control**: Added `requireProjectAccess` to all actions in `dashboard-actions.tsx`, `developer-actions.tsx`, `finance-actions.tsx`, `src/app/(main)/(pages)/finance/_actions/expense-actions.tsx`, and `resource-actions.ts`. Preserved `loadProjectAccess` super-user behavior.
- **Tavus key exposure**: Moved Tavus conversation creation to server route `src/app/api/projects/[projectId]/sales/assistant/route.ts` with `requireProjectAccess` and server-only `TAVUS_API_KEY` / `TAVUS_REPLICA_ID` / `TAVUS_PERSONA_ID`. Removed all `NEXT_PUBLIC_TAVUS_*` reads from `sales/assistant/page.tsx` and updated `docs/environment-variables.md`.
- **Additional cleanup**: Removed `Math.random()` loading text and 4 empty `onClick={() => {}}` handlers in `delivery-engine-client.tsx`.
- **Tests added**:
  - `src/lib/evidence/fake-numbers-guard.test.ts` (5 tests: no `Math.random`, no empty or `console.log` click handlers, no mock/hardcoded comments, no `NEXT_PUBLIC_TAVUS`)
  - `src/lib/auth/project-actions-access.test.ts` (5 tests: non-members refused by finance, expense, developer, dashboard, resource-planning actions and Tavus route)

### Checks
- `npm test`: PASS — 10 test files passed, 6 skipped (87 passed, 21 skipped)
- `npx tsc --noEmit`: PASS — 0 errors
- `bash scripts/test-db.sh`: PASS — 6 test files passed (21/21 integration tests)
- `npm run build`: deferred to end-of-milestone / full verification

---

## Phase 1: Evidence and one status scale

### Changes
- **Single status scale (`src/lib/network/constants.ts`)**: `classifyRiskBand` now classifies the displayed whole percentage (`Math.round(p * 100)`: `>= 85` is `safe`/On track, `70–84` is `watch`/Watch, `< 70` is `at_risk`/At risk, `null` is `null`/Not enough data). Removed `COMMITMENT_ON_TRACK_THRESHOLD` (0.8), removed `riskFor`/`Risk`/`RISK_LABEL`/`RISK_COLOR` from `format.ts`, removed `bandFor` from `executive-summary.tsx`, and mapped `forecast/commitments.ts` `riskFor` to `classifyRiskBand`.
- **Optional 4.4 fields (`src/lib/network/events.ts`, `delivery-agent.ts`)**: Added optional `runs`, `calibrationApplied`, `typicalStretch`, `backfilledShare`, `warnings`, `economicsSources`, `confidence`, and `scopeGrowthModelled` to `ForecastUpdatedPayloadSchema` and populated them from `ForecastDTO`. Updated `simple-network-view.tsx` to read `runs` rather than hardcoding `10,000 possible futures`.
- **Tuned/untuned wording (`src/lib/evidence/tuning.ts`, `status-agent.ts`, `delivery-agent.ts`, `commitment-agent.ts`, `forecast-hero.tsx`, `executive-summary.tsx`, `simple-network-view.tsx`)**: Read public backtest figures from `calibration-evidence.json` (`55%`, `82%`, `131` checkpoints). Untuned forecasts show `"Not tuned to this team yet"`, `"85% date"`, and `"85% of simulations finish by ..."`, never `"safe date"` or `"85% likely"`.
- **Evidence registry (`src/lib/evidence/{types,tuning,metrics,index}.ts`)**: Built pure types and builders for all 17 registry metrics with explicit `known: true | false` discriminated union, positive `costDelta` = saves / negative = costs more, missing hourly rates treated as unknown (never `$0` or `0%`), and `cost.p85` labelled `"Cost we’d plan for"`.
- **Shared components (`src/components/project/{StatusChip,Unknown,EvidencePanel,Metric,index}.tsx`)**: Built accessible receipt sheet (desktop right sheet, full-height mobile, click/keyboard open, focus return), `Metric` (appending `"estimated"` for `kind === 'estimate'`), `StatusChip` (icon + word), and `Unknown`.
- **Intentional test expectation updates (per 5.1)**:
  - `src/lib/network/network.test.ts`: Updated Commitment agent test because `84%` moved from the old `0.8` on-track cutoff to `watch` (`is on watch (84%)`), while `85%` is now `on track` (`Safe date Feb 10; the Feb 9 promise is on track (85%)`).
- **Tests added**:
  - `src/lib/evidence/evidence.test.ts` (7 test suites covering status boundaries `84.4%`/`84.5%`/`69.5%`/`69.4%`/`null`, legacy event parsing, untuned wording across agents & helpers, `costDelta` signs, and known/unknown cases for all 17 metrics).

### Checks
- `npm test`: PASS — 11 test files passed, 6 skipped (94 passed, 21 skipped)
- `npx tsc --noEmit`: PASS — 0 errors
- `bash scripts/test-db.sh`: PASS — 6 test files passed (21/21 integration tests)

---

## Phase 2: Attention and staleness

### Changes
- **Attention rules (`src/lib/attention/rules.ts`)**: Implemented pure deterministic 9-rule engine (`sync_failed`, `plan_waiting`, `date_at_risk`, `promise_at_risk`, `over_budget`, `my_work_changed`, `urgent_unassigned`, `forecast_old`, `setup_missing`) with role filtering, `canAct` / `"Waiting for the project manager"`, one item per rule, deterministic tie-breaking by soonest date then id, cap of 3 visible items plus `overflowCount` and full `allItems`, and executive waiting-decision notice.
- **Staleness & shared fingerprint (`src/lib/network/fingerprint.ts`, `src/lib/attention/staleness.ts`, `src/lib/network/runner.ts`)**: Extracted `hashInputsFingerprint` and `loadInputsFingerprint(projectId)` using the exact unchanged hash structure. Added 24-hour + inputs-change forecast staleness, relative age labels with exact UTC timestamps, and separate Jira sync staleness (skipped for replay projects).
- **Server-side stale-plan guard (`src/lib/network/decisions.ts`)**: Added `StalePlanError` check in `approveAndApplyDecision` comparing the producing chain's `FORECAST_UPDATED.inputsHash` with `loadInputsFingerprint(projectId)`. When inputs differ, refuses approval before mutating tickets or writing any events.
- **"Also checked" and "Since last check" (`src/lib/attention/checked.ts`, `src/lib/attention/since-last-check.ts`)**: Implemented checked/not-checked summary (never lists unknowns as checked) and factual non-causal delta summary between the last two checks.
- **Tests added**:
  - `src/lib/attention/attention.test.ts` (6 tests covering rule priority, ties, cap of 3 + overflow, role filtering, `canAct`, staleness, checked summary, and since-last-check)
  - `src/lib/network/network.integration.test.ts`: Added integration test verifying `loadInputsFingerprint` matches `runChain` hash and verifying approving a stale plan after a ticket is added is refused with zero tickets moved and zero events written.

### Checks
- `npm test`: PASS — 12 test files passed, 6 skipped (100 passed, 22 skipped)
- `npx tsc --noEmit`: PASS — 0 errors
- `bash scripts/test-db.sh`: PASS — 6 test files passed (22/22 integration tests)

---

## Phase 3: Manager Home

### Changes
- **Shared components (`src/components/project/{ProjectHeadline,AttentionList,CheckedLine}.tsx`)**: Built `ProjectHeadline` (answer-first sentence with `<Metric>` receipts, `<StatusChip>`, tuning chip, relative age with exact UTC on hover/focus, staleness & Jira sync indicators, `"How we know"` receipt button, and all empty/no-check/insufficient-history/all-done/no-date states), `AttentionList` (up to 3 items + `"N more"` toggle, single primary button, `"Waiting for the project manager"` when `!canAct`), and `CheckedLine` (`Also checked` / `Not checked`).
- **Unified project view loader (`src/lib/project-views/load-project-view.ts`)**: Single server loader reading stored `NetworkEvent` rows, `AgentDecision`, `JiraConnection`, and `loadInputsFingerprint` to assemble every registry `Evidence` object, attention list, checked summary, and since-last-check delta consistently across roles.
- **Manager Home (`P/project-manager/page.tsx`, `_components/manager-home-client.tsx`)**: Replaced the 11-card dashboard, shortcut cards, network widget, More Tools drawer, PM chat, and floating add button with the focused answer-first Home page, 3-step self-ticking first-visit checklist with `"Explore with a past release"`, polite `aria-live="polite"` check announcements, and check-failed retry preserving the old result.
- **Dashboard redirect (`P/project-manager/dashboard/page.tsx`)**: Redirects to `/projects/[projectId]/project-manager`.
- **Dev preview (`src/app/dev/project-pages-preview/{page,preview-client}.tsx`)**: Renders all Manager Home states from deterministic fixtures and returns 404 (`notFound()`) outside `next dev`.

### Checks
- `npm test`: PASS — 12 test files passed, 6 skipped (100 passed, 22 skipped)
- `npx tsc --noEmit`: PASS — 0 errors
- `bash scripts/test-db.sh`: PASS — 6 test files passed (22/22 integration tests)

---

## Phase 4: Plan

### Changes
- **Team track record (`src/lib/forecast/self-calibration.ts`, `src/lib/forecast/track-record.ts`, `src/lib/forecast/track-record-service.ts`)**: Extracted `loadCompletedSprintsForBacktest` so self-calibration and track-record scoring share sprint loading. Implemented pure out-of-sample `evaluateTeamTrackRecord` ensuring each checkpoint learns calibration strictly from sprints finished before that checkpoint, stays hidden below 3 completed sprints or 10 checkpoints, and reports exact hit counts (`"85% dates were met X of Y times."`) plus sprint overlap note.
- **Shared `PlanCard` (`src/components/project/PlanCard.tsx`)**: Displays plan summary and ticket count, chance before -> after (`<Metric>`), cost change (`<Metric>` or `<Unknown>`), support count, and **all objections in full** (never collapsed/hidden), human-in-the-loop guarantee, stale-plan block, Approve confirmation dialog reflecting real `jiraConnection.writeBack`, optional rejection reason, expandable exact tickets & assumptions, and `"Why this plan?"` labelled AI-written vs `"Written from a template, no AI"`.
- **Manager Plan (`P/project-manager/plan/{page,_components/plan-client}.tsx`)**: Built all 7 sections in order: Where we stand (shared `ProjectHeadline` + `ProbabilityCurve` with text summary & table alternative + `"Show full detail"` switch in localStorage), Recommended plan with post-approval old/new chance banner & Undo, Other plans comparison table + separate `"What could go wrong"` risk checks, `"Try your own"` custom simulator with scope picker inside, `"Why you can trust this"` (team track record + public backtest from `calibration-evidence.json`), Decision history with Undo, and collapsed `"Full check detail"` (lazy-loaded `NetworkGraph` + `ChainTimeline`, supporting `?chain=<id>`).
- **Redirects**: Redirected `P/project-manager/delivery-engine/page.tsx` and `P/project-manager/network/page.tsx` (preserving `?chain=`) to `/projects/[projectId]/project-manager/plan`.
- **Tests added**:
  - `src/lib/forecast/track-record.test.ts` (2 tests verifying minimum thresholds, count wording, and zero future-sprint leakage).

### Checks
- `npm test`: PASS — 13 test files passed, 6 skipped (102 passed, 22 skipped)
- `npx tsc --noEmit`: PASS — 0 errors
- `bash scripts/test-db.sh`: PASS — 6 test files passed (22/22 integration tests)

---

## Phase 5: Navigation, Work, and Team — Older tools inventory (6.3)

| Older page | Feature | Outcome | Where / Why |
|---|---|---|---|
| Resources (`/resource-planning`) | Edit team member hourly rates, planned weekly hours, and weekly capacity | **Move** | Moved to Manager **Team** (`/project-manager/team`); directly drives forecast money model |
| Resources (`/resource-planning`) | Legacy RL planning cycle, reward-weight config, quick presets, audit log | **Keep** | Kept on `/project-manager/team/advanced`, headed *"Older planning tools. These do not use the delivery forecast."* |
| Resources (`/resource-planning`) | Hand-weighted Project Health Score, burnout/idle badges | **Remove** | Removed in Phase 0 / Phase 5 (arbitrary weights; violates 7.4) |
| Workload (`/agent-collaboration`) | Legacy multi-agent heartbeat dashboard, trust/burnout/productivity scores | **Remove** | Superseded by Plan (check engine) and Team (entered hours vs capacity); no scores on people (7.4) |
| Forecast (`/delivery-engine`) | Contract and budget settings tab | **Move** | Moved to Settings → **Contract and budget** (`/project-manager/settings/contract`) |

---

## Phase 5: Navigation, Work, and Team

### Changes
- **Project bar (`P/layout.tsx`, `P/_components/project-nav.tsx`)**: Replaced 6 role tabs and 10 section tabs with `< Projects / Name KEY [Replay of a past release]`, a `"View as: <Role> (you)"` dropdown menu, Settings gear, and a Manager-only second row with 4 tabs (`Home`, `Plan` with pending decision count badge, `Work` remembering last view in localStorage, `Team`). Added `Contract and budget` to Settings sub-navigation.
- **Settings → Contract and budget (`P/project-manager/settings/contract/page.tsx`)**: New Settings page hosting `ContractSettings`, linked from Plan, Finance, and Home.
- **Work (`P/project-manager/_components/work-bar.tsx`, `board`, `backlog`, `issues`, `timeline`)**: Shared Board / Backlog / List / Timeline switcher + one `"New ticket"` button, preserving URL filters (`assignee`, `priority`, `type`, `status`, `q`) across view switches and showing inactive filter badges where unsupported. Marked tickets in a pending recommended plan with `"In recommended plan"` linking to Plan. Removed repeated page headers and back buttons.
- **Team (`P/project-manager/team/{page,_components/team-client,_actions/team-capacity-actions}.ts`)**: Built Team view answering *"Is anyone overloaded, and do we have the right people?"* with Open, In progress, Finished (4 weeks from `IssueStatusChange` via `<Metric>`), Planned / capacity (via `<Metric>`, showing `"Over by Xh"` only when entered hours exceed entered capacity), and admin-only inline editing of hours, capacity, and hourly rates directly updating `ResourceAllocation`. Removed all burnout/trust/health/productivity scores.
- **Older tools & redirects**: Moved legacy Resource Planning tools to `P/project-manager/team/advanced/page.tsx` with the required disclaimer heading; redirected `agent-collaboration` and `resource-planning` to `/project-manager/team`; updated all internal links and `revalidatePath` calls across `src/` to use `/plan` and `/team`.

### Checks
- `npm test`: PASS — 13 test files passed, 6 skipped (102 passed, 22 skipped)
- `npx tsc --noEmit`: PASS — 0 errors
- `bash scripts/test-db.sh`: PASS — 6 test files passed (22/22 integration tests)

---

## Phase 6: Other role pages

### Changes
- **Developer (`P/developer/{page,_components/developer-view-client}.tsx`)**: Rebuilt on `loadProjectEvidenceBundle` answering *"What should I work on next, and did anything in my queue change?"* with one-line project context (`ProjectHeadline` compact), `"Your work changed"` notice when a recent plan affected the developer's tickets, My tickets (`<WorkCard>` rows with `"In recommended plan"` badge), My pull requests (matched strictly to `db.gitHub.username`), and `"Recent commits"` toggle (`<GitHubCommitsList projectId={projectId} />`).
- **QA (`P/qa-tester/page.tsx`)**: Rebuilt on `loadProjectEvidenceBundle` answering *"What is waiting to be tested, and is anything blocking the release?"* with compact `ProjectHeadline`, Ready for testing (`IN_REVIEW`) with urgent/priority ordering and `"In recommended plan"` badge, Open bugs (`BUG` not `DONE`), and Finished this week (`DONE` in last 7 days from `IssueStatusChange`). Removed fake QA metrics and QA chat.
- **Finance (`P/finance/{page,_components/finance-view-client}.tsx`)**: Rebuilt on `loadProjectEvidenceBundle` answering *"Will we stay in budget, and what happens to margin?"* with `ProjectHeadline`, Budget & margin cards (`budget.over_chance`, `cost.p85` *"Cost we'd plan for"*, `cost.weekly_rate`, `cost.margin_p85` — every missing input shown as `<Unknown>`), Cost effect of any pending plan with link to Plan, Expenses section (real list + Add expense), and link to Settings → Contract and budget. Removed ROI, fake burn-rate, 999 runway, and cost-optimization cards.
- **Sales (`P/sales/{page,layout}.tsx`)**: Rebuilt Sales main page on `loadProjectEvidenceBundle` answering *"What date can we promise customers, and are any existing promises at risk?"* with `ProjectHeadline` (honoring untuned wording: *"85% date"* when untuned, *"Safe date"* only when tuned), Promises list (`CommitmentTracker`) with `"At risk"` chips and `"Tell the project manager"` notice, and explicit link to `"Other sales tools"` (`/sales/analytics`, `/sales/assistant`, `/sales/opportunities`, `/sales/predictions`). Added a banner in `sales/layout.tsx` marking those sub-pages as *"Uses your uploaded sales data, not this project's delivery forecast."*
- **Executive (`P/executives/{page,_components/executive-view}.tsx`)**: Rebuilt as a single-screen read-only summary on `loadProjectEvidenceBundle` answering *"Is this project on track, and does anything need a decision?"* with `ProjectHeadline`, 4 `<Metric>` cards (`target.chance`, `date.safe`, `cost.p85`, `budget.over_chance`), Waiting decision summary (`"Waiting for the project manager"` — no approve button), At-risk promises list, and `"As of <date>"` timestamp.
- **Tests added**:
  - `src/lib/project-views/load-project-view.integration.test.ts` (registered in `scripts/test-db.sh`): verifies every role view receives the exact same `target.chance`, `date.safe`, `cost.p85`, `budget.over_chance`, and `riskBand` from the same stored `FORECAST_UPDATED` event, and verifies QA/Work ticket counts (`IN_REVIEW`, `BUG`, `DONE`) match raw database rows.

### Checks
- `npm test`: PASS — 13 test files passed, 7 skipped (102 passed, 24 skipped)
- `npx tsc --noEmit`: PASS — 0 errors
- `bash scripts/test-db.sh`: PASS — 7 test files passed (24/24 integration tests)

---

## Phase 7: Copy pass, docs, and final verification

### Changes
- **Copy audit (Section 9)**: Audited all new components (`src/components/project/*`) and rebuilt role pages (`project-manager`, `developer`, `qa-tester`, `finance`, `sales`, `executives`) against the Section 9 Avoid terms (`P50`, `P85`, `P95`, `Monte Carlo`, `bootstrap`, `inputsHash`, `chainId`, `arbiter`, `agent network`, `burnout`, `health score`, `velocity`, `capacity utilization`, `safe date` on untuned forecasts, `85% likely` on untuned forecasts, `likely maximum cost`, `over capacity`). Confirmed 0 occurrences outside collapsed full technical detail / evidence receipts.
- **Client bundle fix**: Replaced runtime `parseEventPayload` import in `src/app/dev/project-pages-preview/preview-client.tsx` with `import type { StoredNetworkEvent }` so `node:crypto` (via `src/lib/network/events.ts`) is never pulled into a client bundle.
- **Documentation updated**:
  - `docs/ui-style-guide.md`
  - `AGENTS.md`
  - `README.md`
  - `docs/architecture.md`
  - `docs/agent-network.md`
  - `docs/local-development.md`

### Final Verification Results (2026-12-27)
- `npx tsc --noEmit`: **PASS** — 0 errors
- `npm test`: **PASS** — 13 passed | 7 skipped (20 test files), 102 passed | 24 skipped (126 tests)
- `bash scripts/test-db.sh`: **PASS** — 7 passed (7 integration test files), 24 passed (24 integration tests) on throwaway PGlite
- `npm run lint`: **0 new errors** across all modified/added files. Pre-existing errors dropped from 3 at baseline to 2 (both in legacy/unrebuilt files: `src/app/(main)/(pages)/projects/[projectId]/developer/_components/developer-dashboard-client.tsx:299` `NodeJS` `no-undef`, and `src/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/delivery-engine-client.tsx:1437` `React` `no-undef`).
- `npm run build` (Next.js 14.2.35):
  - `✓ Compiled successfully`
  - `✓ Checking validity of types`
  - **Environment note**: On this machine's active Node.js `v26.15.1`, Next.js page-data collection failed on the untouched pre-existing route `/api/auth/callback/google` with `TypeError: Cannot read properties of undefined (reading 'prototype')` (caused by `SlowBuffer` removal in Node 26 inside `googleapis`/`buffer-equal-constant-time`). `AGENTS.md` specifies **Node.js 22**; the local Homebrew `node@22` binary is currently broken (`dyld: Library not loaded: /opt/homebrew/opt/simdjson/lib/libsimdjson.38.dylib`), so full `next build` page-data collection should be re-run once Node 22 is healthy.

---

## Definition of Done (Section 13)

### Trust
- [x] Every number on the project pages uses `<Metric>` or comes directly from a database list (unit + integration tested)
- [x] Zero hardcoded, random, or formula-invented metrics remain (`fake-numbers-guard.test.ts` + Phase 0 removals)
- [x] Every missing value explains what is missing (`<Unknown>`, never `$0` or `0%`)
- [x] One status scale (`classifyRiskBand`: `>= 85%` On track, `70–84%` Watch, `< 70%` At risk, `null` Not enough data) everywhere
- [x] Untuned projects never show "safe date" or "85% likely" (`evidence.test.ts`)
- [x] Stale plans cannot be approved (`StalePlanError` verified in `network.integration.test.ts`)
- [x] Objections cannot be hidden when deciding (`PlanCard` always renders objections in full)
- [x] All project actions check membership (`project-actions-access.test.ts`)
- [x] The Tavus key is no longer read in the browser (`src/app/api/projects/[projectId]/sales/assistant/route.ts`; **user reminder: rotate `NEXT_PUBLIC_TAVUS_API_KEY` if ever deployed**)
- [x] Every role page shows the same numbers from the same check (`load-project-view.integration.test.ts`)

### Clarity
- [x] Manager has 4 tabs (`Home`, `Plan`, `Work`, `Team`); other roles have one page
- [x] Each page answers its question in the first sentence
- [x] No more than 3 attention items show at once (`attention.test.ts`)
- [x] No term from the Section 9 "Avoid" column appears outside full detail
- [x] Every empty state says what to do next

### Quality & Manual Checks
- [x] `npx tsc --noEmit`, `npm test`, and `bash scripts/test-db.sh` pass with real output logged above
- [ ] Full `npm run build` page-data collection on Node.js 22 (compiled + type-checked cleanly; blocked on `/api/auth/callback/google` under Node 26 while local Homebrew `node@22` has a broken `libsimdjson` dylib)
- [ ] **Not done (manual browser check):** View every state at 375px and 1440px (fixtures ready at `/dev/project-pages-preview` in `next dev`)
- [ ] **Not done (manual keyboard check):** Walk through every flow with a keyboard alone
- [ ] **Not done (manual E2E UI check):** Run a Kafka replay project in the live UI from import → check → approve → undo and open every old redirect URL
- [ ] **Not done (human-only test):** 5-person, 10-second comprehension test on Home (cannot be run by a coding agent)

---

## Finishing pass (2026-12-27)

Bugs fixed:
- After the recommended plan was rejected, the next alternative was shown as "Recommended". Now nothing is recommended until the next check.
- "Approve" under Other plans applied the plan with no confirmation. All plans now use `ConfirmPlanDialog`.
- A failed approval, rejection or undo was reported as "Last check failed". It now has its own message.
- The Plan badge and Executive page counted every alternative as a decision. They now count one per recommended plan.
- Links to older checks did nothing once Plan was open.
- Executive said "All on track" when promises were at Watch.
- Staleness said "Tickets changed" for any change, including a rejection or a budget edit.
- A plan's missing cost was shown as "No cost change".
- The probability curve could disagree with the headline; it is hidden unless both match.
- Super users who aren't members saw buttons that the server always refuses. They now see pages read-only.

Simplified:
- Headline reads "42% chance of finishing by Jan 22". "Check again" sits beside the check's age, once per page.
- Plan starts with the answer, then the decision, then the proof. Removed the "Show full detail" switch.
- Removed `setup_missing` from "Needs you" (the "Not checked" line covers it) and the duplicate first-visit buttons.
- Objections have their own line on Home, and items that show numbers have a "How we know" link.
- Settings pages have their own row. "View as" says what each role sees.

`/dev/project-pages-preview` now also covers Plan, Executive, the project bar, and the out-of-date and rejected-plan states.

Also fixed: a missing inline value rendered a `<div>` inside a `<p>` (hydration error), and closing a receipt or confirmation dropped keyboard focus.

Verified: `tsc` 0 errors; 104 unit and 25 integration tests pass; `next build` passes on Node 22.24.0; lint has the same 2 `no-undef` errors as before this work. In the preview, Home, Plan and Executive have no sideways scroll at 375px in all 10 states, and focus returns after closing dialogs.

Not verified: signed-in pages with real data (including Developer, QA, Finance, Sales, Team and Work visually), the live import → check → approve → undo run, old redirect URLs, and the 5-person test.

### Follow-up cleanup (2026-12-27)
- **Lint now 0 errors**: Fixed the last 2 pre-existing `no-undef` errors (`ReturnType<typeof setInterval>` in `developer-dashboard-client.tsx:299` and `type FormEvent` in `delivery-engine-client.tsx:1437`).
- **375px overflow audit on unchecked pages**: Updated `WorkBar` tablist (`work-bar.tsx`) and Developer tablist (`developer-view-client.tsx`) to wrap cleanly (`flex-wrap`, `max-w-full`), and added `max-w-full` to truncated ticket/PR links in `developer-view-client.tsx` and `qa-tester/page.tsx`.
- **Re-verified**: `npx tsc --noEmit` (0 errors), `npm run lint` (0 errors), `npm test` (104/104 unit tests pass), `bash scripts/test-db.sh` (25/25 integration tests pass).
- **Local dev stack ready**: PGlite running on `127.0.0.1:54330` (schema pushed) and `next dev` running on `http://localhost:3001`, awaiting live signed-in Chrome verification.

## Second check (2026-12-27)

Looked at what the finishing pass could not vouch for: Developer, QA, Finance, Sales, Team, Work and the actions behind them.

**Was broken, now fixed**

- Ticket and sprint actions, New ticket, the ticket list and Members only worked for the project **owner**. Members now read and edit tickets, viewers read, and only the owner, admins and the project manager archive tickets or change the release (`requireWorkAccess`).
- Ticket links on Board, Backlog and Timeline went to an address that does not exist.
- Nobody could pick an assignee. It is now on the ticket page, in the ticket form and in each list row's menu. "Assign them" on Home opens exactly those tickets.
- Editing a ticket erased its start and due dates.
- The older agent actions checked sign-in but not membership, and could mark a plan approved without applying it.
- Developer board cards did nothing when clicked. New ticket stayed on the form after saving.

**Clearer**

- Search and filters on the ticket list. Finance, Sales and Developer say how old their numbers are and whether the project changed since.
- A simulated chance is never shown as 0% or 100%, only `<1%` or `>99%`.
- Tickets moved to the next release are counted apart from a developer's current work.
- Hourly rates can be cleared, and only people on the project can have one. Saving contract details no longer claims the forecast already includes them.

**Verified**

- `role-pages.integration.test.ts` renders all eight role pages from a real database as owner, developer, viewer and outsider, and exercises the permissions above. Only sign-in and the Next.js router are faked.
- Ticket list, Team and developer board in a browser at 375px through `/dev/project-pages-preview`.

**Not verified**

- A real Clerk sign-in, a live Jira import and write-back, and the test with five people.
