# Agent network

A deterministic network of role agents that turns one project change into synchronized, math-backed updates for every role: PM, Developers, Finance, Sales/Account, and Leadership.

---

## 1. Core principle: math first, never chat

Every number emitted by the network comes directly from the existing deterministic engines:
- **Delivery forecast:** `src/lib/forecast/service.ts` (`getForecast`, 10,000-run calibrated bootstrap Monte Carlo).
- **Option comparison:** `src/lib/forecast/service.ts` (`compareDeliveryOptions`, shared random seed, `pickRecommended`).
- **Money & margin model:** `src/lib/forecast/money.ts` (`forecastMoney`).
- **Commitment scoring:** `src/lib/forecast/commitments.ts` (`probabilityFromForecast`).
- **Resource allocation & learning:** `src/lib/resource-allocation/engine.ts` (`generateRecommendations`) and `learning.ts` (`loadRecommendationHistory`, Thompson sampling over `RecommendationOutcome`).

Language models (`src/lib/llm/`) are **optional** and disabled by default for Status headlines (`LLM_STATUS_PHRASING=false`) so every run produces deterministic, calibrated wording. When opted in (`LLM_STATUS_PHRASING=true`), every numeric token is checked by `verifyNoInventedNumbers()` and certainty/overclaiming words (`ensures`, `guarantees`, `definitely`, etc.) are rejected by `verifyNoOverclaiming()` (`src/lib/network/number-guard.ts`). If the model alters a number, overclaims probabilistic odds, or no AI key is configured, the Status agent falls back deterministically to the template.

All screens display numbers straight from stored `NetworkEvent` payloads using the shared formatting helpers in `src/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format.ts` (`formatDay`, `formatMoney`, `formatPercent`, `formatDayShift`).

---

## 2. Architecture & event flow

```
Trigger (manual / daily cron / status change / decision applied)
   │
   ▼
Delivery Agent ──(FORECAST_UPDATED, RISK_RAISED)──► Options Agent ──(OPTION_PROPOSED + AgentDecision)──┐
   │                                                     │                                              │
   ├──────────────────(FORECAST_UPDATED)─────────────────┼────────────► Cost Agent (COST_ASSESSED) ─────┤
   │                                                     │                                              ▼
   └──────────────────(FORECAST_UPDATED)─────────────────┴────────────► Commitment Agent ───────► Status Agent
                                                                         (COMMITMENT_ASSESSED)    (STATUS_PUBLISHED)

Human PM approves an AgentDecision:
   DECISION_APPROVED ─► real DB mutation + ResourceAuditLog + RecommendationOutcome
                     ─► DECISION_APPLIED + Developer Step (WORK_CHANGED)
                     ─► Follow-up chain (Delivery -> Cost -> Commitment -> Status)
```

### Event catalog (`NetworkEventType` + Zod schemas in `src/lib/network/events.ts`)

| Event type | Source | Audience | Purpose |
|---|---|---|---|
| `FORECAST_UPDATED` | `DELIVERY` | All roles | Calibrated dates (P50/P85/P95), target odds, remaining items, pace, budget summary, engine `inputsSummary` |
| `RISK_RAISED` | `DELIVERY` | PM, Executive, Sales | Emitted when target odds are `< 70%`, risk band worsens, or odds drop `≥ 5 pts` |
| `OPTION_PROPOSED` | `OPTIONS` | PM, Finance, Executive | Top 3 actionable options + 1 risk check, exact before/after odds, safe-date shift, cost/margin delta, and target issue IDs |
| `COST_ASSESSED` | `COST` | Finance, PM, Executive | Budget overrun probability, P50/P85 cost, weekly burn, alerts, per-option cost & margin deltas |
| `COMMITMENT_ASSESSED` | `COMMITMENT` | Sales, PM, Executive | Safe date to promise (P85), project target posture, and every `DeliveryCommitment` row scored with its real odds |
| `STATUS_PUBLISHED` | `STATUS` | All roles | One-line executive headline + 3 deterministic bullet facts |
| `DECISION_APPROVED` | `HUMAN` | All roles | Recorded when a PM/Admin/Owner approves a pending proposal |
| `DECISION_REJECTED` | `HUMAN` | PM, Executive | Recorded with optional review note + fed into Thompson sampling |
| `DECISION_APPLIED` | `OPTIONS` | All roles | Confirms the real database change was executed |
| `DECISION_UNDONE` | `HUMAN` | All roles | Confirms the stored `undoSnapshot` reversed the change |
| `WORK_CHANGED` | `DEVELOPER` | Developers, PM | Per-developer breakdown of tickets moved to `"Next release"` or restored |

