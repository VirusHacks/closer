# Commando Agent Network: build plan

A self-contained brief for whoever builds this (a person or any coding agent). It assumes no access to earlier conversations. Read all of it before writing code.

---

## 1. What we are building, and why

**The problem.** In a software team, one risk (a launch date slipping) touches every role, but each role learns about it late and separately:
- the PM, in a status meeting;
- developers, when priorities suddenly change;
- finance, when the bill arrives;
- sales or account, after they have already promised the customer a date;
- leadership, in a slide.

Status meetings, pings and spreadsheets carry that information, slowly and inconsistently.

**The product.** Commando is one source of truth that sits on top of the tools a team already uses: GitHub today, Jira next. A small network of **role agents** watches the project. When something changes, the agents work out what it means for each role and pass it along. The PM sees the whole chain in one view and approves or rejects what is proposed. Every role then sees what changed for them.

**The non-negotiable principle: the agents do real math, not chat.** Every number an agent shows comes from a deterministic engine that already exists in this repo:
- the delivery forecast;
- the option comparison;
- the money model;
- the resource allocation with Thompson sampling.

A language model is used only to phrase a short human summary of numbers it is given. It never invents a number and never decides on its own. If no language model is available, the product still works, using plain templates.

**Who it is for.** Engineering managers, tech leads, PMs and their stakeholders (finance, sales or account, leadership) at companies that run on GitHub or Jira. The first audience for the demo is people who work at large tech companies.

**What success looks like.** A real team could connect a project and get value in minutes:
1. Run a check, or wait for the daily run.
2. See "Feb 9 is now 68% likely".
3. See which options the network proposes, with their effect on dates and cost.
4. Approve one.
5. Watch the developer, finance, sales and leadership views update, with the numbers matching everywhere.

### Goals
1. **Role agents.** Five deterministic agents (Delivery, Options, Cost, Commitment, Status) plus a Developer action step. They communicate through typed events stored in the database, each carrying real numbers.
2. **Network view for the PM.** A live graph of agents and roles, a timeline of the latest event chain, and approve or reject actions. Approving applies the change for real, can be undone, and triggers a re-forecast.
3. **A feed per role.** Every role page shows what changed for that role, with numbers identical to the PM's view.
4. **Swappable AI providers.** Replace every hard-coded OpenAI call with one layer that supports Groq, OpenRouter and Gemini, with a fallback chain. The owner has no working OpenAI key.
5. **Production-ready.** Authentication and per-project access on every server action, input validation, idempotent background jobs, loading, empty and error states, tests, additive-only database migrations, and setup docs.

### Non-goals for this build
- **Jira integration.** It comes next. Leave a clean seam for it (section 9), but do not build it now.
- Writing back to GitHub or Jira.
- New "chatty" LLM agents, and agents talking in free text to each other.
- The QA tester area (it is a stub; leave it alone).
- Rebuilding the sales area's CSV upload and chart features.

### Anti-goals (what would make this a failure even if it technically works)
- **Any number that differs between two screens.** For example, the PM view shows 68% while the developer feed shows 67%.
- **An agent output that cannot be traced** back to the engine call and inputs that produced it.
- **A graph that animates but carries nothing,** meaning decorative edges with no real events behind them.
- **Changes to the forecasting math** (`src/lib/forecast/*`), or to results, in order to make a demo look better.
- **Running migrations against, or writing to, the shared database** in `~/Desktop/Projects/Commando-AI/.env`.

---

## 2. Repository and environment

