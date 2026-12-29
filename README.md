# Closer: one honest answer to "are we on track?"

**Closer reads your team's Jira, works out the real odds of the date you promised, and lets AI agents for quality, capacity, cost and commitment agree on a plan. You approve it, and managers, developers, QA, finance, sales and executives all see the same numbers.**

"It'll be ready by Friday." Then Friday comes. At work it's the same story, just bigger: a launch date promised to customers, a company planning around it, and every week someone asks whether you're on track. The manager says "probably". Finance asks what it will cost. Sales has already promised the 22nd. The facts are already in Jira. Nobody has put them together.

[Watch the demo film](https://github.com/VirusHacks/closer/releases/download/demo-film/closer-demo.mp4) · [Live site](https://closer-dusky-theta.vercel.app) · [How it works](#how-closer-works) · [Run it locally](#run-it-locally) · [How accurate is it](#how-accurate-is-it) · [Limits](#what-to-rely-on) · [For AI agents](AGENTS.md)

[![Jan 22 has a 42% chance; safe date Jan 31. Four agents check every plan and the arbiter recommends moving 18 low-priority tickets](docs/images/odds-and-agents.png)](docs/images/odds-and-agents.png)

*Screenshots are frames from the demo film, a replay of the Apache Kafka 3.6 release from its public Jira. The tickets and their history are real; the promised date is calculated, and the team, pay rates and budget are examples. The role pages have been redesigned since, and the film and some screens still say "Commando", the product Closer was split from.*

## Closer in 60 seconds

| | What you get |
|---|---|
| **Import from Jira** | Point Closer at a Jira project: public, Cloud or Server. It reads every ticket and its full status history. Nothing to migrate; your team keeps working in Jira. |
| **The real odds** | 10,000 simulated futures from your team's own weekly pace give the chance of the promised date and the date that is actually safe (85%). |
| **Agents that argue** | Closer tests the usual fixes (cut scope, add a developer, overtime) on the same futures. Agents for quality, capacity, cost and commitment each support or object to every plan; an arbiter recommends one. |
| **You decide** | Nothing changes until you approve. Approving reruns the forecast, moves the tickets (in Jira too, if you allow it) and can be undone. |
| **One answer for every role** | Manager, developer, QA, finance, sales and executive views update from the same decision, one tab apart. |
| **Replay a past release** | Rebuild a finished release from its halfway point and compare the forecast with what really happened. |

## From Jira to one plan, in five steps

### 1. Import from Jira

**Projects → Import from Jira.** Paste the Jira address and project key, and optionally a JQL filter. Choose **Keep in sync** (every 15 minutes, on **Sync now**, or instantly with a Jira webhook) or **Replay a past release**.

[![Import from Jira: Jira address, project key, access type and a JQL filter](docs/images/import-jira.png)](docs/images/import-jira.png)

In the film: Apache Kafka, 615 issues, with no sign-in because the project is public. The 3.6 release is replayed from its halfway point.

[![Kafka, 615 issues: keep in sync or replay a past release](docs/images/replay-a-release.png)](docs/images/replay-a-release.png)

### 2. Get the real odds

**Manager → Plan.** Closer plays out the rest of the release 10,000 times, each week drawn from a real week of this team's pace. In the replay, the promised date is January 22 (work left divided by average pace, the way a spreadsheet would set it; Kafka never announced it). It has a **42% chance**. Half the futures finish by January 23; 85% finish by **January 31**, the date Closer suggests promising instead.

[![Delivery forecast: 85% likely by Jan 31; the promised Jan 22 has a 42% chance](docs/images/delivery-forecast.png)](docs/images/delivery-forecast.png)

### 3. Let the agents argue

**Manager → Home → Check now**, then open **Plan**. Each agent protects one thing and cites only forecast numbers or the project's own tickets:

- **Quality** protects bugs and important work. Cutting the 15 lowest-priority tickets would drop 6 real bugs, so it proposes a cut that keeps them.
- **Cost** protects the budget. Adding a developer costs about $10.6k more and raises the chance of going over budget from 54% to 78%.
- **Capacity** protects the people. With about 5 weeks left, a new hire needs about 4 weeks to ramp up.
- **Commitment** protects what was promised: the date *and* the planned scope.

The arbiter weighs them and recommends **moving 18 low-priority tickets, keeping every bug: 89% for January 22.** It also costs less in the model, using the example pay rates. Commitment still objects, and you can see why: 18 of 57 planned tickets (32%) slip to the next release.

[![The arbiter's ranking of all plans with each agent's support and objections, and the plans waiting for approval](docs/images/arbiter-and-approvals.png)](docs/images/arbiter-and-approvals.png)

Every step is in the graph, with the event chain beside it:

[![Agent and role graph: router, delivery, options, the four agents, the arbiter and each role](docs/images/agent-graph.png)](docs/images/agent-graph.png)

### 4. You decide

**Why this plan?** asks the AI to explain the pick in plain words; every number it writes is checked against the forecast. Compare all five plans, then **Approve**. The forecast reruns: January 22 goes from **42% to 88%**. **Undo** reverts it cleanly.

[![Your call: Move 18 low-priority tickets, with the AI's explanation and Approve](docs/images/why-this-plan.png)](docs/images/why-this-plan.png)

[![After approval: Jan 22 has an 88% chance](docs/images/odds-after-approval.png)](docs/images/odds-after-approval.png)

### 5. Everyone sees the same answer

Developers see which tickets moved and why. QA sees the bugs and high-priority tickets still open, what is waiting in review, and the Quality agent's notes. Finance sees the chance of going over budget drop to 9%. Executives get one line plus four numbers: the chance of the promised date, the safe date, work left and budget risk.

| Developers | Finance | Executives |
|---|---|---|
| [![Developer view](docs/images/developer-view.png)](docs/images/developer-view.png) | [![Finance view](docs/images/finance-view.png)](docs/images/finance-view.png) | [![Executive view](docs/images/executive-view.png)](docs/images/executive-view.png) |

Each decision you approve or reject also teaches the arbiter whose advice you tend to take.

**Getting around.** Opening a project takes you straight to your own role. One bar at the top of every project page has a **View as** menu to switch roles (Manager, Developer, QA, Finance, Sales, Executive) and a settings gear for Team, Jira, Workflow, and Contract & budget. Only Manager has a second row with four tabs:

| Area | What's in it |
|---|---|
| **Manager** | **Home** (headline, up to 3 needs-you items, since last check), **Plan** (probability curve, recommended plan with full objections, comparison table, custom simulator, track record, decision history, full check detail), **Work** (Board, Backlog, List, Timeline), **Team** (entered hours vs capacity, hourly rates) |
| **Developer** | Tickets moved for you in the last 7 days, your open tickets, one-line release summary, Board and Commits |
| **QA** | Ready-to-test queue sorted by priority and wait time in review, open bugs & high-priority tickets, Quality check warnings |
| **Finance** | Over-budget odds, cost we'd plan for, weekly team cost, estimated cost so far (with receipts), cost of waiting plan, spend by person and expenses |
| **Sales** | Customer promises sorted riskiest first, safe/85% date guidance (with untuned warning), link to uploaded Sales tools |
| **Executive** | Shared headline, three key facts (date, budget, promises), waiting/last decision, check-by-check trend marking promised-date changes |

Every displayed number opens a one-click receipt (**How we know**) showing its meaning, inputs, method, age and limits. Missing inputs say so explicitly instead of showing zero. Anyone on the project can switch **View as** to read another role's layout; only the owner, an admin or the project manager can run checks and approve plans.

**How it really ended.** With dates shifted, Kafka 3.6 shipped on February 3: 12 days after the calculated date, and 3 days after Closer's 85% date of January 31. That is a useful early warning, but still a miss. The replay is also easier than real life: it uses the release's final ticket list, and 20 of the 57 open tickets had not been created yet at the halfway point. The forecast was not yet tuned to this team, which the app says on screen. Dates and odds shift slightly with the day you run it.

## How Closer works

```
Jira ──────────► Jira mirror ──────► Forecast engine ──► Agent network ──► Your approval ──► Role views
public, Cloud,   Project/Issue rows   10,000 futures      router, 4 agents,  reruns forecast,  PM, developer,
Server           synced every 15 min  per plan, same      arbiter            optional Jira     finance, sales,
                                      random seed                            write-back, undo  executive
```

- **Forecast engine** (`src/lib/forecast`): a Monte Carlo simulation. It takes the team's real weekly throughput from Jira's status history and plays out the remaining work 10,000 times, picking random real weeks. Every plan reruns the very same futures, so the comparison is fair. Pure and seeded: the same inputs give the same numbers.
- **Agent network** (`src/lib/network`): the agents are clear rules on top of those numbers, not chatbots. A router decides which experts have something at stake; experts support, stay neutral or object; objections become counter-plans scored on the same futures; the arbiter picks one, weighting each expert by how often you've agreed with it (Thompson sampling over a Beta posterior per expert).
- **AI only writes the words.** Status headlines and "Why this plan?" go through `src/lib/llm`. Every number the model writes is checked against the engine, and certainty words like "guarantees" are rejected. With no AI key, deterministic templates are used.
- **Jira stays the source of truth.** Statuses map through Jira's status categories, so custom workflows work. Write-back is opt-in: an approved scope cut moves those tickets to a "Next release" fixVersion, and Undo moves them back.

More: [Architecture](docs/architecture.md) · [Agent network in depth](docs/agent-network.md) · [Resource recommendations](docs/recommendation-engine.md)

## How accurate is it

We backtested the forecaster on 133 closed milestones from 10 open-source GitHub projects (pandas, scikit-learn, grafana and others), forecasting at 25%, 50% and 75% of each milestone's life with only what was known then. Across all 301 forecasts, dates called "85% likely" were met just 45% of the time, so we added self-calibration. The table compares both methods on the 131 forecasts, from 58 milestones, that had enough earlier history to learn from. Full results: [docs/forecast-calibration.md](docs/forecast-calibration.md).

| Method | Forecasts | Date called "85% likely" was met |
|---|---|---|
| Steady pace (a simple average) | 131 | 55% |
| Self-calibrated on the team's own finished milestones | 131 | **82%** |

The self-calibration only uses milestones that had finished before each forecast. It makes the range more honest, not the middle estimate sharper: the median error of the 50% date went from 66% to 70%. The method was developed on this same data, so we then tested it on fresh projects: 189 forecasts on 63 finished releases of 8 Apache projects, with the rules written first. Dates called "85% likely" were met **77%** of the time, against 20% for the simulation alone and 24% for work left divided by average pace. Full results: [docs/validation](docs/validation/README.md). Until a team has two or more finished sprints in Closer, the forecast says it is not yet calibrated and its odds may be optimistic.

## Run it locally

Requires **Node.js 22**, a Clerk application and PostgreSQL (a local PGlite script is included). An AI key is optional.

```bash
npm install
cp .env.example .env.local     # add your Clerk keys
scripts/dev-db.sh              # terminal 1: local PostgreSQL on :54330
npx prisma db push             # once
npm run dev                    # terminal 2: http://localhost:3000
```

Then **Projects → Import from Jira → Try with Apache Kafka** for a public project that needs no sign-in. Full guide: [Local development](docs/local-development.md). Every variable: [Environment variables](docs/environment-variables.md). Hosting: [Deployment](docs/deployment.md).

```bash
npm test                       # unit tests
scripts/test-db.sh             # integration tests on a throwaway database
npx tsc --noEmit               # type check
```

## What to rely on

- **Odds, not promises.** A forecast reflects the team's past pace. Scope added mid-release, holidays and a changing team all move it; it updates as Jira changes.
- **The money is a model.** Costs come from the hourly rate and budget you enter, not from payroll or invoices.
- **Write-back changes only fixVersions**, only after you approve, and only with a Jira token that has edit rights.
- **Sales pages** (customers, orders, revenue, the assistant) are earlier prototypes and are not part of the flow above. The revenue forecast and segmentation need a separate Python service (`FORECAST_SERVICE_URL`).
- **The executive page reads the latest check.** Its numbers appear after the project manager runs **Check now** once, and refresh with each check.

## Sister project

[Cadence](https://github.com/VirusHacks/cadence) is the personal side: your day across Gmail, Calendar, Slack and Jira, requests turned into checked work in your editor, and routine workflows from one sentence.

## For AI agents

Read [AGENTS.md](AGENTS.md) for commands, the code map and the rules that changes must keep. [llms.txt](llms.txt) lists every doc.