---

## 3. Constants, thresholds & design decisions

Defined in `src/lib/network/constants.ts`:
- **Single status scale (`classifyRiskBand`):** classifies the displayed whole percentage (`Math.round(p * 100)`): `safe` / On track (`≥ 85%`), `watch` / Watch (`70%–84%`), `at_risk` / At risk (`< 70%`), and `null` / Not enough data when unknown. Used consistently by Delivery, Commitment, Status, `commitments.ts`, and every UI page.
- **Stale-plan approval guard (`src/lib/network/fingerprint.ts`, `decisions.ts`):** `approveAndApplyDecision` compares the producing chain's `FORECAST_UPDATED.inputsHash` against `loadInputsFingerprint(projectId)` and throws `StalePlanError` if the project has changed, applying nothing.
- **Drop trigger:** `RISK_DROP_THRESHOLD = 0.05` (5 percentage points drop vs previous `FORECAST_UPDATED`).
- **Over-budget alert threshold:** `OVER_BUDGET_ALERT_THRESHOLD = 0.25` (25%).
- **Idempotency / debounce window:** `DEFAULT_DEBOUNCE_MS = 10 * 60 * 1000` (10 minutes). If `inputsHash` matches the latest `FORECAST_UPDATED` event within 10 minutes, `runChain` skips creating duplicate events unless `bypassDebounce: true` (used for follow-up chains after Approve or Undo).
- **Concurrent double-click lock:** `inFlightChains` per-project mutex in `src/lib/network/runner.ts`.
- **Autonomy enforcement:** `MONITOR` and `SUGGEST` (default) never auto-apply decisions.

### Key engineering choices
1. **Deferred scope (`"Next release"` sprint) consistency:** When a PM approves `"Move N lowest-priority items to a later phase"`, those exact N open issues (ordered `LOW → MEDIUM → HIGH → CRITICAL`, then newest first) are moved into a `PLANNED` sprint named `"Next release"`. `src/lib/forecast/project-data.ts` excludes open issues inside that `PLANNED` `"Next release"` sprint from active `{ type: 'PROJECT' }` remaining scope (without altering any forecasting math in `simulate.ts`, `calibration.ts`, `money.ts`, or `scenarios.ts`). This ensures both the Agent Network follow-up chain and the Delivery Forecast page show identical updated odds immediately after Approve, and restore identical original odds immediately after Undo.
2. **Existing LLM agents vs. deterministic graph:** Existing LLM-prompted agents (`src/lib/agents/`) stay working on their Agent Collaboration page via the new `src/lib/llm/` provider fallback layer, while the Agent Network view shows only the deterministic role agents so every edge and number is 100% auditable.
3. **Inngest local fallback:** `network/check.requested` and `dailyForecastFanOut` are wired in `src/lib/inngest/functions.ts`, and `runNetworkCheckAction` executes `runChain` directly so local development and demos work cleanly without requiring the Inngest dev server.

---

## 4. AI provider layer (`src/lib/llm/`)

All AI call sites route through `src/lib/llm/`:
- Supports **Groq**, **OpenRouter**, **Gemini**, and **OpenAI** in `LLM_PROVIDER_ORDER` (default `groq,openrouter,gemini,openai`).
- Automatically falls back on `429`, timeout (`LLM_TIMEOUT_MS`), invalid JSON, or provider error.
- Enforces `LLM_DAILY_CALL_CAP` per project.
- Exposes authenticated `GET /api/llm/health` (shown in Team & AI Settings and the Agent Network header) without ever exposing key values.
- Speech-to-text routes (`/api/transcribe`, `/api/whisper`) use Groq Whisper (`whisper-large-v3-turbo`) when `GROQ_API_KEY` is configured.