- **Repo checkout:** `~/Desktop/Projects/commando-build`, a git worktree.
- **Branch:** `build/delivery-core`. Work on a new branch `build/agent-network` cut from it. Commit in small, logical steps.
- **Stack:** Next.js 14.2.35 (App Router, server actions), Prisma 6.4.1, Postgres, Clerk auth, Inngest (background jobs), Recharts, Tailwind and shadcn/ui, `@xyflow/react` 12 (installed; use it for the graph), and the Vercel AI SDK `ai@^4.1`.
- **Node:** use **Node 22**, at `/opt/homebrew/opt/node@22/bin`. Node 26 breaks a dependency (`buffer-equal-constant-time`).
- **Local database:**
  - A local PGlite server on port **54330**.
  - It is currently started by `/private/tmp/claude-501/s/435600753379/scratchpad/demo-db.sh`, with data in `/private/tmp/claude-501/s/435600753379/scratchpad/pgdata`. That is a temporary folder and is lost on reboot.
  - The command it runs: `node node_modules/.bin/pglite-server --port=54330 --max-connections=6 --db=<data dir>`, run from a folder with `@electric-sql/pglite-socket` installed.
  - **Phase 0 moves this to a durable, gitignored location inside the repo.**
- **Environment:** `.env.local` (gitignored, chmod 600) holds Clerk dev keys and `DATABASE_URL` pointing at the local PGlite database (connection string with `pgbouncer=true`). `NEXT_PUBLIC_URL=http://localhost:3010`.
- **Dev server:** `PATH=/opt/homebrew/opt/node@22/bin:$PATH NEXT_TELEMETRY_DISABLED=1 node node_modules/.bin/next dev -p 3010`
- **Demo projects already in the local database:**

  | Project | Key | Project id | Notes |
  |---|---|---|---|
  | **Web app relaunch** | MM3518 | `42c32a8c-a2ab-4f6f-9ca2-ac000461b124` | Internal team with a budget and no contract. The main demo. |
  | **Client portal** | MM9371 | `c4958bd2-e7e2-4fe8-8fb0-4655dba9f338` | Fixed-price agency version. |

  - **Where the data comes from:** both are replays of the real `mattermost/mattermost-webapp` release history, created by `scripts/import-github-demo.ts`. Dates are shifted so that "today" is halfway through release v7.7.0. Team rates and budgets are illustrative.
  - **Owner:** Clerk user `user_3NuOfORuvAzdCbfFkGbLnVuzbxF`.
- **Live numbers on Web app relaunch**, as the Delivery forecast page shows them today. Use them as your sanity check; they come from the engine, so do not hard-code them:

  | Measure | Value |
  |---|---|
  | Promise | Feb 9, 2027, **68%** on time |
  | Likely date (50%) | Jan 31 |
  | Safe date (85%) | Feb 22 |
  | Work left | 61 items, at a pace of 9.9 a week |
  | Calibration | tuned on 19 past checkpoints |
  | Budget | $362,000, with a 31% chance of going over |
  | Option: move 13 lowest-priority items to a later phase | **84%** on time, saves $25.7k |
  | Option: add one developer | 74%, 5 days earlier, costs $13.5k more |
  | Option: short push (+20% hours for 3 weeks) | 72%, costs $2,037 more |
  | Risk check: one person out for 2 weeks | 62% |
  | Custom: 8 items out + 1 person | 83%, saves $2,446 |
  | Real outcome | the release finished Feb 24 |

### Safety rules (follow always)
- Never run `prisma migrate`, `db push`, or any write against the database in `~/Desktop/Projects/Commando-AI/.env`. Only the local PGlite database.
- Never print, log or commit API keys. Read keys from `process.env` on the server only.
- Do not change the forecasting math or calibration in `src/lib/forecast/*`. You may add new exported helpers that call it.
- Migrations are additive only (new tables, columns and enum values). Do not drop or rename anything.
- Keep the existing pages working: Delivery forecast, Resource planning, Agent collaboration, the finance and developer pages.

---

## 3. What exists today (verified)

### Strong, real, reuse it
- **`src/lib/forecast/`:** the delivery forecast.
  - **Method:** a week-by-week bootstrap Monte Carlo (10,000 runs, Bayesian bootstrap), self-calibration, and a money model.
  - **Scenarios and interventions:** ADD_PEOPLE, REMOVE_PEOPLE, REDUCE_SCOPE, OVERTIME, CHANGE_ORDER, CAPACITY_CHANGE.
  - **Other pieces:** commitments, Thompson sampling (`bandit.ts`), and daily jobs (`jobs.ts`).
  - **Main API in `service.ts`:** `getForecast(...)` returns `ForecastDTO`; `compareDeliveryOptions(...)` returns `OptionsComparisonDTO` (options are tested with a shared random seed and ranked with `pickRecommended`); there are also `compareCustomOption(...)` and `saveForecast(...)`.
  - **Tests:** `forecast.test.ts` and integration tests.
