# Project pages: build spec

Status: proposed, 2026-12-27. Nothing here is built yet.

This is for whoever builds the redesign, person or coding agent. It covers everything under `/projects/[projectId]`. Read [AGENTS.md](../AGENTS.md) first: its rules still apply, and where this spec is silent, they decide.

**The goal:** someone new to Closer opens a project and knows within 10 seconds whether it is on track and what they need to do. Anyone who doubts a number can see where it came from in one click.

Simplifying must never remove the proof. Every number we keep on screen gets easier to check than it is today.

## Contents

1. [How to use this spec](#1-how-to-use-this-spec)
2. [What is wrong today](#2-what-is-wrong-today)
3. [Principles](#3-principles)
4. [The trust contract](#4-the-trust-contract)
5. [Status, attention and staleness rules](#5-status-attention-and-staleness-rules)
6. [Navigation and routes](#6-navigation-and-routes)
7. [Page specs](#7-page-specs)
8. [Shared components](#8-shared-components)
9. [Words we use](#9-words-we-use)
10. [Visual and accessibility rules](#10-visual-and-accessibility-rules)
11. [Build phases](#11-build-phases)
12. [Tests](#12-tests)
13. [Definition of done](#13-definition-of-done)
14. [Decisions already made](#14-decisions-already-made)

## 1. How to use this spec

- Build the phases in section 11 in order. Each one leaves the app working and can be reviewed alone.
- **MUST** is a requirement. **SHOULD** can be changed, with the reason recorded in the build log.
- Paths and line numbers were checked on 2026-12-27 at commit `04981da`. Check them again before editing.
- If the code contradicts this spec, stop on that item, record it in the build log and continue with the rest. Never fill a gap with an invented value.
- Keep a build log in `docs/project-pages-build-log.md`: what each phase changed, any departure from this spec and why, commands run with their results, and anything not verified.
- Wireframe numbers are illustrative. Never copy them into code.

Path shorthand: `P/` means `src/app/(main)/(pages)/projects/[projectId]/`.

**Prompt to start a coding agent:**

> Read AGENTS.md and docs/project-pages-spec.md in full. Build phase 0 only. Follow every MUST. Run the phase's checks, update docs/project-pages-build-log.md with real command output, then stop and report what passed, what failed and what you could not verify. Do not start the next phase, and do not commit unless I ask.

Use the same prompt for each later phase, changing the number.

## 2. What is wrong today

### 2.1 Too much at once

- The manager sees 6 role tabs and 10 section tabs (`P/_components/project-nav.tsx`).
- The Overview adds 6 shortcut cards, a network widget, a "More Tools" drawer, 11 dashboard cards, a chat button and an add button.
- The forecast and the pending decision, the reason the product exists, are a small widget there.

### 2.2 Numbers that are wrong or invented

These matter more than the layout. Fix them first.

| # | What the user sees | What the code does | Where |
|---|---|---|---|
| T1 | Work Progress always shows 0 completed, in progress and to do | The action returns `DONE`, `IN_PROGRESS`, `TODO`; the page reads `Done`, `In Progress`, `Todo` | `dashboard-actions.tsx:180`, `dashboard-client.tsx:117` |
| T2 | No blockers, ever | `Blocked` is always an empty list. There is no blocked status in the schema | `dashboard-actions.tsx:185` |
| T3 | Team capacity % | Assigned tickets × 15, capped at 120 | `dashboard-client.tsx:33` |
| T4 | Average backlog age: 14 | A fixed number | `dashboard-client.tsx:161` |
| T5 | Build passing, 95% tests, 2 flaky, coverage trend | Fixed values | `developer-actions.tsx`, `getBuildStatuses` |
| T6 | Staging v2.1.0, production v2.0.5 | Fixed values | `developer-actions.tsx`, `getDeploymentStatus` |
| T7 | Deep work hours | Active days × 8 × 0.6 | `getFocusTimeAnalysis` |
| T8 | "Blocked" tasks and days stuck | Every open task, counted from its last edit | `getMyBlockers` |
| T9 | PR review score | 100 minus half the hours to merge | `getMyCodeQualityMetrics` |
| T10 | Personal pace | Uses `updatedAt`, which AGENTS.md forbids for throughput | `getDeveloperVelocity` |
| T11 | Money spent | Finance uses this sprint's cost plus expenses. The forecast uses weekly cost × weeks elapsed plus expenses. The two disagree | `getBudgetOverview`, `project-data.ts` |
| T12 | ROI and 999 runway days | Zero cost becomes $1; missing spend becomes 999 days | `finance-actions.tsx` |
| T13 | Savings with 85% or 70% confidence | Fixed hours × rate, fixed confidence | `getCostOptimizationSuggestions` |
| T14 | Forecast accuracy 0.00% error | Fixed zeros | `ForecastMetrics.tsx:42`, `ForecastMetricsCards.tsx:26` |
| T15 | Resources health score | Points subtracted by hand-picked weights | `resource-planning-client.tsx` |
| T16 | "Not Now", "Learn More" and presets on Resources | The first only logs to the console; the rest have no handler | `resource-planning-client.tsx` |

### 2.3 Pages that contradict each other

| Chance | Forecast page | Agents and Executive | Commitment agent |
|---|---|---|---|
| 82% | On track (80% and up) | Watch (85% and up is safe) | On track (80% and up) |
| 65% | Some risk | At risk | At risk |

The cutoffs live in `forecast/format.ts` (`riskFor`), `network/constants.ts` (`classifyRiskBand`, `COMMITMENT_ON_TRACK_THRESHOLD`), `forecast/commitments.ts` (`riskFor`) and `executive-summary.tsx` (`bandFor`).

### 2.4 Confidence we have not earned

Our own backtest (`src/lib/forecast/calibration-evidence.json`: 131 checkpoints, 58 milestones, 10 public repositories) found:

| Forecast type | 85% dates actually met |
|---|---|
| Steady pace only, not tuned to the team | 55% |
| Tuned to the team's own finished milestones | 82% |

An untuned project still shows "85% likely by Jan 31" as its headline, with the warning in small print. A new team is always untuned, so beginners get the least reliable number stated most boldly.

### 2.5 Access

- Finance read actions check that someone is signed in, not that they belong to the project. Server actions can be called directly, so the page's own check is not enough.
- `P/sales/assistant/page.tsx` reads `NEXT_PUBLIC_TAVUS_API_KEY` in the browser. If that variable is set in a deployment, visitors can read the key.

## 3. Principles

1. **Answer first.** Each page opens with one sentence that answers that role's question.
2. **Only problems ask for attention.** Healthy items collapse into one line.
3. **Every number has a receipt.** One click shows meaning, inputs, method, age and limits.
4. **Unknown is an answer.** Say "Not known: no budget set". Never show 0, a dash alone, or a guess.
5. **One fact, one source.** The same fact has the same value and label on every page.
6. **One main action per screen.**
7. **Detail is moved, not lost.** Experts reach the full maths in two clicks from Home.
8. **Rules decide what is urgent.** No language model picks, ranks or hides anything.

## 4. The trust contract

### 4.1 Four kinds of number

Every displayed value is one of these, and its receipt says which.

| Kind | Meaning | Example | Label in the receipt |
|---|---|---|---|
| `measured` | Counted from project records | 57 tickets left | Counted from your tickets |
| `entered` | Typed in by a person | Budget $145,000 | Entered by your team |
| `forecast` | Output of the seeded simulation | 42% chance | Simulated from your team's pace |
| `estimate` | Calculated with an assumption | Cost so far | Estimated, see the assumption |

A value that fits none of these MUST NOT be shown. An `estimate` MUST show the word "estimated" beside the value, not only in the receipt.

### 4.2 The evidence object

Create `src/lib/evidence/` as pure functions with no database access, so it is easy to test.

```ts
export type EvidenceKind = 'measured' | 'entered' | 'forecast' | 'estimate'

export interface EvidenceInput {
  label: string          // "Finished per week, last 12 weeks"
  display: string        // "14, 11, 16, ..."
  href?: string          // the tickets or the setting behind it
}

interface EvidenceBase {
  id: MetricId
  label: string          // from the metric registry, never typed inline
  meaning: string        // one plain sentence
}

export interface KnownEvidence extends EvidenceBase {
  known: true
  kind: EvidenceKind
  value: number | string // raw value, used by tests to compare pages
  display: string        // formatted once, here
  inputs: EvidenceInput[]
  method: string         // one or two plain sentences
  asOf: string           // ISO time the value was true
  limits: string[]       // what could make this wrong
  source: { eventId?: string; chainId?: string; inputsHash?: string; table?: string }
}

export interface UnknownEvidence extends EvidenceBase {
  known: false
  reason: string         // "No budget is set for this project"
  fix?: { label: string; href: string }
}

export type Evidence = KnownEvidence | UnknownEvidence
```

The union matters: a component cannot render a value without first handling the unknown case.

### 4.3 The metric registry

`src/lib/evidence/metrics.ts` holds every metric once: id, label, meaning, kind, method and builder. Pages request a metric by id and never build their own label or calculation.

| Metric id | Label | Source field | Unknown when |
|---|---|---|---|
| `target.chance` | Chance of making [date] | `FORECAST_UPDATED.onTimeProbability` | No promised date, or too little history |
| `date.safe` | Safe date (tuned) or 85% date (not tuned) | `p85Date` | Too little history |
| `date.even` | 50/50 date | `p50Date` | Too little history |
| `work.left` | Tickets left | `remainingItems` | Never; 0 is a real value |
| `work.pace` | Finished per week | `weeklyMean`, `inputsSummary.weeklyThroughput` | No finished work in the window |
| `cost.overChance` | Chance of going over budget | `overBudgetProbability` | No budget, or no hourly rates |
| `cost.p85` | Cost we'd plan for | `totalCostP85` | No hourly rates |
| `cost.p50` | 50/50 cost | `totalCostP50` | No hourly rates |
| `cost.weekly` | Weekly team cost | `weeklyRunRate` | No hourly rates |
| `cost.toDate` | Cost so far (estimated) | `COST_ASSESSED.costToDate` | No hourly rates |
| `cost.budget` | Budget | `budget` | Not set |
| `promise.chance` | Chance of keeping this promise | `COMMITMENT_ASSESSED.commitments[]` | Too little history |
| `plan.chanceAfter` | Chance with this plan | `onTimeAfter` | No promised date |
| `plan.costChange` | Cost change | `costDelta` | No hourly rates |
| `quality.openBugs` | Open bugs | `Issue`, same scope as the QA page | Never |
| `team.finished` | Finished, last 4 weeks | `IssueStatusChange` to `DONE` | No status history |
| `team.load` | Planned hours against capacity | `ResourceAllocation` | No allocation entered |

Rules:

- Role pages read forecast values from **stored network events**, as AGENTS.md requires. They MUST NOT recompute them.
- In existing cost payloads a **positive `costDelta` means money saved**. Cover both signs with a test.
- With no hourly rates the engine returns costs of zero. Treat that as unknown, never as "$0" or "0% chance of going over".
- `cost.p85` is not a maximum. About 15% of simulated outcomes cost more, and its meaning text says so.

### 4.4 Extra fields to store

The stored forecast lacks some of what a receipt needs. Add these to `ForecastUpdatedPayloadSchema` as **optional** fields, and fill them in `delivery-agent.ts` from the existing `ForecastDTO`:

| Field | From |
|---|---|
| `runs` | `assumptions.runs` |
| `calibrationApplied` | `calibration?.applied ?? false` |
| `typicalStretch` | `calibration?.typicalStretch ?? null` |
| `backfilledShare` | `history.backfilledShare` |
| `warnings` | `warnings` |
| `economicsSources` | `sources` |
| `confidence` | `confidence` |

They MUST be optional because older events must still parse. For an older event, the receipt says "This check was made before we recorded that detail". No Prisma migration is needed: the payload is JSON.

The text "10,000 possible futures" is typed into `simple-network-view.tsx`. Read it from `runs` instead, and leave the count out if it is missing.

### 4.5 Tuned and untuned forecasts

| | Tuned (`calibrationApplied` is true) | Not tuned, or not recorded |
|---|---|---|
| Chip beside the headline | "Tuned to this team" | "Not tuned to this team yet", always visible |
| P85 date label | Safe date | 85% date |
| P85 date wording | 85% likely by Jan 31 | 85% of simulations finish by Jan 31 |
| Limit in the receipt | Checkpoints it learned from | "In our public test, untuned 85% dates were met 55% of the time." |
| What to do | Nothing | "Finish 2 or more sprints and forecasts start tuning themselves." |

- Read 55%, 82% and the sample size from `calibration-evidence.json`, never from typed text.
- Two finished sprints may still not be enough: `MIN_CALIBRATION_OBSERVATIONS` is 8 usable checkpoints. Say "start tuning", not "will be tuned".
- Apply the same wording to the headline templates in `status-agent.ts`, otherwise role feeds will still say "safe date" for untuned projects.

### 4.6 The team's own track record

Public backtests don't prove much about *this* team. Show its own record when there is enough of it.

- Reuse `backtestMilestone` and `summarizeCalibration` in `src/lib/forecast/calibration.ts`. Extract the sprint-loading part of `learnProjectCalibration` so both callers share it.
- A checkpoint may only use facts known at that moment. To score the tuned method, learn only from sprints that **finished before** that checkpoint. Scoring on the sprints it learned from would flatter us.
- Show it only with at least 3 completed sprints and 10 scored checkpoints. Otherwise: "Not enough finished sprints to score our forecasts for this team yet."
- Wording: "On this team's past sprints, 85% dates were met 9 of 12 times." Always give the count, not only a percentage.
- Checkpoints within one sprint overlap, so the receipt also gives the number of sprints.
- Show poor results as plainly as good ones.

### 4.7 Proof for a recommendation

A recommended plan MUST show, without a click:

1. what changes, in plain words, with the number of tickets
2. the chance before and after
3. the cost change, or "Cost not known: no hourly rates set"
4. how many checks support it, and **every objection in full**
5. that nothing changes until it is approved, and that it can be undone

One click away:

- the exact tickets it would move, with links
- every other plan tested, and why it lost
- the assumptions, from `OPTION_PROPOSED.assumptions`
- the explanation from `explainRecommendation`, labelled as AI-written or template

An objection MUST NOT be collapsed, shortened to a count, or hidden on small screens.

### 4.8 AI text

- The explanation and the status headline already pass `verifyNoInventedNumbers()` and `verifyNoOverclaiming()`. Keep that.
- That guard only checks that a number exists somewhere in the facts, not that it is attached to the right thing. So always show the real figures next to AI text, and never let AI text be the only place a number appears.
- The manager and developer chats, and the dashboard's AI cards, do not use the guard. Remove them from the default pages. They may return only once their answers pass both checks and carry links to their sources.

### 4.9 If it can't be proven, it goes

Until it has a real source, a card is removed, not marked "sample data". For build and deployment cards, the return condition is a working GitHub Actions or Deployments connection.

## 5. Status, attention and staleness rules

### 5.1 One status scale

Keep a single function, `classifyRiskBand` in `src/lib/network/constants.ts`, and make every page and agent use it.

| Chance shown | Band | Label |
|---|---|---|
| 85% or more | `safe` | On track |
| 70% to 84% | `watch` | Watch |
| below 70% | `at_risk` | At risk |
| Unknown | none | Not enough data |

- Classify the **displayed whole percentage**, so nobody sees "85%" next to "Watch".
- Unknown is its own state. Today `null` becomes `watch`; the UI MUST check for null before showing a band.
- Remove `riskFor` from `format.ts`, `bandFor` from `executive-summary.tsx`, and the 0.8 commitment cutoff. Map `forecast/commitments.ts` to the same bands while keeping its stored enum values.
- This changes when the Commitment agent calls a date at risk, so some plan rankings may change. Update affected tests on purpose and list each changed expectation in the build log.

### 5.2 What counts as "needs you"

A pure function in `src/lib/attention/rules.ts`. It takes stored facts and the viewer's role, and returns an ordered list.

```ts
export interface AttentionItem {
  id: string
  rule: AttentionRule
  title: string            // what is wrong or waiting
  reason: string           // why it is on this list
  objections?: { role: string; reason: string }[] // shown on their own line, never inside reason
  evidence: Evidence[]     // receipts for the numbers shown; empty if there are none
  action: { label: string; href: string }
  canAct: boolean          // false: say who can
}
```

| Order | Rule | Fires when | Roles | Action |
|---|---|---|---|---|
| 1 | `sync_failed` | The last Jira sync failed | Manager | Fix the connection |
| 2 | `plan_waiting` | A recommended plan is `PENDING_HUMAN` | Manager | Review plan |
| 3 | `date_at_risk` | Band is `at_risk` and no plan is waiting | Manager | See options |
| 4 | `promise_at_risk` | A promise is in the `at_risk` band | Manager, Sales | See the promise |
| 5 | `over_budget` | Chance is at or above `OVER_BUDGET_ALERT_THRESHOLD` (25%) | Manager, Finance | See the cost |
| 6 | `my_work_changed` | The viewer's tickets moved in the last 7 days | Developer | See what moved |
| 7 | `urgent_unassigned` | An open critical ticket has no owner | Manager, QA | Assign it |
| 8 | `forecast_old` | The check is stale (5.3) | Manager | Check again |

Missing setup (date, budget, rates) is not on this list. It isn't urgent, and the "Not checked" line already names it with a link to fix it.

If the project changed after the waiting plan was made, `forecast_old` takes the place of `plan_waiting`: that plan can't be approved, so the next step is "Check again".

- Show at most **3** items, then "2 more" as a link to the full list. Never drop items silently.
- One item per rule. Several at-risk promises become "3 promises at risk".
- Ties break by the soonest date, then by id, so the order never flickers.
- The executive page shows no to-do list. It says "1 decision is waiting for the project manager".
- Someone who can't act sees the item without a button: "Waiting for the project manager". Use the server's existing check: owner, admin, or the project manager role.

### 5.3 Staleness

- Show "Checked 2 hours ago" next to every forecast headline, with the exact time on hover and focus.
- A forecast is **stale** when it is older than 24 hours, or when the project's inputs have changed since.
- To detect a change, move the fingerprint code out of `runChain` into a shared `loadInputsFingerprint(projectId)` and compare its hash with the stored `inputsHash`. The hash calculation itself MUST NOT change.
- When stale, keep showing the old values, clearly marked: "The project changed since this check."
- Jira's age is separate from the forecast's age. If the last sync failed or is over an hour old, say so. Syncs run every 15 minutes. Replay projects show "Replay of a past release" and skip the sync warnings.

**Approving an old plan.** `approveAndApplyDecision` currently checks the plan's status, not whether the project has changed. Add a check on the server:

1. Load the `inputsHash` of the chain that produced the decision.
2. Compare it with the current fingerprint.
3. If they differ, apply nothing. Return "The project changed since this plan was made. Check again to get an up-to-date plan."

Do this on the server, not only in the UI, and test it.

### 5.4 The "everything else" line

Under the attention list, one line names what was checked and found fine: "Checked and on track: budget, 4 promises."

- Name only things that were actually checked and in the `safe` band, or under the alert threshold for budget.
- Anything unknown is listed separately: "Not checked: budget, because no hourly rates are set."
- Never write "Everything is fine".

## 6. Navigation and routes

### 6.1 The project bar

```text
< Projects / Streaming platform 3.6  KAFKA       View as: Manager (you) v   [gear]
Home    Plan    Work    Team
```

- The six role tabs become one "View as" menu. It opens on the viewer's own role, as today.
- "View as" changes the layout, not permissions. Buttons still follow the viewer's real role.
- Only the manager has a second row. Other roles have one page each.
- The gear goes to settings: Team, Jira, Workflow, Contract and budget.
- "Plan" carries a count when a decision is waiting. No other tab has a badge.
- Page headers no longer repeat the project name and key, or add a second back button.

### 6.2 Where everything goes

| Today | New place | Old URL |
|---|---|---|
| Overview | **Home**, `/project-manager` | Same |
| `/project-manager/dashboard` | Home | Redirect |
| Forecast, `/delivery-engine` | **Plan**, `/project-manager/plan` | Redirect |
| Agents, `/network` | Plan | Redirect, keeping `?chain=` |
| Board, Backlog, Tickets, Timeline | **Work**, four views | Same URLs, shared view switch |
| Workload, `/agent-collaboration` | **Team**, `/project-manager/team` | Redirect |
| Resources, `/resource-planning` | Team | Redirect |
| Contract and budget tab | Settings | New page, linked from Plan and Finance |
| Sales: customers, leads, orders, revenue, assistant | "Sales tools" link on the Sales page | Same |

- Old URLs MUST keep working. They are used in emails, feeds and `revalidatePath` calls.
- Search for every use of an old path, including `src/lib`, `src/app/api` and `mcp-server`, and update it. Redirects are a safety net, not the plan.
- `?chain=<id>` opens that check's history on Plan.
- Work remembers the last view used, in local storage.

### 6.3 Older tools

Workload and Resources run on the older engine but contain working features, such as entering hourly rates and capacity. The forecast depends on hourly rates.

Before moving either page, list its working features in the build log and give each one of three outcomes:

- **Move** it to Team or Settings. Entering hourly rates, hours and capacity MUST move.
- **Keep** it on `/project-manager/team/advanced`, headed "Older planning tools. These do not use the delivery forecast."
- **Remove** it, only if it has no effect or shows invented numbers (section 2.2).

Do not delete database tables or stored records.

## 7. Page specs

Every page follows the same order: answer, needs you, supporting facts, detail on demand.

### 7.1 Manager: Home

**Question:** Are we OK, and what needs me?

```text
42% chance of finishing by Jan 22.                          At risk
85% of simulations finish by Jan 31, 9 days after your promise.
Not tuned to this team yet  ·  Checked 2 hours ago  ·  Check again  ·  How we know

NEEDS YOU
1  Move 18 low-priority tickets to the next release
   42% -> 89% for Jan 22. Saves $22k.
   3 checks support it. Commitment objects: 18 of 57 planned tickets slip.
   [Review plan]

2  2 promises are at risk                                 [See the promises]

Checked and on track: budget.

SINCE LAST CHECK
Chance fell from 51% to 42%. 6 more tickets left.
```

- **Headline:** `target.chance`. With no promised date: "50/50 date: Jan 23", plus a prompt to add a date.
- **Needs you:** rules from 5.2. Home links to the plan; approval happens on Plan, where the full proof is visible.
- **Since last check:** compare the last two `FORECAST_UPDATED` events. State facts that changed, never a cause: "Chance fell. 6 more tickets left", not "Chance fell because 6 tickets were added". Hide it if there is only one check.
- **Remove** the shortcut cards, network widget, More Tools drawer, all 11 dashboard cards, the chat button and the floating add button. "New ticket" lives on Work.

States:

| State | Show |
|---|---|
| No tickets | "Bring in your work to get a forecast." [Import from Jira] [Add a ticket] |
| Tickets but no check | "Ready for your first check." [Check now] |
| Too little history | "We need a few finished tickets over 2 or more weeks before we can forecast." Show tickets left and finished so far |
| All work finished | "All tickets in this release are done." No chance or date |
| Nothing needs you | "Nothing needs you right now." plus the "Also checked" line |
| Check failed | Keep the last result, marked old, with the reason and a retry |

### 7.2 Manager: Plan

**Question:** What should we change, and can I believe it?

One page, in this order:

1. **Where we stand.** The same headline component as Home.
2. **Recommended plan.** Everything in 4.7. Actions: Approve, Not this one, See other plans. After a rejection nothing is recommended until the next check. Then the probability curve, drawn only while it matches the stored check.
3. **Other plans.** A comparison: plan, chance, date, cost change, objections. Risk checks sit under "What could go wrong", never among the choices.
4. **Try your own.** Collapsed. The existing custom plan controls, using `compareCustomOption`.
5. **Why you can trust this.** Track record (4.6), public backtest, assumptions, and the limits that apply now.
6. **Decision history.** Approved, rejected and undone plans, with who, when and Undo where allowed.
7. **Full check detail.** Collapsed: the agent graph, messages, scores and weights. Load it only when opened.

- **Approve**, on any plan, opens a confirmation listing what will change: tickets moved, where to, and whether Jira will be updated. Its button repeats the action: "Move 18 tickets".
- Read the write-back setting from the Jira connection. Never imply Jira will change when write-back is off.
- After approval, show old and new chance from the follow-up check, with Undo beside it. If Jira write-back failed, say so there.
- "Not this one" asks for an optional reason and saves it through `rejectNetworkDecision`.
- The forecast page can cover one sprint while stored checks cover the whole project. Keep the scope picker inside "Try your own", and always name the scope if it isn't the whole project. The headline always comes from the stored check.

### 7.3 Manager: Work

**Question:** What is the state of the work?

- One switch: Board, Backlog, List, Timeline. One "New ticket" button.
- Filters (assignee, priority, type, search) stay in the URL when the view changes. If a view can't support a filter, show it as inactive, don't drop it.
- Tickets a pending plan would move carry a "In recommended plan" mark linking to Plan.
- Keep current board and backlog behaviour. This is a navigation change, not a rewrite.

### 7.4 Manager: Team

**Question:** Is anyone overloaded, and do we have the right people?

```text
2 of 4 people have more planned hours than capacity.

Person   Open   In progress   Finished, 4 weeks   Planned / capacity
Asha     12     3             9                   44h / 40h   Over by 4h
Marco    8      2             11                  32h / 40h
Lena     9      2             7                   Not entered  [Add hours]
```

- "Over" appears only when entered hours exceed entered capacity. Ticket count alone never means overloaded.
- "Finished, 4 weeks" is context, not a score. No ranking, colour or trend arrows on people.
- Remove burnout, trust, health and productivity scores.
- Hourly rates are shown and editable only for people who can edit them today.

### 7.5 Developer

**Question:** What should I work on, and what changed?

1. **Changed for you:** your tickets moved by a plan in the last 7 days, with where, why and who approved. Hide it if none were yours.
2. **Your work now:** your open tickets, in progress first, then by priority and age. Show the real status and link to Jira when there is a source URL.
3. **The release:** one line with the date, chance and tickets left.
4. **Board and commits:** the existing views, below the list or behind a tab.

Remove the velocity, quality, focus time, build, deployment and blocker cards (T5 to T10). Open pull requests may stay if matched to the person's **connected GitHub account**. Today they match on part of a name, which can show someone else's work.

### 7.6 QA

**Question:** What should I test first?

This page is already close. Changes:

1. Open with "4 tickets are ready to test. 6 bugs are still open."
2. Put **Ready to test** (`IN_REVIEW`) first, sorted by priority and then by time waiting. Measure waiting from the status change, not `updatedAt`.
3. Then open bugs and high-priority tickets.
4. If a pending plan would move bugs, say so with the Quality agent's reason.
5. Replace the four tiles with the opening sentence.

### 7.7 Finance

**Question:** Will we go over budget?

```text
9% chance of going over the $145,000 budget.                On track
Plan for $140k. Weekly team cost is $14,600.
Cost so far (estimated): $96k                               How we know
```

1. **Headline:** `cost.overChance`, with `cost.budget`, `cost.p85` and `cost.weekly`.
2. **Cost of the waiting plan:** cost change and effect on the budget chance.
3. **Who and what it's spent on:** cost by person from entered rates, and approved expenses by category.
4. **Detail:** expense entry and export, unchanged.

- For budget, "On track" means under the 25% alert threshold. The receipt says so.
- Use the forecast's cost-to-date everywhere, which fixes T11. Remove the separate "spent" and "runway" sums.
- Remove ROI and suggested savings (T12, T13). Show margin only when a contract value is set.
- Every finance action calls `requireProjectAccess`.

### 7.8 Sales

**Question:** Which promises are at risk, and what can I safely promise?

1. **Headline:** "2 of 5 promises are at risk." or "All 5 promises are on track."
2. **Promises:** customer, what, date, chance, status. Riskiest first.
3. **What you can promise:** the P85 date, using the tuned or untuned wording. While untuned: "Check with the project manager before promising a date."
4. **Sales tools:** a link to customers, leads, orders, revenue and the assistant.

The uploaded sales data belongs to the signed-in user, not the project (`dashboardAnalytics` is stored per user). Say so on those pages: "This is your uploaded data. It is not part of this project's forecast." Remove the fixed accuracy cards (T14).

### 7.9 Executive

**Question:** Are we on track?

1. **Headline:** the same component as Home.
2. **Three facts:** date, budget, promises.
3. **Decision:** what is waiting, or the last one made and its effect.
4. **Trend:** chance at each check. Label the axis with dates, and mark any change of the promised date, since the numbers either side are not comparable.

No feed on the page by default. "See the history" links to it.

### 7.10 First visit

For a project with no completed check, Home shows three steps:

1. **Bring in your work.** Import or add tickets.
2. **Add a promised date.** Optional: budget and hourly rates, with what each unlocks.
3. **Run your first check.**

- Each step ticks itself from real data, not from clicks. The steps disappear after the first check.
- Offer "Explore with a past release", which uses the existing Jira replay. Mark a replay project "Replay of a past release" in the project bar at all times.
- No pop-up tour. Help sits next to the thing it explains.

## 8. Shared components

Put these in `src/components/project/`.

| Component | Does | Rules |
|---|---|---|
| `Metric` | Shows one `Evidence` value and opens its receipt | Takes `Evidence`, not a raw number |
| `EvidencePanel` | The receipt | Sheet on desktop, full-height on mobile |
| `StatusChip` | On track, Watch, At risk, Not enough data | Icon and word, never colour alone |
| `ProjectHeadline` | Sentence, chip, tuning, age, "How we know" | Same component on Home, Plan and Executive |
| `AttentionList` | Up to 3 items and "more" | Renders rule output only |
| `CheckedLine` | "Also checked" and "Not checked" | Follows 5.4 |
| `PlanCard` | The recommendation and its proof | Objections always visible |
| `Unknown` | Reason and how to fix it | Used wherever `known` is false |

The receipt reads top to bottom:

```text
42% chance of making Jan 22
In 10,000 simulations of the work left, 42% finished by Jan 22.

BASED ON
Tickets left                57                     [See tickets]
Finished per week           14, 11, 16, 9, ...     [See finished work]
Promised date               Jan 22, entered by your team   [Change]

HOW SURE ARE WE
Not tuned to this team yet. In our public test, untuned 85% dates
were met 55% of the time (131 checkpoints).
Assumes the team stays the same size and no new work is added.

Checked Dec 27, 14:05 UTC  ·  Check b71762f9  ·  [Full check detail]
```

- Order: meaning, inputs, confidence and limits, then technical identifiers.
- Input links go to the real records. If the linked list can't be filtered to the same set, say "Current tickets" instead of implying an exact match.
- Before writing "assumes no new work is added", check that the check ran without scope growth. `includeScopeGrowth` changes this.

## 9. Words we use

| Avoid | Use |
|---|---|
| P85 date | Safe date (tuned), 85% date (not tuned) |
| P50 date | 50/50 date |
| P85 cost | Cost we'd plan for |
| Arbiter's pick | Recommended |
| Agent network, chain | The check |
| Run check now | Check again |
| Agents (as people) | Checks: Quality, Capacity, Cost, Commitment |
| Calibrated | Tuned to this team |
| Throughput, velocity | Finished per week |
| Items, issues | Tickets |
| Network feed | History |
| Deterministic engine template | Written from a template, no AI |

- Technical terms may appear in "Full check detail" and in a receipt's last line.
- Write probabilities as chances. Never use "will", "guaranteed" or "safe to promise" for a forecast.
- Sentence case. No exclamation marks and no emoji in the interface.
- Say Closer, not Commando, on every screen this work touches.

## 10. Visual and accessibility rules

- [ui-style-guide.md](ui-style-guide.md) asks for greyscale only. **One exception applies here:** status may use green, blue, amber and red, always with an icon and a word. Record this exception in the style guide. Everything else stays greyscale.
- At most one filled button per screen section.
- Headline 28 to 32px, body 16px, supporting text 14px. Nothing under 12px.
- Use cards only for things you can act on. Use spacing and thin dividers for the rest.
- Reuse `src/components/ui`. Add no component library.
- Meet WCAG 2.2 AA: 4.5:1 text contrast, visible focus, full keyboard use, 24px minimum targets.
- Receipts open with click or keyboard, not hover alone. Focus returns to the number when they close.
- Charts have a text summary and a table alternative.
- Announce check progress and results with a polite live region. Respect reduced motion.
- At 375px wide there is no sideways page scroll, and the headline and first attention item appear without scrolling.
- Default pages load only what they show. Receipts may load their extra detail when opened.

**Simple or detailed.** Plan keeps "Try your own" and "Full check detail" collapsed. Opening them never changes a number, a warning or an objection. There is no page-wide detail switch.

## 11. Build phases

### Phase 0: Stop showing things that aren't true

- Fix T1. Remove or correct T2 to T16.
- Add `requireProjectAccess` to every finance, developer and dashboard action that lacks a membership check. Keep the existing super-user behaviour of `loadProjectAccess`.
- Move the Tavus call to a server route with an access check and a server-only variable. Tell the owner to replace the key if it was ever deployed.

**Done when:** no page shows a value from section 2.2 without a real source, a non-member calling a finance action is refused, and the layout is otherwise unchanged.

### Phase 1: Evidence and one status scale

- Build the evidence types, registry and builders (4.2, 4.3).
- Add the optional forecast fields (4.4), the tuning rules (4.5) and the single scale (5.1).
- Build `Metric`, `EvidencePanel`, `StatusChip` and `Unknown`.

**Done when:** old events still parse, 82% has the same label everywhere, and each registry metric has tests for its known and unknown cases.

### Phase 2: Attention and staleness

- Build the rules (5.2), staleness (5.3) and the "also checked" line (5.4).
- Add the server check for out-of-date plans.

**Done when:** approving a plan after a ticket changes is refused with nothing applied, and rule order is the same on every run.

### Phase 3: Manager Home

- Build 7.1 and 7.10 with all states.
- Add a preview at `/dev/project-pages-preview` that renders every state from fixtures and returns 404 outside `next dev`. This lets anyone review without signing in. Follow `src/app/dev/delivery-preview`.

**Done when:** every state in 7.1 appears in the preview, and Home shows no value outside the registry.

### Phase 4: Plan

- Build 7.2 and the track record (4.6). Redirect the Forecast and Agents routes.

**Done when:** check, approve, see the new chance and undo all work on one page, and every objection is visible before approval.

### Phase 5: Navigation, Work and Team

- Build section 6, 7.3 and 7.4. Complete the feature list in 6.3 first.

**Done when:** every old URL reaches the right place, and hourly rates can still be edited and still affect the forecast.

### Phase 6: Other roles

- Build 7.5 to 7.9.

**Done when:** the same check shows the same chance, date and status on Manager, Finance, Sales and Executive.

### Phase 7: Finish

- Run accessibility, mobile and copy passes. Remove unused components.
- Update `AGENTS.md`, `README.md`, `docs/architecture.md`, `docs/agent-network.md`, `docs/local-development.md` and the style guide.

**Done when:** section 13 is complete.

## 12. Tests

Vitest runs in a Node environment and only picks up `*.test.ts`. Keep logic in pure functions so it can be tested without a browser. Add new integration test files to the list in `scripts/test-db.sh`, or they won't run.

**Unit tests**

| Area | Must prove |
|---|---|
| Evidence | Missing budget, rates, date or history gives `known: false`, never 0 |
| Evidence | An event without the new fields parses, and is treated as not tuned |
| Wording | Untuned projects never say "safe date" or "85% likely" |
| Status | 84.4% is Watch; 84.5% displays 85% and is On track; 69.5% is Watch; null has no band |
| Cost sign | Positive `costDelta` says "saves", negative says "costs more" |
| Attention | Order, ties, the limit of 3, role filtering and `canAct` |
| Also checked | Unknown items are never listed as checked |
| Since last check | States changes and never a cause |
| Track record | A checkpoint never sees later data; hidden below the minimums |

**Integration tests**

| Area | Must prove |
|---|---|
| Same fact everywhere | One check gives equal raw values to every role's loader |
| Evidence is real | `work.left` and `quality.openBugs` match a direct database count |
| Out-of-date plan | Approval refused, no tickets moved, no events written |
| Undo | Restores the tickets and runs a new check |
| Access | Non-members are refused by every project action |
| Repeatability | The same inputs give the same numbers and recommendation |

**A guard against fake numbers.** Add a test that scans project page source, including `_actions`, and fails on `Math.random`, `console.log` inside a click handler, empty click handlers, and comments containing "mock" or "hardcoded". It is a tripwire, not proof: a reviewer still checks every number against the registry.

**Checks for every phase**

```bash
npm test
scripts/test-db.sh
npx tsc --noEmit
npm run lint
npm run build
```

Record failures that existed before you started separately from new ones.

## 13. Definition of done

**Trust**
- [ ] Every number on a default page opens a receipt
- [ ] Every receipt states its kind, inputs, age and limits
- [ ] No missing value appears as zero
- [ ] The tuning state is visible beside every forecast headline
- [ ] Every objection is visible before approval
- [ ] An out-of-date plan can't be approved
- [ ] No unchecked AI text appears on a default page

**Clarity**
- [ ] Manager has 4 tabs; other roles have one page
- [ ] Each page answers its question in the first sentence
- [ ] No more than 3 attention items show at once
- [ ] No term from the "Avoid" column appears outside full detail
- [ ] Every empty state says what to do next

**Quality**
- [ ] All checks in section 12 pass, with output in the build log
- [ ] Every state has been viewed at 375px and 1440px
- [ ] Every flow works with a keyboard alone
- [ ] A Kafka replay project works from import to check, approve and undo
- [ ] Every old URL has been opened and lands correctly

**With real people.** Show Home for 10 seconds to 5 people who haven't used Closer, then hide it.

1. Is the project on track?
2. What should you do next?
3. Then, with the page back: where does this percentage come from?

Aim for 4 of 5 to answer the first two, and 4 of 5 to find the receipt without help. A coding agent can't run this test. It should list it as not done.

**Final review.** The reviewer compares the build with this spec, not with the build log. They pick 10 numbers across the pages and trace each one to its stored event or database rows. One mismatch fails the review.

## 14. Decisions already made

These are defaults chosen while writing. The owner can change any of them before the phase that uses it.

| Decision | Why | Phase |
|---|---|---|
| On track starts at 85% everywhere | It matches the P85 date we recommend promising | 1 |
| Untuned projects don't get a "safe date" | Our own test met those dates 55% of the time | 1 |
| Remove cards without a source, rather than label them | A fake number does harm even with a label | 0 |
| Out-of-date plans are blocked, not just warned about | Its odds describe a project that no longer exists | 2 |
| Approval happens on Plan, not Home | The proof should be on screen when deciding | 3 |
| Chats leave the default pages | Their answers skip the number checks | 3 |
| Sales analytics leave the project view | It is the user's own data, not the project's | 6 |
| Preferences stay in local storage | It avoids a database change for a small benefit | 4 |

**Not in this work:** changes to the simulation, new integrations, new agents, automatic approval, custom dashboards, a light theme, and pages outside a project.