---

## 5. How to add a new role agent

1. **Add event type(s)** to `NetworkEventType` (and `NetworkRole` if needed) in `prisma/schema.prisma` as an additive migration, then run `npx prisma generate`.
2. **Define a Zod payload schema** in `src/lib/network/events.ts` and register it in `PAYLOAD_SCHEMAS`.
3. **Create a pure agent function** in `src/lib/network/agents/<your-agent>.ts`:
   ```ts
   export function runMyAgent(ctx: AgentRunContext, causedByKey: string): NetworkEventDraft[] {
     // Pure function: zero DB calls, numbers only from ctx
   }
   ```
4. **Wire it into `executeChain`** in `src/lib/network/runner.ts` in dependency order and add unit tests in `src/lib/network/network.test.ts`.
5. **Surface it in the UI** by adding a node/edge in `network-graph.tsx` and a role card in `src/components/network/role-cards.tsx`.

---

## 6. Applying the migration locally

Only run migrations against the local PGlite database (`scripts/dev-db.sh` on port `54330`):

```bash
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
DB_URL=$(node --env-file=.env.local -e 'console.log(process.env.DATABASE_URL)')
DATABASE_URL="$DB_URL" npx prisma db execute \
  --schema prisma/schema.prisma \
  --file prisma/migrations/20261224180000_agent_network_events/migration.sql
DATABASE_URL="$DB_URL" npx prisma generate
```

---

## 7. Getting started for a real team

1. **Start the app locally** (see `docs/local-development.md`):
   ```bash
   scripts/dev-db.sh
   PATH="/opt/homebrew/opt/node@22/bin:$PATH" NEXT_TELEMETRY_DISABLED=1 node node_modules/.bin/next dev -p 3010
   ```
2. **Create a project or import real GitHub history:**
   ```bash
   GITHUB_TOKEN=$(gh auth token) PATH="/opt/homebrew/opt/node@22/bin:$PATH" \
     npx tsx scripts/import-github-demo.ts \
       --repo org/repo --from v1.0.0 --current v1.4.0 \
       --owner <your-clerk-id> --name "My release" --internal
   ```
3. **Open the project** → click **Agent network** next to **Delivery forecast** → click **Run check now**.
4. **Review & act:** inspect any node's engine inputs, compare proposed options, click **Approve** to apply a real change (or **Undo** to revert it cleanly), and verify updated views across Developer, Finance, Sales, and Executive pages.
5. **Demo seed & reset helper:**
   ```bash
   PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx tsx scripts/network-demo.ts          # seed first chain
   PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx tsx scripts/network-demo.ts --reset  # clean slate for retakes
   PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx tsx scripts/network-demo.ts --verify-3x # verify 3 identical runs
   ```

---

## 8. Jira connector (`src/lib/sources/jira/`, `src/lib/integrations/jira/`)

Closer sits on top of Jira: teams keep working in Jira; Closer reads tickets and their full status history and forecasts on top. Nothing to migrate.

**Connect:** Projects → *Import from Jira* (`/projects/import-jira`). Paste the Jira address (a pasted `browse/ABC-1` link works), the project key, and optionally a JQL filter.

| Jira | Access | API used |
|---|---|---|
| Public (e.g. `issues.apache.org/jira`) | none | REST v2 `/search` (startAt paging) |
| Jira Cloud (`*.atlassian.net`) | email + API token (basic auth) | REST v3 `/search/jql` (nextPageToken paging), `/issue/{key}/changelog` |
| Server / Data Center | personal access token (bearer) | REST v2 |

Tokens are stored encrypted (`src/lib/crypto/secret-box.ts`, AES-256-GCM, key `CONNECTION_ENCRYPTION_KEY`) and never returned to the browser. The client retries 429 (honouring `Retry-After`) and 5xx.