- **`src/lib/resource-allocation/`:** `calculateDeliveryConfidence`, `identifyDeliveryRisks`, `calculateTeamUtilization` and `generateRecommendations` in `engine.ts`; `loadRecommendationHistory` and `measureRecommendationOutcomes` in `learning.ts` (Thompson sampling over past recommendation outcomes). The Resource planning page uses it.
- **Status history:** the `IssueStatusChange` log is maintained automatically by a Prisma `$extends` in `src/lib/db.ts`. Explicit timestamps win, and an AsyncLocalStorage context labels the source (`withStatusChangeContext`).
- **Background jobs in `src/lib/inngest/functions.ts`:** `agentThink`, `planningCycle`, `agentHeartbeat`, `dailyForecastFanOut`, `refreshProjectForecast`. The Inngest route is public in middleware.
- **Database models to reuse** (`prisma/schema.prisma`):
  - **Work and team:** `Project`, `ProjectMember` (with `DepartmentRole`: DEVELOPER, QA_TESTER, FINANCE, SALES, EXECUTIVE, PROJECT_MANAGER), `Issue`, `Sprint`, `IssueStatusChange`, `ResourceAllocation`, `ResourceConfig`, `ResourceAuditLog`, `Recommendation`, `RecommendationOutcome`.
  - **Delivery:** `DeliveryCommitment`, `DeliveryPrediction`, `DeliveryScenario`, `VelocitySnapshot`.
  - **Money:** `Budget`, `Expense`, `CostHistory`, `BudgetAlert`.
  - **Agents:** `AgentProfile`, `AgentMessage` (with threading via `threadId` and `parentId`), `AgentDecision` (with statuses PROPOSED through PENDING_HUMAN, APPROVED_BY_HUMAN and so on, plus `impactEstimate`), and `AutonomyLevel`.
- **Delivery forecast UI:** `src/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/`, with components in `_components/forecast/` (`forecast-hero`, `probability-curve`, `money-panel`, `pace-chart`, `options-panel`, `accuracy-card`, `contract-settings`). Reuse their formatting helpers from `format.ts` so numbers look identical everywhere.

### Exists but needs rework
- **`src/lib/agents/`:** `base-agent.ts`, `manager-agent.ts`, `developer-agent.ts`, `optimizer-agent.ts`, `message-bus.ts`, `context-builder.ts`, `factory.ts`.
  - **The problem:** these agents are LLM-prompted: `generateText({ model: openai('gpt-4o-mini') })`, parsed from free text. Their numbers are not guaranteed to match the engines, and there is no working OpenAI key.
  - **What to do:** keep the message bus and database models. Add the deterministic role agents beside them, and switch the existing agents to the new AI provider layer.
- **Hard-coded OpenAI or Gemini call sites** (all must move to the provider layer in Phase 1):
  - `src/lib/agents/base-agent.ts`
  - `.../project-manager/agent-collaboration/_actions/agent-actions.ts`
  - `src/lib/workflow-executor.ts`
  - `src/lib/ai/{ai.actions.ts,gemini.client.ts,commit-analyzer.ts,index.ts,ai.types.ts}`
  - `src/app/api/{chat,ai/agent,ai/dev-plan,ai/dev-agent,calendar/ai,drive/ai,gmail/ai,generate-workflow,generate-chart,transcribe}/route.ts`
  - `src/app/(main)/(pages)/workflows/editor/[editorId]/_components/node-config-modal.tsx`

  `transcribe` is speech-to-text: support it with Groq Whisper if a Groq key is present, otherwise leave it disabled with a clear message.

