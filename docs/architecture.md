# Architecture

![How Closer works](images/closer-architecture.png)

Closer is one Next.js 14 (App Router) application plus a small MCP server that runs on the developer's machine. Pages, API routes and server actions live in `src/app`; the Request → Done logic lives in `src/lib/work`.

## Layers

| Layer | Code | Notes |
|---|---|---|
| Pages | `src/app/(main)/(pages)/{work,connections,settings,billing}` | `/work` (list), `/work/[id]` (brief, check, close), `/connections/jira`, `/settings/editor`. Protected by Clerk middleware. |
| Token API | `src/app/api/v1/work` | `GET /work`, `GET /work/[id]`, `POST /work/[id]/{start,tests,check,close}`. Authenticated by a personal token; scoped to its owner. |
| Request → Done | `src/lib/work` | `catch.ts`, `classify.ts`, `noise.ts`, `link.ts`, `brief.ts`, `check.ts`, `check-handler.ts`, `close.ts`, collectors in `collect/`, senders in `send/`. |
| Jira mirror | `src/lib/integrations/jira`, `src/lib/sources/jira` | Imports and updates assigned issues; webhook at `/api/integrations/jira/webhook`. |
| AI layer | `src/lib/llm` | `generateTextSafe`, `generateObjectSafe` over Groq, OpenRouter, Gemini, OpenAI with ordered fallback. |
| Background jobs | `src/lib/inngest/functions.ts` | `work-catch-fan-out` (every 10 min) → `work-catch` per user; `jira-sync-fan-out` (every 15 min) → `jira-sync` per connection. |
| MCP server | `mcp-server/src` | Stdio server with six tools; calls the token API. Git commands run locally. |
| Data | `prisma/schema.prisma` | `WorkItem` (with its criteria and decisions), `WorkItemSource`, `WorkItemEvent`; `PersonalAccessToken`; `CatchCursor`; `JiraConnection` plus the mirrored `Project`/`Issue` rows. |

## The flow

### 1. Catch

For each connected user: collect new Gmail messages, Slack DMs and assigned Jira issues since the last cursor. `noise.ts` drops automated mail (sign-in alerts, codes, newsletters, receipts, invites), bots and the user's own messages, and redacts codes. `classify.ts` asks the AI whether a message is a request. `link.ts` attaches it to an open item when the requester, a ticket key, a thread or the topic matches (last 14 days), otherwise it starts a new item.

### 2. Brief

`brief.ts` asks the AI for the ask, Done-when points and decisions, each with a `sourceQuote`. A point is kept only if its quote appears verbatim (case- and whitespace-insensitive) in a source excerpt. Long quotes are shortened to the sentence that supports the point.

### 3. Build

The editor's AI calls `get_brief` and `start_work` through the MCP server. Closer records the branch and repo on the item.

### 4. Check

`check_my_work` sends the local diff (and test output) to `POST /api/v1/work/[id]/check`. The AI judges each point and must cite evidence; `check.ts` keeps a tick only if that evidence appears in the diff or test output, otherwise the point becomes "unclear".

### 5. Close

`close.ts` drafts three steps: a GitHub PR (body: requester and Done-when checklist), a Jira transition to In Review with a comment linking the PR (needs write-back), and a reply in the original Gmail or Slack thread. The drafts are stored as an event; sending requires an explicit confirmation and reuses the last shown drafts. Each step's result is recorded.

## Security

- Personal tokens are random `cmd_…` strings stored as SHA-256 hashes; every `/api/v1` handler resolves the owner from the token and never returns another user's items.
- Jira API tokens are encrypted with AES-GCM (`src/lib/crypto/secret-box.ts`, key `CONNECTION_ENCRYPTION_KEY`).
- Nothing is sent to GitHub, Jira, Gmail or Slack without `confirm: true` (MCP) or the confirmation in the UI.