**Mapping:** statuses map through their *status category* (new → To do, indeterminate → In progress, or In review for review-like names, done → Done), so custom workflows work. Done-but-not-delivered resolutions (Won't Fix, Duplicate, …) are archived. Each fixVersion becomes a sprint (released → completed; the first unreleased one → active; its release date becomes the project's target date). Each issue's status history is rebuilt from Jira's changelog with Jira's real timestamps (`IssueStatusChange.source = JIRA`), so throughput and the forecast use what really happened.

**Modes:**
- *Keep in sync (live):* every 15 minutes (Inngest `jira-sync-fan-out`), on *Sync now*, or instantly via a Jira admin webhook (`/api/integrations/jira/webhook?connection=…&secret=…`, shown in project settings → Jira). Syncs pull only issues updated since the last good sync; a full pass every 6 hours archives issues that left the filter. A changed sync re-runs the Agent network.
- *Replay a past release:* rebuilds a finished release as if today were halfway through it (between the previous release and the ship date), shifting every timestamp by one offset, then the real ship date is the known outcome. Read-only.

**Write-back (opt-in, live, token with edit rights):** approving a scope cut in the Agent network moves those tickets to a "Next release" fixVersion in Jira (created if missing); Undo moves them back. Failures never undo the change in Closer; they are reported on the decision.

**CLI:** `npx tsx scripts/import-jira.ts --url … --project … [--jql …] [--mode replay --current 3.6.0] [--email … --token-env JIRA_API_TOKEN]` (local PGlite only).

`JiraIssueSource` (`src/lib/sources/jira-source.ts`) also implements the generic `IssueSource` seam next to `GitHubIssueSource`.

## 9. Negotiation: router, experts, arbiter (`src/lib/network/negotiation/`)

When a release is at risk, the chain does not just list options; the agents argue over them.

1. **Router** reads the situation (odds, budget pressure, open bugs and high-priority tickets, in-flight work, promises) and consults only the experts with something at stake, each with a weight and a stated reason; skipped experts get a reason too (`ROUTED`).
2. **Experts** each judge every plan from one objective and support, stay neutral, or object, citing only engine numbers or the project's own tickets (`CRITIQUE_POSTED`):
   - Delivery — odds of the promised date; Cost — money and overrun chance; Capacity — overtime hours, ramp-up time vs weeks left, in-flight work; Quality — never cut bugs or high-priority work (vetoes cutting critical tickets); Commitment — the promise is a date *and* a scope (objects to cutting more than 30% of planned work).
3. **Counter-plans** (`COUNTER_PROPOSED`): Quality proposes the same-size cut without bugs/high-priority work; Delivery proposes the smallest cut that reaches 85%. Each is scored by `compareDeliveryOptions` on the same seeded 10,000 futures and becomes an approvable decision.
4. **Arbiter** (`ARBITRATED`) ranks plans by a weighted vote. Weight = router weight × trust, where trust is **Thompson-sampled** from a Beta posterior per expert built from the PM's own decisions (approving a plan agrees with its supporters and overrules its objectors; rejecting does the opposite). The draw is seeded by the chain's inputs hash, so a re-run with the same inputs gives the same pick. Vetoed plans never win. The PM still approves.

Everything is deterministic and tested (`negotiate.test.ts`, `network.integration.test.ts`); no language model decides anything.

## 10. Migrations added after the first build

Apply to the local PGlite with `node --env-file=.env.local node_modules/prisma/build/index.js db execute --file <migration.sql> --schema prisma/schema.prisma`, then `prisma generate` and restart `next dev`:
- `20261225090000_jira_connector` — `JiraConnection`, `Issue.external*`, `Sprint.externalId`, `StatusChangeSource.JIRA`
- `20261225120000_agent_negotiation` — new event types (`ROUTED`, `CRITIQUE_POSTED`, `COUNTER_PROPOSED`, `ARBITRATED`) and roles (`ROUTER`, `CAPACITY`, `QUALITY`, `ARBITER`)