### Thin or not wired to project data
- **Sales** (`projects/[projectId]/sales/*`, 7 pages): runs on CSV uploads and chart components with sample data. There are **no** Lead, Customer or Order tables. Do not build on those charts for the network; add a real "Delivery promises" card driven by `DeliveryCommitment` and the forecast (section 5).
- **Executives page:** about 300 lines. Give it a real "One-line status" card from the Status agent.
- **QA tester page:** a stub. Out of scope.
- **Finance and developer pages:** read real data (issues, expenses, cost history, allocations). Add the network feed cards to them.
- **Integrations:**
  - **GitHub:** the import exists (`scripts/import-github-demo.ts`, `src/lib/github-app.ts`).
  - **Jira:** no connector exists. Apache's public Jira can be read without logging in (REST `GET https://issues.apache.org/jira/rest/api/2/search?jql=...&expand=changelog` works and returns status changes and fix versions). Its sprint board API needs authentication. Not part of this build.

---

## 4. Approaches considered

| Approach | Upside | Downside | Decision |
|---|---|---|---|
| **A. Deterministic role agents on typed events, plus a PM network view and role feeds** | Trustworthy and explainable; numbers match everywhere; works without a language model; usable by real teams | More careful engineering than prompting | **Chosen** |
| B. Keep the LLM-prompted agents and make them talk more | Fast and flashy | Numbers drift, can't be audited, needs paid keys; the "fancy AI" trap | Rejected |
| C. Two-way Jira sync first | Strongest "plugs into your stack" story | Needs the owner's own Jira Cloud site and token; big scope; the network still missing | After A |

---

## 5. Design

### 5.1 AI provider layer (Phase 1)

Create `src/lib/llm/` with these files:
- `providers.ts`: builds AI SDK models from the environment.
- `index.ts`: `getModel(task)`, `generateTextSafe`, `generateObjectSafe`.
- `health.ts`: reports which providers are configured, never the key values.

**Packages** (they must match `ai@4.x`; pin versions that declare `ai@^4` or work with it):
- `@ai-sdk/groq` (v1.x) for Groq.
- `@ai-sdk/google` (v1.x) for Gemini.
- OpenRouter: either `@openrouter/ai-sdk-provider` (pick a version compatible with ai 4), or `createOpenAI({ baseURL: 'https://openrouter.ai/api/v1', apiKey })` from the installed `@ai-sdk/openai`, plus `HTTP-Referer` and `X-Title` headers. The second option needs no new package.

**Environment variables** (document them in `.env.example`; the owner fills in the real keys):
```
GROQ_API_KEY=
OPENROUTER_API_KEY=
GEMINI_API_KEY=            # already present; also accept GOOGLE_GENERATIVE_AI_API_KEY
OPENAI_API_KEY=            # optional, last in the chain
LLM_PROVIDER_ORDER=groq,openrouter,gemini,openai
LLM_MODEL_FAST=            # optional overrides per provider, e.g. groq:llama-3.3-70b-versatile
LLM_MODEL_SMART=           # e.g. openrouter:<model id the owner chooses>
LLM_TIMEOUT_MS=20000
LLM_DAILY_CALL_CAP=500     # per project, protects free tiers
```

**Behaviour:**
- **Fallback chain:** `getModel('fast' | 'smart' | 'json')` returns the first configured provider. On an error, a 429, a timeout or invalid JSON, `generate*Safe` retries with the next provider in `LLM_PROVIDER_ORDER`.
- **Defaults:** keep them sensible and easy to change in one file. Groq: a current Llama 3.x 70B or 8B instant model. Gemini: a current Flash model. OpenRouter: a capable free or cheap model. Verify model IDs against each provider's current model list at build time; do not trust memory.
- **Structured output:** use `generateObject` with a zod schema. If a provider does not support structured output, fall back to JSON mode plus zod parsing.
- **Instrumentation:** log provider, model, latency and outcome (no prompt content in production logs). Enforce `LLM_DAILY_CALL_CAP`.
- **Health endpoint:** `GET /api/llm/health` (authenticated) returns `{ providers: [{ name, configured, lastOk, lastError }] }`. Show it in project settings.
- **Migration of call sites:** move every call site listed in section 3 to `getModel` or `generate*Safe`. The app must build and run with **only** a Groq key, **only** an OpenRouter key, or **only** a Gemini key.
- **No AI at all:** with no key configured, AI-only features show a clear "Add an AI key in settings" state; nothing crashes. The agent network works fully without any key (section 5.2).

