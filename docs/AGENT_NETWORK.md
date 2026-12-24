# Commando Agent Network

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
- **Risk bands (Delivery):** `safe` (`≥ 85%`), `watch` (`70%–84.9%`), `at_risk` (`< 70%`).
- **Commitment on-track threshold:** `COMMITMENT_ON_TRACK_THRESHOLD = 0.80` (matching the Delivery forecast page's `RiskTag` and `commitments.ts`): `≥ 80%` = on track, `70%–79.9%` = tight, `< 70%` = at risk.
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

1. **Start the app locally** (see `docs/LOCAL_DEV.md`):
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

## 8. Jira seam (`src/lib/sources/`)

`src/lib/sources/types.ts` defines the `IssueSource` interface (`listReleases`, `listIssues`, `statusHistory`, `people`), implemented for GitHub in `src/lib/sources/github-source.ts`. Adding a Jira connector (Apache public Jira REST v2 `/rest/api/2/search?jql=...&expand=changelog` or a team's Jira Cloud API token) only requires adding `src/lib/sources/jira-source.ts` implementing `IssueSource` — no changes to the forecasting engine or Agent Network are needed.
