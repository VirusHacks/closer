# Closer: turn requests from Gmail, Slack and Jira into checked, closed-out work

**Closer catches what people ask you for across Gmail, Slack and Jira, merges it into one brief where every requirement quotes the person, hands that brief to the AI in your editor, checks the result against the brief, then opens the pull request, moves the ticket and replies in their thread. Nothing is sent until you confirm.**

A client emails to move a launch date. An hour later she adds one more thing on Slack. The Jira ticket has half of the story, and your calendar is full of meetings about it. You piece it together, build it, and three days later someone asks "is this done?"

Closer keeps the request whole from "can you…?" to "done, here's the proof".

[Watch the demo film](https://github.com/VirusHacks/closer/releases/download/demo-film/closer-demo.mp4) · [What it does](#closer-in-60-seconds) · [The five steps](#from-request-to-done-in-five-steps) · [Proof](#proof-in-github-jira-and-slack) · [How it works](#how-closer-works) · [Run it locally](#run-it-locally) · [Editor setup](docs/editor-setup.md) · [Limits](#what-to-rely-on) · [For AI agents](AGENTS.md)

[![Closer in four steps: one request scattered across Gmail, Slack, Jira and Calendar; one brief whose checklist quotes the requester; Claude Code builds it and Closer checks it; the pull request, Jira update and Slack reply](docs/images/closer-overview.png)](docs/images/closer-overview.png)

*Screenshots are frames from the demo recording, made with real Gmail, Slack, Jira and GitHub test accounts and a demo request from "Priya Shah". Other mail and the account owner's name are blurred. The app's screens and the MCP command still say "Commando", the product Closer was split from.*

## Closer in 60 seconds

**The problem.** Requests don't arrive in one place. The same piece of work shows up as an email, a Slack follow-up and a ticket, each with part of the story. You build from the ticket, miss the detail that was only in Slack, and nobody hears back when it ships.

[![The same request in four apps: the email in Gmail, the follow-up in Slack, the ticket in Jira still in To Do, and the meetings in Calendar](docs/images/closer-the-problem.png)](docs/images/closer-the-problem.png)

**What Closer does.** It reads where requests arrive, writes one brief per piece of work, and keeps that brief as the contract until the requester has an answer.

**What works today (shown in the demo film):**

| | Status |
|---|---|
| Catch requests from Gmail, Slack DMs and assigned Jira tickets; skip automated mail and bots | ✅ every 10 minutes, or **Catch now** |
| Merge an email, a Slack follow-up and a Jira ticket about the same thing into one item | ✅ |
| Brief: the ask, who asked, and a Done-when checklist where every point quotes the requester | ✅ quotes are verified against the source text |
| Serve the brief to your editor's AI over MCP (Claude Code, VS Code, Cursor) with a personal token | ✅ six tools |
| Check the work: read the real diff and test output, tick a point only with evidence | ✅ |
| Close the loop: GitHub PR, Jira to In Review with the PR link, reply in the requester's own thread | ✅ only after you confirm |
| Jira mirror kept in sync (every 15 minutes or by webhook) | ✅ |

## From request to done in five steps

| 01 · Catch | 02 · Brief |
| --- | --- |
| [![Work list with the merged request Configure launch date to Jan 9, tagged Jira, Gmail and Slack](docs/images/work-merged-request.png)](docs/images/work-merged-request.png) | [![The brief for Configure launch date to Jan 9: requested by Priya Shah, the ask, and the Done-when checklist](docs/images/brief.png)](docs/images/brief.png) |
| Press **Catch now** on **Work** (or wait for the 10-minute job). Priya's email, Slack follow-up and Jira ticket become **one** item, tagged with all three sources. | The brief says what was asked and by whom, links every source, and lists **Done when** points. Each point quotes Priya, including the banner she only mentioned in Slack. |
| **03 · Build in your editor** | **04 · Check** |
| [![VS Code with Claude Code: the one-line prompt Get my Commando brief for KAN-1](docs/images/editor-one-line.png)](docs/images/editor-one-line.png) | [![Claude Code's check table: four of five Done-when points met, Priya told once it's live not met](docs/images/editor-check-table.png)](docs/images/editor-check-table.png) |
| In VS Code you type one line to Claude Code: *"Get my Commando brief for KAN-1, start a branch, and do the work."* Claude reads the brief through Closer's MCP server, so it starts from what Priya asked, not just the ticket. | Closer reads the real diff and test output and ticks a point only with evidence. Here: **4 of 5 met**. The fifth, telling Priya when it's live, isn't code. That's the next step. |
| **05 · Close the loop** | **Sent** |
| [![Close the loop: drafts for the pull request, Move Jira to In Review and Reply to requester, with the reply being edited](docs/images/close-drafts.png)](docs/images/close-drafts.png) | [![After sending: PR opened, Jira moved to In Review with a comment, reply sent in thread](docs/images/sent.png)](docs/images/sent.png) |
| Closer drafts the pull request, the Jira update and a reply **in Priya's own Slack thread**. You edit the reply, press **Send**, then confirm. | The PR opens, KAN-1 moves to In Review with the PR link, and Priya hears back where she asked. |

**Full-size screenshots** · [Done-when quotes](docs/images/done-when-quotes.png) · [Claude reads the brief](docs/images/editor-reads-brief.png) · [The code change](docs/images/editor-code-change.png) · [Check results in Closer](docs/images/check-results.png) · [Confirm before sending](docs/images/confirm-send.png)

## Proof in GitHub, Jira and Slack

Everything above happened for real, in the test accounts:

[![GitHub pull request with Priya's checklist, Jira ticket KAN-1 in In Review with the PR link, and Priya's Slack thread with the reply](docs/images/closer-proof.png)](docs/images/closer-proof.png)

[GitHub PR](docs/images/proof-github-pr.png) · [Jira In Review](docs/images/proof-jira-in-review.png) · [Slack thread](docs/images/proof-slack-thread.png)

## How Closer works

[![How Closer works: requests arrive from Gmail, Slack and Jira; Closer catches and writes a brief; your editor builds through the MCP server; Closer checks and closes to GitHub, Jira and Slack or Gmail](docs/images/closer-architecture.png)](docs/images/closer-architecture.png)

```mermaid
flowchart LR
  GM["Gmail"] --> C["1 · Catch<br/>every 10 min or Catch now"]
  SL["Slack"] --> C
  JI["Jira mirror<br/>15 min or webhook"] --> C
  C --> B["2 · Brief<br/>Done-when quotes the requester"]
  B -- MCP: get_brief --> E["3 · Build<br/>Claude Code in your editor"]
  E -- "check_my_work: diff + tests" --> K["4 · Check<br/>ticks need evidence"]
  K --> X["5 · Close<br/>drafts first"]
  X -- after you confirm --> PR["GitHub PR"]
  X -- after you confirm --> JT["Jira: In Review + PR link"]
  X -- after you confirm --> RE["Reply in their thread"]
```

| What you need | Where it happens | How Closer does it |
|---|---|---|
| Requests found for you | **Catch** · Inngest, every 10 min | Reads Gmail, Slack DMs and assigned Jira issues, drops automated mail, bots and your own messages, and merges messages about the same work. [Catch](src/lib/work/catch.ts) · [Collectors](src/lib/work/collect) |
| A brief you can trust | **Brief** | The AI drafts the ask and Done-when points; each point is kept only if its quote appears in a source message. [Brief](src/lib/work/brief.ts) |
| Your editor's AI on the same page | **MCP server** + `/api/v1/work` | Six tools (`list_my_work`, `get_brief`, `start_work`, `suggest_tests`, `check_my_work`, `close_the_loop`) call Closer with a personal token. [MCP server](mcp-server) · [API](src/app/api/v1/work) |
| Done means done | **Check** | Collects the local `git diff` and test output and keeps a tick only when its evidence appears there. [Check](src/lib/work/check.ts) |
| Everyone hears back | **Close** | Opens the PR, transitions Jira with a comment, replies in the original Gmail or Slack thread, and records each step. [Close](src/lib/work/close.ts) · [Senders](src/lib/work/send) |
| Jira stays current | **Jira mirror** · Inngest, every 15 min, or webhook | Connected from **Connections → Jira**; tokens are encrypted at rest. [Jira sync](src/lib/integrations/jira/sync.ts) |

More detail: [Architecture](docs/architecture.md) · [Request → Done, step by step](docs/request-to-done.md) · [Editor setup (MCP)](docs/editor-setup.md)

## Run it locally

You need **Node.js 22** (Node 26 breaks a dependency), dev keys for Clerk and at least one AI provider, and OAuth apps for the sources you want (Google, Slack, GitHub). Jira connects with a site URL and an API token from inside the app.

```bash
git clone https://github.com/VirusHacks/closer.git
cd closer
npm install
cp .env.example .env.local        # fill in Clerk, an AI key and your OAuth apps
```

```bash
scripts/dev-db.sh                  # terminal 1: local PostgreSQL (PGlite) on :54330
npx prisma db push                 # once, on a fresh database
npm run dev:https                  # terminal 2: https://localhost:3000
```

Then:

1. **Connections:** connect Google (Gmail), Slack and GitHub; under **Jira**, add your site, project and token.
2. **Settings → Connect your editor:** create a personal token and paste the generated snippet into Claude Code, VS Code or Cursor. Details: [Editor setup](docs/editor-setup.md).
3. **Work:** press **Catch now**.

Optional: seed the "Priya" demo request into your own Gmail and a demo Jira issue with `npx tsx --env-file=.env.local scripts/work-demo.ts`, and remove exactly that data afterwards with `scripts/work-demo-clean.ts`.

Full guide: [Local development](docs/local-development.md) · [Environment variables](docs/environment-variables.md)

### Checks

```bash
npm test                           # unit tests
scripts/test-db.sh                 # database integration tests on a throwaway PGlite
npx tsc --noEmit                   # type check
npm run build                      # production build
```

## Deploy

Closer is a standard Next.js 14 app: Vercel, a hosted PostgreSQL database, Clerk and Inngest Cloud (catch and Jira sync run there). OAuth apps and the Jira webhook need the deployed URL. Step by step: [Deployment](docs/deployment.md).

## Repository layout

```
.
├── src/
│   ├── app/
│   │   ├── (main)/(pages)/work/        the Work list and the brief page (check, close)
│   │   ├── (main)/(pages)/connections/ Gmail, Slack, GitHub, and Jira (connections/jira)
│   │   ├── (main)/(pages)/settings/    personal tokens and editor snippets (settings/editor)
│   │   └── api/                        v1/work (token API for MCP), work/catch, OAuth callbacks, inngest
│   ├── lib/
│   │   ├── work/                       catch, brief, classify, link, check, close, collectors and senders
│   │   ├── integrations/jira/          Jira mirror (sync, webhook support)
│   │   ├── sources/jira/               Jira REST client and mapping
│   │   ├── llm/                        provider-agnostic AI layer with fallback
│   │   └── inngest/                    scheduled catch and Jira sync
├── mcp-server/                         the MCP server your editor runs (stdio)
├── prisma/                             schema and migrations
├── docs/                               architecture, guides, design history, images
└── scripts/                            local database, integration tests, demo data
```

## What to rely on

| Works in this version | Boundary |
|---|---|
| Catching requests | Gmail, Slack DMs and assigned Jira issues. Slack needs the user-token scopes in [Environment variables](docs/environment-variables.md#connections). |
| Merging related messages | Matches on the requester, ticket keys, threads and topic words from the last 14 days, with the AI as tie-breaker. Check that the merged sources belong together before you build. |
| Quoted Done-when points | A point without a verbatim quote is dropped, so a vague request can produce a short list. |
| Checking work | Evidence comes from the diff and test output you provide. "4 of 5" means four points had evidence, not that the code was reviewed. |
| Closing the loop | Sends only after you confirm. Jira write-back must be switched on for the connection. |
| MCP server | Run it from this repo (`mcp-server/dist/index.js`); it isn't published to npm yet. |
| Naming | Screens, MCP tool descriptions and the generated `claude mcp add commando` command still use the Commando name. |
| Jira mirror internals | The sync still carries code from Commando's forecasting connector (release replay, capacity rows). Closer doesn't use it. |

### Privacy

- Closer reads Gmail, Slack and Jira on the catch schedule or when you press **Catch now**, and stores only excerpts (up to 4,000 characters) of messages it treats as requests.
- The AI provider receives those excerpts to classify them and write briefs, and the diff and test output when you check work.
- Personal tokens (`cmd_…`) are stored as SHA-256 hashes, shown once and revocable. Jira API tokens are encrypted with `CONNECTION_ENCRYPTION_KEY`.
- Nothing is posted to GitHub, Jira, Gmail or Slack without an explicit confirmation.

## Credits

Built with Next.js, Clerk, Prisma, Inngest, the Model Context Protocol SDK, the Vercel AI SDK, Tailwind CSS and shadcn/ui. Closer was split from Commando AI, which also produced its sister project [Cadence](https://github.com/VirusHacks/cadence).