### 5.2 The agent network (Phases 2–3)

**Roles:**

| Agent | Represents | Listens to | Engine it calls | Emits |
|---|---|---|---|---|
| **Delivery** | PM | issue status changes, sprint changes, daily schedule, manual "Run check" | `getForecast` | `FORECAST_UPDATED` every run; `RISK_RAISED` when on-time odds cross a threshold band (default ≥85 safe, 70–85 watch, <70 at risk) or fall ≥5 points since the last run |
| **Options** | PM / Resource | `RISK_RAISED`, manual | `compareDeliveryOptions` (+ `generateRecommendations` and its Thompson-sampled outcome history for who should do what) | `OPTION_PROPOSED`, one per option (top 3 plus the risk check), each with the date and odds change and the recommended flag; creates an `AgentDecision` in `PENDING_HUMAN` |
| **Cost** | Finance | `OPTION_PROPOSED`, `FORECAST_UPDATED` | money model (`ForecastDTO.money`, option `vsBaseline.p85CostDelta` / `p85MarginDelta`) | `COST_ASSESSED`: cost change per option, over-budget probability, budget alerts |
| **Commitment** | Sales / Account | `FORECAST_UPDATED`, `DECISION_APPLIED` | forecast dates against `DeliveryCommitment` rows (and the project target date) | `COMMITMENT_ASSESSED`: safe date to promise (85%), at-risk commitments with their odds |
| **Status** | Leadership | the end of a chain (`COST_ASSESSED` + `COMMITMENT_ASSESSED`, or `DECISION_APPLIED`) | template, optionally phrased by a language model (numbers passed in; the output is checked so that every number in it appears in the input) | `STATUS_PUBLISHED`: one line plus three bullet facts |
| **Developer step** | Developers | `DECISION_APPLIED` | apply scope or allocation changes | `WORK_CHANGED`: per developer, which tickets moved or were reassigned |

**Event model** (new, additive Prisma model; keep `AgentMessage` for the existing agents):
```prisma
enum NetworkEventType {
  FORECAST_UPDATED RISK_RAISED OPTION_PROPOSED COST_ASSESSED
  COMMITMENT_ASSESSED STATUS_PUBLISHED DECISION_APPROVED DECISION_REJECTED
  DECISION_APPLIED DECISION_UNDONE WORK_CHANGED
}
enum NetworkRole { DELIVERY OPTIONS COST COMMITMENT STATUS DEVELOPER HUMAN }

model NetworkEvent {
  id         String           @id @default(uuid())
  projectId  String
  project    Project          @relation(fields: [projectId], references: [id], onDelete: Cascade)
  chainId    String           // one chain = one trigger and everything it caused
  causedById String?          // parent event
  type       NetworkEventType
  source     NetworkRole
  audience   DepartmentRole[] // which roles see it in their feed
  title      String           // short, plain language, numbers included
  payload    Json             // typed per event type (zod schemas in src/lib/network/events.ts)
  inputsHash String           // hash of the engine inputs, for traceability and idempotency
  decisionId String?          // links to AgentDecision when relevant
  actorId    String?          // clerkId for human events
  createdAt  DateTime         @default(now())
  @@index([projectId, createdAt])
  @@index([chainId])
}
```
Add a relation field on `Project`. Each payload type has a zod schema and is validated on write and read. Payloads store the exact numbers shown in the UI: probabilities to 3 decimals, ISO dates, dollar amounts.

