# Architecture

Closer is one Next.js 14 (App Router) application. Pages, API routes and server actions live in `src/app`; the forecast engine lives in `src/lib/forecast`, and the agents in `src/lib/network`.

```
Jira ──► Jira mirror ──► Forecast engine ──► Agent network ──► PM approval ──► Role views
```

## Layers

| Layer | Code | Notes |
|---|---|---|
| Pages | `src/app/(main)/(pages)/projects/**` | `/projects`, `/projects/import-jira`, and per project: Manager (`project-manager/{page.tsx,plan,board,backlog,issues,timeline,team,settings/{team,jira,workflow,contract}}`) and the single-page role views (`developer`, `qa-tester`, `finance`, `sales`, `executives`). Legacy URLs (`/dashboard`, `/delivery-engine`, `/network`, `/agent-collaboration`, `/resource-planning`) redirect cleanly. `projects/[projectId]/layout.tsx` renders the shared project bar (`View as` menu, Settings gear, replay badge, and Manager's 4 tabs). Protected by Clerk middleware. |
| Evidence & attention | `src/lib/evidence`, `src/lib/attention`, `src/lib/project-views` | Pure metric registry (18 metrics), tuned/untuned wording from `calibration-evidence.json`, deterministic 8-rule attention engine, staleness & shared fingerprint (`loadInputsFingerprint`), and `loadProjectEvidenceBundle` so every role reads identical values from stored events. |
| Server actions | `projects/[projectId]/project-manager/_actions/*` | `network-actions.ts` (run check, approve, undo, reject, explain), `delivery-engine-actions.ts` (forecasts and options). |
| Forecast engine | `src/lib/forecast` | Pure and seeded: throughput, simulation, interventions, money, scenarios, calibration. `service.ts` loads project data and saves forecasts. |
| Agent network | `src/lib/network` | Agents, the chain runner, negotiation (router, experts, counters, arbiter), decisions, explanation, number guard. |
| Jira | `src/lib/sources/jira`, `src/lib/integrations/jira` | REST client, field mapping, snapshot import, live sync, replay, write-back; webhook at `/api/integrations/jira/webhook`. |
| AI layer | `src/lib/llm` | `generateTextSafe`, `generateObjectSafe` over Groq, OpenRouter, Gemini, OpenAI with ordered fallback. Optional. |
| Background jobs | `src/lib/inngest/functions.ts` | `jira-sync-fan-out` (every 15 min) → `jira-sync`; `forecast-daily-fan-out` (05:00 UTC) → `forecast-project-refresh`; `network-check`; `agent-heartbeat` (every 10 min), `agent-think`, `planning-cycle`. |
| Data | `prisma/schema.prisma` | `Project`, `Issue`, `IssueStatusChange`, `Sprint`, `ProjectMember`, `DeliveryPrediction` (saved forecasts), `DeliveryCommitment`, `NetworkEvent`, `AgentDecision`, `RecommendationOutcome`, `JiraConnection`. |

## The flow

### 1. Import

`/projects/import-jira` checks the connection, then imports every issue matching the project key (and JQL filter). Statuses map through Jira's status categories; each fixVersion becomes a sprint; each issue's status history is rebuilt from the changelog with Jira's timestamps. **Keep in sync** pulls changes every 15 minutes, on **Sync now** or from a webhook. **Replay a past release** shifts every timestamp so today sits halfway through a finished release.

### 2. Forecast

`getForecast` reads weekly throughput from `IssueStatusChange` rows and the remaining work, then runs 10,000 seeded futures that each draw real weeks from the team's history. It returns the chance of the target date, the P50/P85/P95 dates and the money model. Once a team has two or more finished sprints, self-calibration adjusts the spread using its own finished work.

### 3. Agents

`runChain` turns one trigger (a sync, a schedule, **Run check now**) into events: Delivery reports the odds, Options asks `compareDeliveryOptions` to score the usual fixes on the same futures, then negotiation runs. The router consults the experts with something at stake; each expert critiques every plan; objections become counter-plans; the arbiter picks one, weighting experts by Thompson-sampled trust built from the PM's past decisions. Cost, Commitment and Status write role-specific summaries. Every event is stored as a `NetworkEvent` with its inputs hash.

### 4. Approve

Plans wait as `AgentDecision` rows. `approveAndApplyDecision` verifies the project's `loadInputsFingerprint` hash still matches the chain that produced the plan (refusing stale plans with `StalePlanError`), then applies the change (move tickets, add capacity, overtime), reruns the forecast, writes back to Jira if allowed and records the outcome for the arbiter. `undoAppliedDecision` reverts it; `rejectNetworkDecision` records disagreement.

### 5. Role views

Manager Home, Plan, Developer, QA, Finance, Sales and Executive all load their forecast numbers via `loadProjectEvidenceBundle` from the same stored `NetworkEvent` rows, rendering values through `<Metric>` so every number opens its receipt (**How we know**) and every role agrees on the same check.

## Security

- Clerk protects every app page; project actions check membership with `requireProjectAccess`.
- Jira API tokens are encrypted with AES-256-GCM (`src/lib/crypto/secret-box.ts`, key `CONNECTION_ENCRYPTION_KEY`) and never returned to the browser.
- The Jira webhook URL carries a per-connection secret.
- Nothing is written to Jira unless write-back is switched on for that connection and the PM approved the decision.