**Orchestration** (`src/lib/network/`):
- `events.ts`: types and zod schemas.
- `agents/*.ts`: one pure function per agent: `(context, triggerEvent) => NetworkEventDraft[]`. Agents do not call the database directly; a runner loads the context and persists the results. This keeps the agents unit-testable.
- `runner.ts`: `runChain(projectId, trigger)`. It executes the agents in dependency order inside one chain, persists events, and stops when nothing new is emitted. It is idempotent: if an identical `inputsHash` was emitted for the same agent within the last N minutes, it skips.
- **Inngest:** add `network/check.requested` (manual), and hook `dailyForecastFanOut` and issue status changes (debounced, e.g. 10 min per project) into it. Each step is retryable.
- **Local fallback:** a server action `runNetworkCheck(projectId)` that calls `runChain` directly when Inngest is not running, so local development and the demo work without the Inngest dev server.

**Decisions** (human in the loop):
- Options become `AgentDecision` rows (status `PENDING_HUMAN`), with `impactEstimate = { onTimeBefore, onTimeAfter, safeDateBefore, safeDateAfter, costDelta }`.
- **Approve** in the PM network view does the following:
  1. Records `DECISION_APPROVED`.
  2. Applies the change.
  3. Records `DECISION_APPLIED` and `WORK_CHANGED`.
  4. Re-runs Delivery, then Cost, then Commitment, then Status as a follow-up chain, so every view shows the new forecast.
- **How each option type is applied:**
  - **Reduce scope (move N items):** create or reuse a sprint named "Next release" (status PLANNED) and move the N lowest-priority open issues there. "Lowest priority" means priority, then newest first, unless the options engine already returns a specific list; prefer the engine's list if it exists. Log a `ResourceAuditLog` row.
  - **Add a person:** create a `ResourceAllocation` for a chosen member or a placeholder "New hire (planned)", with the rate from project settings.
  - **Overtime:** store it as a temporary capacity change on `ResourceConfig`, with an end date.
  - **Change order** (fixed-price only): record the expected revenue change; dates stay the same.
- **Undo:** reverses the stored change (moves the issues back, deletes the allocation) and records `DECISION_UNDONE`.
- **Reject:** records `DECISION_REJECTED` with an optional note.
- **Learning:** feed approvals and rejections into `RecommendationOutcome`, so the Thompson sampler learns from them.
- **Respect `AutonomyLevel`:** MONITOR and SUGGEST never auto-apply. Default to SUGGEST.

### 5.3 PM network view (Phase 3)

- **Route:** `src/app/(main)/(pages)/projects/[projectId]/project-manager/network/page.tsx`.
- **Shortcut:** add an "Agent network" tile next to "Delivery forecast" on the project page (`project-manager/page.tsx`), with the description "Who knows what, and what's waiting on you".
- **Layout:**
  - **Header:** a status line from the latest `STATUS_PUBLISHED` event; a "Run check now" button; the last-run time; and an AI-provider badge from the health endpoint.
  - **Graph** (`@xyflow/react`, fixed deterministic layout, not force-directed):
    - **Nodes:** left to right: Delivery, then Options, then Cost and Commitment, then Status. A row of role nodes underneath: PM, Developers, Finance, Sales/Account, Leadership.
    - **Edges:** follow who listens to whom. An edge highlights when an event in the selected chain travelled along it, labelled with the key number (for example "Feb 9: 68%" or "saves $25.7k"). Animation is driven by real events only; no fake motion.
    - **Clicking a node** shows that agent's latest output and its inputs, so its numbers can be traced.
  - **Chain timeline** (right panel): the selected chain's events in order, in plain language, with numbers and timestamps. A chain picker shows the latest by default.
  - **Waiting on you:** pending decisions, each with before and after odds, safe-date change, cost change and the Approve / Reject / Undo buttons. Use the same visual language as `options-panel.tsx`.
- **States:**
  - **Empty** (no events yet): "Run your first check".
  - **Loading:** skeletons.
  - **Error:** retry button.
  - **Not enough history:** reuse the Delivery forecast's existing message.

### 5.4 Feed per role (Phase 4)

Build one reusable `NetworkFeed` component (role filter, the latest N events, links to the network view), plus one specific card per role:
- **Developer page:** "Changes to your work". `WORK_CHANGED` events for the signed-in user: tickets moved to the next release or reassigned, with links to the issues.
- **Finance page:** "Cost of open decisions" (`COST_ASSESSED`) and the current over-budget probability.
- **Sales:** add a "Delivery promises" card on the sales overview, from `COMMITMENT_ASSESSED`: the safe date to promise, each `DeliveryCommitment` with its odds, and any that are at risk. It must not depend on the CSV data.
- **Executives page:** "One-line status" (`STATUS_PUBLISHED`) plus the three facts, and a link to the chain.
- **Project page:** a small "Network" widget with the latest status and the number of pending decisions.
- **Everywhere:** the same formatting helpers. Numbers come only from event payloads, never recomputed client-side.

**Notifications** (optional if time allows): Slack and Discord webhook models already exist. Post `STATUS_PUBLISHED` and `PENDING_HUMAN` decisions to a configured channel. Off by default.

### 5.5 Production readiness (all phases)

- **Access control:** every server action and route checks the Clerk session and project membership (`ProjectMember` or owner). Write actions (approve, reject, undo, run check) need PM, Admin or Owner. Role feeds respect `DepartmentRole`.
- **Validation:** zod on every server action's input and on every event payload.
- **Background jobs:** idempotency keys, retries with backoff, per-project debounce, and no duplicate chains on double-click (disable the button while running, and lock on the server).
- **Performance:** forecast runs are heavy (10,000 runs). Reuse `saveForecast` and cached results when inputs have not changed (`inputsHash`). Target under 3 seconds for "Run check now" on the demo project.
- **Observability:** structured logs per chain (`chainId`) and an error boundary per page.
- **Testing:**
  - **Unit tests:** every agent function, with fixed inputs and the expected events.
  - **Provider fallback:** mocked providers.
  - **Integration test on PGlite:** a full chain on a seeded project, then approve, apply and re-forecast, checking that the numbers are consistent across feeds.
  - Keep the existing tests green, including `forecast.test.ts`.
- **Migrations:** one additive migration. Document how to apply it locally.
- **Docs:**
  - `docs/AGENT_NETWORK.md`: architecture, events, how to add an agent.
  - `.env.example`: updated.
  - A "Getting started for a real team" section: create a project, import history (GitHub script today), run a check, approve.
- **Seed or demo script:** `scripts/network-demo.ts`. It runs the first chain on Web app relaunch so the demo starts from a realistic state. It must use the engines; never hard-code numbers.

---

## 6. Phases, order and acceptance criteria

### Phase 0: groundwork (≈2 h)
- Move the local PGlite server into the repo: `scripts/dev-db.sh`, with data in `.local/pgdata` (gitignored). Migrate the current data with a copy while the server is stopped, so the demo projects survive.
- Add a short `docs/LOCAL_DEV.md` covering Node 22, the database, the dev server and Inngest dev (optional).
- Create the branch `build/agent-network`.
- **Done when:** a fresh terminal can start the database and the app from the docs, and both demo projects load.

### Phase 1: AI provider layer (≈0.5 day)
- Section 5.1 in full; migrate every call site.
- **Done when:**
  - The app builds (`next build`) and lint passes.
  - With only `GROQ_API_KEY` set (and again with only OpenRouter, and only Gemini), the Agent collaboration page and chat route return answers.
  - With no key, they show a clear message and do not crash.
  - The health endpoint reports correctly.
  - Unit tests cover fallback on 429 and timeout.

### Phase 2: events and agents (≈1 day)
- The `NetworkEvent` migration, zod schemas, the five agents plus the developer step as pure functions, the runner, Inngest wiring, and the local fallback.
- **Done when:**
  - On Web app relaunch, `runNetworkCheck` produces one chain: `FORECAST_UPDATED` (68% for Feb 9), `RISK_RAISED`, `OPTION_PROPOSED` ×4 (move 13 → 84%, add one → 74%, short push → 72%, risk check → 62%), `COST_ASSESSED`, `COMMITMENT_ASSESSED` (safe date Feb 22), and `STATUS_PUBLISHED`.
  - Every number equals what the Delivery forecast page shows at the same moment.
  - Running it twice within the debounce window creates no duplicates.
  - Unit and integration tests pass.

### Phase 3: decisions and the PM network view (≈1 day)
- The network page, the graph, the chain timeline, Approve / Reject / Undo with real changes, follow-up chains, and the project page tile.
- **Done when:**
  - Approving "move 13 items" moves exactly those issues to "Next release".
  - The follow-up chain shows on-time for Feb 9 at the engine's new value. Expect about 84%; it must equal what the Delivery forecast page shows afterwards.
  - Undo restores the issues and the forecast.
  - The graph highlights only the edges events travelled along.
  - The page works at 1440×810 and 1920×1080 and on a laptop screen, with keyboard focus visible.

### Phase 4: role feeds and hardening (≈0.5–1 day)
- The feed cards (5.4), permissions, empty and error states, docs, the demo script, and an end-to-end check.
- **Done when:**
  - After approving an option, the developer feed (for the assignee), finance, sales promises, the executive status and the project widget all show consistent numbers.
  - A user who is not a member cannot read or act.
  - `next build` passes and all tests are green.

**Cut line if time runs short:** keep Phases 0–3 complete and polished. In Phase 4 the minimum is the developer and executive cards; finance and sales may come after the demo.

---

## 7. The demo the build must support

The video will be recorded from the real app in Chrome, in one continuous take. It must work flawlessly on Web app relaunch:
1. Projects, then Web app relaunch, then the project page, where the "Agent network" tile is visible next to "Delivery forecast".
2. The network view, then "Run check now". The chain appears:
   - Delivery: "Feb 9 is 68% likely; safe date Feb 22".
   - Options: three proposals.
   - Cost: the cost change for each.
   - Commitment: "safe to promise Feb 22; the Feb 9 promise is at risk".
   - Status: one line.
3. Clicking the Options node shows its inputs.
4. Approve "Move 13 lowest-priority items". The follow-up chain updates Feb 9 to the new odds (about 84%).
5. The developer page shows the moved tickets for that developer; the executive page shows the new one-line status; the sales card shows the promise date.
6. Optionally: the Delivery forecast page confirms the same numbers.
7. **Reset for retakes:** Undo restores the starting state exactly. Also provide `scripts/network-demo.ts --reset`.

---

## 8. Things left to the builder's judgement

- Exact model IDs per provider (verify them against current provider docs).
- Visual details of the graph within the existing design language: dark UI, DM Sans, blue `#338ced` accents, amber for risk, green for on-track. See `docs/UI_STYLE_GUIDE.md` and the existing forecast components.
- Thresholds and debounce values (make them constants and document them).
- Whether the existing LLM agents (Manager, Developer, Optimizer) are shown in the graph. Default: no. Keep their page working via the new provider layer, but the network view shows only the deterministic agents.

## 9. The Jira seam (for the next build, not this one)

- Define an `IssueSource` interface in `src/lib/sources/`: `listReleases`, `listIssues(release)`, `statusHistory(issue)`, `people`.
- Express the existing GitHub import through it, so a Jira source can be added without touching the network.
- **Jira notes for later:**
  - **Apache's public Jira:** readable without logging in through REST v2 search with `expand=changelog`. Fix versions map to releases. The changelog gives status transitions, which feed `IssueStatusChange`. Sprints need authentication.
  - **A team's own Jira Cloud:** a free site plus an API token, which the owner creates and puts in their environment. That enables both read and write-back.

## 10. Definition of done (whole build)

1. Every item in section 6 meets its acceptance criteria. `next build`, lint and all tests pass.
2. With only one of the Groq, OpenRouter or Gemini keys configured, all AI features work. With none, the network still works fully.
3. The demo in section 7 runs end to end three times in a row, with Undo between runs, and identical numbers each time.
4. No number differs between screens. Every agent output can be traced to its engine inputs.
5. No changes in `src/lib/forecast/*` math, and no writes to the shared database.
6. Docs are updated: `AGENT_NETWORK.md`, `LOCAL_DEV.md`, `.env.example`.
7. Work is committed on `build/agent-network` in logical commits, with a short summary of what was built, what was verified, and anything left.
