> **Design history.** Written while Closer was still part of Commando AI, so it uses the Commando name and paths that have since moved (Jira now connects at `/connections/jira`). Kept as the record of how Request → Done was designed and built.

# Request → Done Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn requests that arrive in Gmail, Slack and Jira into one brief each, serve the brief to the person's editor over MCP, check their work against the brief's "Done when" points, and close the loop (PR, Jira, threaded reply) on confirm.

**Architecture:** A `src/lib/work/` module with pure, unit-tested cores (noise filter, linking, quote guard, evidence guard, MIME/PR builders) wrapped by orchestrators that take injected dependencies (collectors, LLM, senders) so integration tests run with fakes. Next.js pages for the Work list, brief page and editor setup; a token-authenticated `/api/v1` for the editor; the existing `mcp-server/` becomes a thin HTTP client of `/api/v1`.

**Tech Stack:** Next.js 14.2 App Router + server actions, Prisma 6.4.1 (Postgres; local PGlite), Clerk v5, Inngest 3, AI SDK v4 through `src/lib/llm` only, `googleapis`, Slack Web API over `fetch`, Octokit (`@octokit/rest`, already a dependency), `@modelcontextprotocol/sdk`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-25-request-to-done-design.md` (read it first; this plan argues from it).

## Global Constraints

- Node 22 only (`/opt/homebrew/opt/node@22/bin`). Commands below assume it is on `PATH`.
- Local DB only: start with `scripts/dev-db.sh` (port 54330). Apply each new migration with `node --env-file=.env.local node_modules/prisma/build/index.js db execute --file <migration.sql> --schema prisma/schema.prisma`, then `prisma generate`, then restart `next dev`. Never run `migrate deploy` locally; never touch the production database.
- Dev server: `NEXT_PUBLIC_URL=https://localhost:3000 next dev -p 3000 --experimental-https --experimental-https-key .local/certs/localhost-key.pem --experimental-https-cert .local/certs/localhost.pem` (OAuth redirects require https://localhost:3000).
- All AI calls go through `generateTextSafe` / `generateObjectSafe` from `@/lib/llm` (Groq → OpenRouter → Gemini → OpenAI fallback). Reasoning models need `maxTokens ≥ 1200` and `timeoutMs ≥ 45000` for JSON answers.
- Every function that calls the network or the LLM takes an optional `deps` object (pattern: `src/lib/network/explain.ts` `ExplainDeps`) so tests inject fakes.
- Product rules from spec §3 are requirements of every task: nothing sent without `confirm: true`; criteria kept only with a verbatim `sourceQuote`; `met` only with evidence found in the diff or test output; automated mail never becomes an item and codes are never copied; every `/api/v1` read scoped to the token's user (other users' ids → 404); plain text, no `**`.
- Third-party tokens at rest: reuse existing storage (Clerk private metadata for Google, `Slack`/`GitHub`/`JiraConnection` rows). Personal access tokens: store only `sha256` hex; show the token once.
- Token format: `cmd_` + 40 random base62 characters; `prefix` = first 12 characters.
- Tests: unit files `src/**/*.test.ts` (run `npm test`); DB tests `*.integration.test.ts`, skipped unless `TEST_DATABASE_URL` is set, and **added to the `npx vitest run …` list in `scripts/test-db.sh`**. Extend `vitest.config.ts` `include` with `'mcp-server/src/**/*.test.ts'`.
- Status changes on local `Issue` rows happen inside `withStatusChangeContext({ source: 'APP' }, …)` (`src/lib/issue-status/transitions.ts`).
- Commit after every task with a message starting `work:`; do not push.

## Review Focus

1. **Automated or self-sent mail** (security alerts, verification codes, newsletters, calendar invites, receipts, the person's own messages) must never become an item, and a code must never appear in a brief. → tests in Task 4.
2. **One request in three channels** (Gmail thread, Slack DM, Jira ticket mentioning the same key or topic) must produce one item with three sources, and re-running catch must not duplicate anything. → tests in Task 7 and Task 9.
3. **Another user's item id or a revoked token** on any `/api/v1` route must return 404/401 with no data. → tests in Task 11.
4. **A huge or binary diff** sent to Check (over 200,000 characters, or `Binary files … differ`) must not crash; it is truncated with `truncated: true`, and criteria whose evidence was cut become `unclear`. → tests in Task 12.
5. **A send step that fails** (expired Slack token, Jira not connected or write-back off, no GitHub repo) must not block the other steps; each step reports its own ok/error and the item records what happened. → tests in Task 17.

---

## Phase A — Foundations

### Task 1: Data model

**Files:**
- Modify: `prisma/schema.prisma` (add models; add `workItems WorkItem[]` and `accessTokens PersonalAccessToken[]` relations on `User`)
- Create: `prisma/migrations/20261226000000_request_to_done/migration.sql`
- Test: `src/lib/work/model.integration.test.ts`

**Interfaces:**
- Produces: Prisma models exactly as spec §4: `WorkItem`, `WorkItemSource` (`@@unique([provider, externalId])`), `WorkItemEvent`, `PersonalAccessToken` (`tokenHash @unique`), `CatchCursor` (`@@id([userId, provider])`). `WorkItem.userId` references `User.clerkId` (`onDelete: Cascade`); sources and events cascade from `WorkItem`. String enums are plain `String` columns (no Prisma enums), matching `WorkflowRun` style.

- [x] **Step 1: Write the failing test** — `model.integration.test.ts` (use the `suite = url ? describe : describe.skip` pattern from `src/lib/integrations/jira/sync.integration.test.ts`): create a user, a `WorkItem` with two `WorkItemSource` rows and one event; assert `findUnique({ include: { sources: true, events: true } })` returns 2 sources and 1 event; assert inserting a second source with the same `(provider, externalId)` rejects with Prisma code `P2002`; assert deleting the item deletes its sources.
- [x] **Step 2: Run it** — `scripts/test-db.sh` after adding the file to its list. Expected: FAIL (models missing).
- [x] **Step 3: Add the models and write the migration SQL** (CREATE TABLE + indexes + FKs, same style as `prisma/migrations/20261224000000_workflow_runs/migration.sql`).
- [x] **Step 4: Run** `scripts/test-db.sh` — Expected: PASS. Apply the migration to the local DB and `prisma generate`.
- [x] **Step 5: Commit** `work: data model for briefs, sources, events, tokens, cursors`.

### Task 2: Personal access tokens and API auth

**Files:**
- Create: `src/lib/pat.ts`, `src/lib/api-auth.ts`
- Test: `src/lib/pat.test.ts`, `src/lib/pat.integration.test.ts`

**Interfaces:**
- Produces:
  - `generateToken(): string` — `cmd_` + 40 base62 chars from `crypto.randomBytes`.
  - `hashToken(token: string): string` — sha256 hex.
  - `createToken(userId: string, name: string): Promise<{ token: string; id: string; prefix: string }>`
  - `verifyToken(token: string): Promise<string | null>` — returns `userId`; `null` if unknown or `revokedAt` set; sets `lastUsedAt`.
  - `revokeToken(userId: string, id: string): Promise<boolean>` — only the owner's token.
  - `listTokens(userId: string): Promise<{ id; name; prefix; lastUsedAt; createdAt; revokedAt }[]>`
  - `requireUser(req: Request): Promise<{ userId: string } | Response>` in `api-auth.ts` — reads `Authorization: Bearer cmd_…`; returns a `Response` with status 401 and `{ error: 'Invalid or missing token' }` otherwise.

- [x] **Step 1: Unit tests** (`pat.test.ts`): `generateToken()` matches `/^cmd_[A-Za-z0-9]{40}$/`; two calls differ; `hashToken('cmd_x')` equals `crypto.createHash('sha256').update('cmd_x').digest('hex')`.
- [x] **Step 2: Integration tests** (`pat.integration.test.ts`): created token verifies to its user; DB row has no plaintext (`tokenHash !== token`, `prefix === token.slice(0, 12)`); revoked token verifies to `null`; `revokeToken(otherUser, id)` returns `false` and leaves it valid; `requireUser` with no header → 401.
- [x] **Step 3: Run** `npm test -- src/lib/pat.test.ts` and `scripts/test-db.sh` — Expected: FAIL.
- [x] **Step 4: Implement** `pat.ts` and `api-auth.ts`. Add `'/api/v1(.*)'` to `isPublicRoute` in `src/middleware.ts` with the comment `// Editor API: authenticated by personal access token in the handler`.
- [x] **Step 5: Run both** — Expected: PASS.
- [x] **Step 6: Commit** `work: personal access tokens and token auth for /api/v1`.

### Task 3: "Connect your editor" page

**Files:**
- Create: `src/lib/work/editor-config.ts`, `src/app/(main)/(pages)/settings/editor/page.tsx`, `src/app/(main)/(pages)/settings/editor/_actions.ts`, `src/app/(main)/(pages)/settings/editor/_components/token-panel.tsx`
- Modify: settings navigation (add "Connect your editor" link next to existing settings sections)
- Test: `src/lib/work/editor-config.test.ts`

**Interfaces:**
- Consumes: `createToken`, `listTokens`, `revokeToken` (Task 2).
- Produces: `editorConfigs(baseUrl: string, token: string): { vscode: string; cursor: string; claudeCode: string }`
  - `vscode`: JSON for `.vscode/mcp.json`: `{ "servers": { "commando": { "type": "stdio", "command": "npx", "args": ["-y", "commando-ai-mcp"], "env": { "COMMANDO_URL": baseUrl, "COMMANDO_TOKEN": token } } } }`
  - `cursor`: JSON for `~/.cursor/mcp.json`: `{ "mcpServers": { "commando": { "command": "npx", "args": ["-y", "commando-ai-mcp"], "env": { … same } } } }`
  - `claudeCode`: `claude mcp add commando --env COMMANDO_URL=<baseUrl> --env COMMANDO_TOKEN=<token> -- npx -y commando-ai-mcp`
  - For local development the command may be `node <abs path>/mcp-server/dist/index.js`; expose `editorConfigs(baseUrl, token, { localPath?: string })` and use `localPath` when set.

- [x] **Step 1: Test** — parsed `vscode` JSON has `servers.commando.env.COMMANDO_TOKEN === token`; `cursor` has `mcpServers.commando`; `claudeCode` contains `--env COMMANDO_TOKEN=${token}`; with `localPath` all three use `node` and the path.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement** `editorConfigs`, server actions (`createEditorToken(name)` returns the token once; `revokeEditorToken(id)`), and the page: token list (name, prefix, last used, Revoke), "Create token" → shows the token once with three copyable config blocks and the line "This token is shown once. Anyone with it can read your briefs."
- [x] **Step 4: Run** — PASS; start the app, open `/settings/editor`, create and revoke a token.
- [x] **Step 5: Commit** `work: connect-your-editor page with token and config snippets`.

## Phase B — Catch & Brief

### Task 4: Message types and the noise filter

**Files:**
- Create: `src/lib/work/types.ts`, `src/lib/work/noise.ts`
- Test: `src/lib/work/noise.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `type Provider = 'gmail' | 'slack' | 'jira'`
  - `interface IncomingMessage { provider: Provider; externalId: string; threadRef: string; author: string; authorAddress: string; sentAt: Date; subject?: string; text: string; url?: string; fromMe: boolean; labels?: string[]; headers?: Record<string, string> }`
  - `type WorkKind = 'code' | 'doc' | 'reply' | 'other'`
  - `interface RequestCandidate { externalId: string; isRequest: boolean; ask: string; requesterName: string; dueAt: string | null; kind: WorkKind; jiraKeys: string[] }`
  - `interface Criterion { id: string; text: string; sourceQuote: string; status: 'unchecked' | 'met' | 'unmet' | 'unclear'; evidence?: string; explanation?: string }`
  - `interface BriefDraft { title: string; ask: string; dueAt: string | null; kind: WorkKind; criteria: { text: string; sourceQuote: string }[]; decisions: { text: string; sourceQuote: string }[] }`
  - `interface CheckEvidence { diff: string; testOutput?: string; notes?: string }`
  - `interface CheckResult { criteria: { id: string; status: Criterion['status']; evidence?: string; explanation: string }[]; summary: string; truncated: boolean }`
- Produces (`noise.ts`): `isAutomatedMessage(m: IncomingMessage): boolean` and `redactCodes(text: string): string` (replaces 4–8 digit codes next to the words code/OTP/verification/passcode with `[code]`).

- [x] **Step 1: Tests** — `isAutomatedMessage` is `true` for: `fromMe: true`; `authorAddress` matching `no-reply@`, `noreply@`, `notifications@`, `mailer-daemon@`; `headers['list-unsubscribe']` present; `labels` containing `CATEGORY_PROMOTIONS`, `CATEGORY_UPDATES` or `CATEGORY_SOCIAL`; subject matching /security alert|sign-in|verification code|your receipt|invitation:/i; Slack messages with a `bot_id` marker (`labels: ['bot']`). `false` for a plain Gmail message from `priya@northwind.example` with subject "Can we move the website launch to Jan 9?". `redactCodes('Your verification code is 093555')` → `'Your verification code is [code]'`; `redactCodes('Invoice #2047 is overdue')` unchanged.
- [x] **Step 2: Run** `npm test -- src/lib/work/noise.test.ts` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: message types and automated-mail filter`.

### Task 5: Collectors (Gmail, Slack, Jira)

**Files:**
- Create: `src/lib/work/collect/gmail.ts`, `src/lib/work/collect/slack.ts`, `src/lib/work/collect/jira.ts`, `src/lib/work/collect/fixtures.ts` (test fixtures)
- Modify: Slack OAuth scopes — the `user_scope` list in `NEXT_PUBLIC_SLACK_REDIRECT` (`.env.local` and `.env.example`/docs) gains `channels:history,groups:history,im:history,mpim:history,search:read`; note in `docs/REQUEST_TO_DONE.md` (Task 18) that the Slack app must allow these scopes and the person must reconnect Slack.
- Test: `src/lib/work/collect/collect.test.ts`

**Interfaces:**
- Consumes: `googleAuthFor`, `decodeEntities` from `src/lib/workflow/live-steps.ts`; `db.slack` (`authedUserToken`, `authedUserId`, `teamId`); local `Issue` rows (`assigneeId`, `externalSource === 'jira'`, `externalKey`, `externalUrl`).
- Produces:
  - `gmailToIncoming(msg: gmail_v1.Schema$Message, myAddress: string): IncomingMessage` — pure; `threadRef = threadId`; `text` = plain body (decoded, quoted reply lines starting with `>` removed, ≤ 4000 chars); `url = https://mail.google.com/mail/u/0/#inbox/<threadId>`; `headers` lowercased (`list-unsubscribe`, `message-id`, `references`).
  - `collectGmail(userId: string, since: Date, deps?: { gmail?: gmail_v1.Gmail }): Promise<IncomingMessage[]>` — query `in:inbox -from:me after:<unix seconds of since>`, up to 50 messages, `format: 'full'`.
  - `slackToIncoming(m: SlackMessage, channel: { id: string; isIm: boolean }, me: string, team: string): IncomingMessage` — pure; `externalId = <channel>:<ts>`; `threadRef = <channel>:<thread_ts ?? ts>`; `url = https://app.slack.com/client/<team>/<channel>`; `labels: ['bot']` when `bot_id` or `subtype === 'bot_message'`.
  - `collectSlack(userId: string, since: Date, deps?: { fetch?: typeof fetch }): Promise<IncomingMessage[]>` — with the user token: `conversations.list?types=im,mpim` then `conversations.history?oldest=<since>` per conversation (max 20 conversations), plus `search.messages?query=<@U…> after:<YYYY-MM-DD>` for channel mentions.
  - `issueToIncoming(issue: Issue): IncomingMessage` — pure; `provider 'jira'`, `externalId = externalKey ?? id`, `threadRef = externalKey ?? id`, `text = title + '\n\n' + description`.
  - `collectJira(userId: string, since: Date): Promise<IncomingMessage[]>` — `Issue` rows assigned to the user, not archived, status not DONE, `updatedAt ≥ since`.

- [x] **Step 1: Tests** (fixtures for one Gmail `full` message with base64url text part and a quoted reply, one Slack DM, one Slack bot message, one Jira-sourced Issue): `gmailToIncoming` gives the expected `threadRef`, decoded text without `>` lines, and `fromMe` true when `From` equals `myAddress`; `slackToIncoming` gives `externalId 'D1:1735100000.000100'` and `labels ['bot']` for the bot message; `issueToIncoming` gives `externalId 'NW-42'`.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement** the three pure mappers and three collectors (collectors are thin; no unit test beyond the mappers).
- [x] **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: Gmail, Slack and Jira collectors`.

### Task 6: Request classification

**Files:**
- Create: `src/lib/work/classify.ts`
- Test: `src/lib/work/classify.test.ts`

**Interfaces:**
- Consumes: `IncomingMessage`, `RequestCandidate` (Task 4); `redactCodes`.
- Produces: `classifyRequests(msgs: IncomingMessage[], deps?: { generate?: typeof generateObjectSafe; now?: Date }): Promise<RequestCandidate[]>` — batches of 10; zod schema `{ items: { externalId, isRequest, ask, requesterName, dueAt (ISO date or null), kind, jiraKeys } [] }`; message text passed through `redactCodes` and cut to 1500 chars; system prompt says a request is something the recipient is asked to do or answer, and that FYIs, thanks and notices are not requests. Unknown `externalId`s in the answer are dropped; messages the model omitted are returned as `isRequest: false`. `jiraKeys` also filled deterministically by regex `/\b[A-Z][A-Z0-9]+-\d+\b/g` over the text and merged with the model's.

- [x] **Step 1: Tests** with an injected `generate` fake: returns one request for message A and an unknown id; assert the result has A `isRequest: true`, B `isRequest: false`, no unknown id; message text containing `NW-42` yields `jiraKeys` containing `'NW-42'` even if the fake returns `[]`; the prompt the fake receives does not contain `093555` when the message had "verification code 093555".
- [x] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: classify which messages are requests`.

### Task 7: Linking messages to one item

**Files:**
- Create: `src/lib/work/link.ts`
- Test: `src/lib/work/link.test.ts`

**Interfaces:**
- Consumes: `IncomingMessage`, `RequestCandidate`.
- Produces:
  - `interface OpenItemRef { id: string; title: string; ask: string; requesterAddress: string; jiraKey: string | null; threadRefs: string[]; updatedAt: Date }`
  - `linkScore(item: OpenItemRef, msg: IncomingMessage, cand: RequestCandidate): number` — 1.0 if `msg.threadRef` ∈ `item.threadRefs`; 0.95 if `item.jiraKey` ∈ `cand.jiraKeys`; else if `msg.authorAddress === item.requesterAddress` (case-insensitive) or the requester name matches, `0.4 + 0.6 × jaccard(keywords(ask), keywords(item.ask + ' ' + item.title))` when `updatedAt` is within 14 days, else 0. `keywords` = lowercased words ≥ 4 letters minus a small stopword list.
  - `chooseLink(items: OpenItemRef[], msg, cand, deps?: { tieBreak?: (cands: OpenItemRef[], msg) => Promise<string | null> }): Promise<string | null>` — best ≥ 0.9 → its id; best in [0.5, 0.9) → `tieBreak` over the top 3 (default: LLM yes/no via `generateObjectSafe`); else `null` (new item).

- [x] **Step 1: Tests** — same Gmail thread → 1.0; Slack message whose candidate has `jiraKeys ['NW-42']` against an item with `jiraKey 'NW-42'` → 0.95; Priya's Slack DM "can we push the launch to the 9th?" against her email item "Move website launch to Jan 9" from the same address → ≥ 0.5 and `chooseLink` calls `tieBreak`; a message from a different person on another topic → 0 and `chooseLink` returns `null` without calling `tieBreak`.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: link messages about the same request`.

### Task 8: Brief writer with the quote guard

**Files:**
- Create: `src/lib/work/brief.ts`
- Test: `src/lib/work/brief.test.ts`

**Interfaces:**
- Consumes: `BriefDraft`, `Criterion`.
- Produces:
  - `normaliseQuote(s: string): string` — lowercase, collapse whitespace, straighten quotes (’ → ', “ ” → ").
  - `keepQuoted<T extends { sourceQuote: string }>(entries: T[], excerpts: string[]): T[]` — keeps entries whose normalised `sourceQuote` (length ≥ 8) occurs in some normalised excerpt.
  - `writeBrief(sources: { author: string; provider: Provider; sentAt: Date; excerpt: string }[], deps?: { generate?: typeof generateObjectSafe; timeZone?: string }): Promise<BriefDraft>` — zod schema matching `BriefDraft`; prompt: plain text, at most 5 criteria, each criterion a checkable outcome with the shortest exact quote from the sources that supports it; then applies `keepQuoted` to criteria and decisions; strips `**`.
  - `toCriteria(draft: BriefDraft): Criterion[]` — ids `c1…cN`, status `unchecked`.

- [x] **Step 1: Tests** — `keepQuoted` keeps "move the Northwind website launch from Jan 2 to Jan 9" against an excerpt containing it with different spacing and curly quotes, and drops "add a countdown timer" not present in any excerpt; `writeBrief` with a fake generator returning one invented and two quoted criteria returns exactly the two quoted ones; `toCriteria` produces ids `c1, c2`.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: brief writer that keeps only quoted requirements`.

### Task 9: Catch orchestrator, persistence and schedule

**Files:**
- Create: `src/lib/work/catch.ts`, `src/app/api/work/catch/route.ts`
- Modify: `src/lib/inngest/functions.ts` (add `workCatchFanOut` cron `*/10 * * * *` → event `work/catch.requested` per user with a Google, Slack or Jira-sourced connection; `workCatch` handles one user, `concurrency: { limit: 3 }`, `debounce: { key: 'event.data.userId', period: '60s' }`; register both in `inngestFunctions`)
- Test: `src/lib/work/catch.integration.test.ts`

**Interfaces:**
- Consumes: collectors (Task 5), `isAutomatedMessage` (Task 4), `classifyRequests` (Task 6), `chooseLink` (Task 7), `writeBrief`, `toCriteria` (Task 8).
- Produces: `catchRequests(userId: string, deps?: CatchDeps): Promise<{ created: number; merged: number; skipped: number }>` where `CatchDeps = { collectors?: Array<(userId: string, since: Date) => Promise<IncomingMessage[]>>; classify?; link?; brief?; now?: Date }`.
  - For each provider, `since` = `CatchCursor.cursor` (ISO) or now − 3 days; cursor advanced to the newest `sentAt` seen.
  - Skip messages whose `(provider, externalId)` already exists, automated messages, and non-requests.
  - New item: `writeBrief` from its source; status `new`; `jiraKey` = first `jiraKeys` entry; `issueId` set if a local `Issue` has that `externalKey`; events `caught` + `briefed`.
  - Merge: add the source, re-run `writeBrief` over all of the item's sources, replace `ask`/`criteria` (keeping the status of criteria whose text is unchanged), event `merged`.
- `POST /api/work/catch` (Clerk session) runs `catchRequests(userId)` and returns its counts.

- [x] **Step 1: Integration test, "Priya scenario"** with fake collectors and fake LLM deps: Gmail message from `priya@northwind.example` ("Can we move the website launch to Jan 9? … confirm before our 1:30 call"), a Slack DM from Priya mentioning `NW-42`, a Jira-sourced Issue `NW-42` "Make launch date configurable", plus a Google security alert and a newsletter. After `catchRequests`: exactly 1 `WorkItem`, 3 sources (gmail, slack, jira), `jiraKey 'NW-42'`, `skipped ≥ 2`. A second `catchRequests` with the same inputs → `created 0, merged 0`, still 1 item and 3 sources.
- [x] **Step 2: Run** `scripts/test-db.sh` — FAIL. **Step 3: Implement** `catch.ts`, the route and the Inngest functions. **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: catch requests across Gmail, Slack and Jira`.

### Task 10: Work list and brief page

**Files:**
- Create: `src/app/(main)/(pages)/work/page.tsx`, `src/app/(main)/(pages)/work/[id]/page.tsx`, `src/app/(main)/(pages)/work/_actions.ts`, `src/app/(main)/(pages)/work/_components/{work-list.tsx,brief-view.tsx,criteria-list.tsx,sources-chips.tsx,activity.tsx}`
- Modify: sidebar menu in `src/lib/constant.ts` (`menuOptions`: add `{ name: 'Work', Component: <an existing icon component>, href: '/work' }` as the first entry)
- Test: `src/app/(main)/(pages)/work/_actions.integration.test.ts`

**Interfaces:**
- Consumes: models (Task 1), `catchRequests` (Task 9).
- Produces server actions: `listWork(filter: 'open' | 'done')`, `getWork(id)` (404-safe: only the session user's), `dismissWork(id)`, `catchNow()`; all use Clerk `auth()` and scope by `userId`.

- [x] **Step 1: Integration test** — `getWork` for another user's id returns `null`; `listWork('open')` excludes `done`/`dismissed`; `dismissWork` sets `dismissed` and writes a `dismissed` event.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement** actions and pages per spec §6 (copy exactly: empty state "Connect Gmail, Slack or Jira and Commando will collect what people ask you for."; section titles "The ask", "Done when", "Decisions so far", "Work on it", "Close the loop"; button "Catch now"). "Done when" rows show the quote in muted text; after a check, ✓ / ✗ / ? with the evidence line. "Work on it" has: **Open in editor** (copies `Get my Commando brief <id> and work on it` to the clipboard; when the user has no token yet, links to `/settings/editor`), **Check my work** (a textarea for a pasted diff, wired in Task 12) and **Suggest tests** (wired in Task 13).
- [x] **Step 4: Run** tests — PASS. Start the app; with demo data from Task 18 open `/work` and a brief; screenshot both.
- [x] **Step 5: Commit** `work: Work page and brief page`.

## Phase C — Editor and Check

### Task 11: Editor API (`/api/v1`)

**Files:**
- Create: `src/app/api/v1/work/route.ts` (GET list), `src/app/api/v1/work/[id]/route.ts` (GET), `src/app/api/v1/work/[id]/start/route.ts` (POST), `src/lib/work/serialize.ts`
- Test: `src/app/api/v1/v1.integration.test.ts`

**Interfaces:**
- Consumes: `requireUser` (Task 2).
- Produces:
  - `serializeBrief(item: WorkItem & { sources: WorkItemSource[] }): BriefJson` — `{ id, title, ask, requester: { name, address }, dueAt, status, kind, criteria, decisions, sources: [{ provider, author, sentAt, excerpt, url }], jiraKey, repoFullName, branch, prUrl, briefText }`, where `briefText` is a plain-text block an AI can read directly (title, ask, "Done when" numbered with quotes, decisions, requester).
  - `GET /api/v1/work` → `{ items: [{ id, title, requester, dueAt, status, done: number, total: number }] }` (open items only).
  - `GET /api/v1/work/:id` → `BriefJson`; 404 when not the token user's.
  - `POST /api/v1/work/:id/start` body `{ branch?: string; repoFullName?: string }` → status `in_progress`, stores branch/repo, event `started`; returns `BriefJson`.

- [x] **Step 1: Integration tests** — no header → 401; revoked token → 401; user B's token on user A's item → 404 on GET and on start (and A's item unchanged); A's token → 200 with `briefText` containing "Done when" and each criterion text; start sets `status 'in_progress'` and `branch`.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: token-authenticated editor API for briefs`.

### Task 12: Check engine with the evidence guard

**Files:**
- Create: `src/lib/work/check.ts`, `src/app/api/v1/work/[id]/check/route.ts`
- Modify: `src/app/(main)/(pages)/work/_actions.ts` (`checkWorkAction(id, evidence)` for pasting a diff in the UI)
- Test: `src/lib/work/check.test.ts`, extend `src/app/api/v1/v1.integration.test.ts`

**Interfaces:**
- Consumes: `Criterion`, `CheckEvidence`, `CheckResult`.
- Produces:
  - `prepareEvidence(e: CheckEvidence, limit = 200_000): { diff: string; testOutput: string; notes: string; truncated: boolean }` — drops `Binary files … differ` hunks (keeps the file line), truncates per file so every `diff --git` header survives, sets `truncated`.
  - `enforceEvidence(result: CheckResult, prepared: ReturnType<typeof prepareEvidence>): CheckResult` — any `met` whose normalised `evidence` (≥ 6 chars) is not found in `diff + testOutput` becomes `unclear` with explanation "No matching change found in what was checked."
  - `checkWork(criteria: Criterion[], evidence: CheckEvidence, deps?: { generate?: typeof generateObjectSafe }): Promise<CheckResult>` — prompt gives the criteria (id, text, quote) and the prepared evidence; asks per criterion for `met | unmet | unclear`, an `evidence` snippet copied from the diff/test output, and one plain sentence; then `enforceEvidence`; `summary` like "2 of 3 done. Still missing: the banner still says Jan 2."
  - `POST /api/v1/work/:id/check` body `CheckEvidence` → saves statuses/evidence into `criteria`, `lastCheckedAt`, status `checking` (or `in_progress` again if any unmet), event `checked` with the summary; returns `CheckResult`.

- [x] **Step 1: Unit tests** — a 300,000-char diff with two files → `truncated: true` and both `diff --git` headers present; a binary hunk is removed; `enforceEvidence` downgrades a `met` whose evidence string is absent and keeps a `met` whose evidence appears with different whitespace; `checkWork` with a fake generator returns the guarded result and a summary naming the count.
- [x] **Step 2: Integration** — POST check updates the stored criteria; user B gets 404.
- [x] **Step 3: Run** — FAIL. **Step 4: Implement.** **Step 5: Run** — PASS.
- [x] **Step 6: Commit** `work: check work against the brief, ticks need evidence`.

### Task 13: Suggested tests

**Files:**
- Create: `src/lib/work/tests.ts`, `src/app/api/v1/work/[id]/tests/route.ts`
- Modify: `src/app/(main)/(pages)/work/_actions.ts` (`suggestTestsAction(id, language?)`, shown in the brief page's "Work on it" section)
- Test: `src/lib/work/tests.test.ts`

**Interfaces:**
- Produces: `suggestTests(item: { title: string; criteria: Criterion[] }, language: string, deps?): Promise<{ criterionId: string; testName: string; code: string }[]>` — one test per criterion, names `it('<criterion text, shortened>')`; `POST /api/v1/work/:id/tests` body `{ language?: string }` (default `'typescript'`) → the array; event `tests_suggested`.

- [x] **Step 1: Test** with a fake generator: one entry per criterion id, unknown ids dropped, missing ones absent (no padding).
- [x] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: suggest tests from the Done-when points`.

### Task 14: MCP server as a thin client

**Files:**
- Create: `mcp-server/src/api.ts`, `mcp-server/src/git.ts`, `mcp-server/src/tools/work.ts`, `mcp-server/src/git.test.ts`
- Modify: `mcp-server/src/index.ts` (register `work` tools always; register the legacy DB tools only when `process.env.COMMANDO_LEGACY_DB === '1'`), `mcp-server/package.json` (`"bin": { "commando-ai-mcp": "dist/index.js" }`), `mcp-server/README.md`, `vitest.config.ts` (`include` adds `'mcp-server/src/**/*.test.ts'`)

**Interfaces:**
- Consumes: `/api/v1` routes (Tasks 11–13, 17).
- Produces:
  - `api(path: string, init?: RequestInit): Promise<unknown>` — prefixes `COMMANDO_URL`, sends `Authorization: Bearer ${COMMANDO_TOKEN}`, throws `Error('Commando: <status> <error>')` on non-2xx; when either env var is missing the tool result says "Set COMMANDO_URL and COMMANDO_TOKEN (Commando → Settings → Connect your editor)."
  - `collectDiff(cwd: string, base?: string): Promise<{ diff: string; base: string }>` — base defaults to the merge-base with `origin/HEAD` (fallback `HEAD~1`); includes uncommitted changes (`git diff <base>` against the working tree).
  - `runTests(cwd: string, command: string, timeoutMs = 180_000): Promise<string>` — last 20,000 chars of combined output plus the exit code line.
  - Tools: `list_my_work`, `get_brief { id }` (returns `briefText`), `start_work { id, branch? }` (if `branch` given and the repo has no such branch, creates it with `git switch -c`), `suggest_tests { id, language? }`, `check_my_work { id, base?, testCommand? }`, `close_the_loop { id, confirm?, steps? }` (Task 17).
- [x] **Step 1: Tests** (`git.test.ts`, temp git repo via `node:child_process` in `os.tmpdir()`): `collectDiff` returns a diff containing an uncommitted change; `runTests(cwd, 'node -e "process.exit(1)"')` output ends with `exit code 1`.
- [x] **Step 2: Run** `npm test -- mcp-server/src/git.test.ts` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS; `cd mcp-server && npm run build`.
- [x] **Step 5: Manual check** — VS Code (Copilot agent mode) with the config from Task 3 (`localPath` variant): ask "list my work", "get the brief for <id>", "check my work" in a repo with a change; record the outputs in the commit message.
- [x] **Step 6: Commit** `work: MCP tools for briefs over the token API`.

## Phase D — Close the loop

### Task 15: Jira transition and comment

**Files:**
- Modify: `src/lib/sources/jira/client.ts` (add methods), `src/lib/sources/jira/jira.test.ts` (tests)

**Interfaces:**
- Produces on `JiraClient`:
  - `transitions(issueKey: string): Promise<{ id: string; name: string; to: string }[]>` — `GET /rest/api/{2|3}/issue/{key}/transitions`.
  - `transitionTo(issueKey: string, targetStatus: string): Promise<boolean>` — picks the transition whose `to` (status name) equals `targetStatus` case-insensitively; `POST …/transitions` with `{ transition: { id } }`; returns `false` when none matches.
  - `addComment(issueKey: string, text: string): Promise<void>` — server: `{ body: text }`; cloud: ADF `{ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }`.
- [x] **Step 1: Tests** with the existing fetch-mock style in `jira.test.ts`: `transitionTo('NW-42', 'In Review')` posts the matching id; returns `false` with no match; `addComment` sends ADF for cloud and a string for server.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: Jira transition and comment`.

### Task 16: Senders — GitHub PR, Gmail thread reply, Slack thread reply

**Files:**
- Create: `src/lib/work/send/github.ts`, `src/lib/work/send/gmail.ts`, `src/lib/work/send/slack.ts`
- Modify: `src/lib/workflow/live-steps.ts` (export the existing `githubTokenFor(userId)`; no behaviour change)
- Test: `src/lib/work/send/send.test.ts`

**Interfaces:**
- Produces:
  - `prBody(item: BriefJson): string` — "Requested by <name>", the ask, a "Done when" list with `[x]`/`[ ]` from criteria status, "Sources:" with links; plain markdown allowed here (GitHub renders it).
  - `openPullRequest(userId: string, p: { repoFullName: string; head: string; base?: string; title: string; body: string }, deps?): Promise<{ url: string; number: number }>` — Octokit `pulls.create`; `base` defaults to the repo's default branch.
  - `buildReplyMime(p: { to: string; from: string; subject: string; body: string; inReplyTo: string; references?: string }): string` — base64url RFC 822 with `In-Reply-To`, `References`, `Subject: Re: <subject>` (no double "Re:"), UTF-8 encoded-word subject when non-ASCII.
  - `replyInGmailThread(userId: string, p: { threadId: string; to: string; subject: string; body: string; inReplyTo: string; references?: string }, deps?): Promise<{ id: string }>` — `users.messages.send` with `threadId`.
  - `replyInSlackThread(userId: string, p: { channel: string; threadTs: string; text: string }, deps?): Promise<{ ts: string }>` — `chat.postMessage` with the **user** token (`authedUserToken`) so the reply is from the person; throws `Error('Slack: <error>')` when `ok` is false.
- [x] **Step 1: Tests** — `buildReplyMime` decodes to headers containing `In-Reply-To: <abc@x>` and `Subject: Re: Can we move…`, and `subject 'Re: Hello'` stays `Re: Hello`; `prBody` shows `[x]` for met and `[ ]` otherwise; `replyInSlackThread` with a fake fetch returning `{ ok: false, error: 'token_revoked' }` rejects with `Slack: token_revoked`.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: senders for PR, Gmail reply and Slack reply`.

### Task 17: Close-the-loop orchestrator, API and panel

**Files:**
- Create: `src/lib/work/close.ts`, `src/app/api/v1/work/[id]/close/route.ts`, `src/app/(main)/(pages)/work/_components/close-panel.tsx`
- Modify: `src/app/(main)/(pages)/work/_actions.ts` (`draftCloseAction(id)`, `sendCloseAction(id, choices)`), `mcp-server/src/tools/work.ts` (`close_the_loop`)
- Test: `src/lib/work/close.integration.test.ts`

**Interfaces:**
- Consumes: Tasks 15–16; `withStatusChangeContext`.
- Produces:
  - `type StepDraft<T> = { ready: true; draft: T } | { ready: false; reason: string }`
  - `draftClose(userId: string, itemId: string, deps?): Promise<{ pr: StepDraft<{ repoFullName: string; head: string; title: string; body: string }>; jira: StepDraft<{ key: string; toStatus: 'In Review'; comment: string }>; reply: StepDraft<{ provider: 'gmail' | 'slack'; to: string; body: string; threadRef: string }> }>` — reasons: "No repository or branch on this item", "Jira is not connected for this ticket" / "Jira write-back is off for this connection", "No message to reply to". The reply goes to the most recent non-Jira source from the requester; body drafted by the LLM in plain text, ≤ 80 words, mentions the PR link placeholder `{PR_LINK}`.
  - `sendClose(userId: string, itemId: string, choices: { confirm: true; pr?: boolean; jira?: boolean; reply?: boolean; prTitle?: string; prBody?: string; replyBody?: string }, deps?): Promise<{ pr?: { ok: boolean; url?: string; error?: string }; jira?: { ok: boolean; error?: string }; reply?: { ok: boolean; error?: string } }>` — rejects with `Error('confirm must be true')` without it; runs PR first, substitutes `{PR_LINK}` (or removes the sentence when no PR), then Jira (transition + comment with the PR link; local `Issue` → `IN_REVIEW` inside `withStatusChangeContext({ source: 'APP' })`), then reply; every step independent (`try/catch` per step); events `pr_opened` / `jira_moved` / `replied` for successes; item status `done` when every chosen step succeeded.
  - `POST /api/v1/work/:id/close` — body `{ confirm?: boolean, … }`; without `confirm: true` returns the drafts; with it returns the results.
  - MCP `close_the_loop { id, confirm?, steps? }` — without confirm shows drafts and the sentence "Nothing has been sent. Call again with confirm: true to send."
- [x] **Step 1: Integration tests** with fake senders: `sendClose` without `confirm` rejects and calls no sender; drafts give `jira.ready false` with the write-back reason when `writeBack` is off; with confirm and a failing Slack sender, PR and Jira still succeed, `reply.ok false`, item status stays not `done`, events contain `pr_opened` and `jira_moved` only; the reply body contains the real PR URL instead of `{PR_LINK}`.
- [x] **Step 2: Run** — FAIL. **Step 3: Implement** orchestrator, route, server actions, panel (three toggles, editable drafts, a single "Send" button labelled "Send" that asks "Send these now? This posts to GitHub, Jira and <provider>." before calling `sendCloseAction`), and the MCP tool.
- [x] **Step 4: Run** — PASS.
- [x] **Step 5: Commit** `work: close the loop on confirm`.

## Phase E — Demo data, docs, full verification

### Task 18: Demo scenario, guide and final checks

**Files:**
- Create: `scripts/work-demo.ts` (seeds the Priya scenario for the signed-in user: places a demo email via `users.messages.insert` (nothing sent; made-up sender on a `.example` domain), creates a demo Jira-sourced `Issue` `NW-42` in a demo project, and prints instructions to post the Slack DM from a second test Slack account), `scripts/work-demo-clean.ts` (removes exactly what the demo created, by saved ids in `.local/work-demo.json`), `docs/REQUEST_TO_DONE.md` (what it does, setup: Slack scopes and reconnect, editor setup, the five steps, product rules, troubleshooting)
- Test: none new; full suite.

- [x] **Step 1:** `npm test` — all unit tests pass.
- [x] **Step 2:** `scripts/test-db.sh` — all integration tests pass (including the new files in its list).
- [x] **Step 3:** `npx tsc --noEmit -p .` clean; `npx eslint` on changed files: 0 errors.
- [ ] **Step 4:** End-to-end by hand: run `scripts/work-demo.ts`; post the Slack DM; press **Catch now** → one brief with 3 sources and quoted "Done when" points; in VS Code `get_brief`, make a change that meets 2 of 3 points, `check_my_work` → 2 ✓ 1 ✗ with evidence; fix; re-check → 3 ✓; `close_the_loop` (draft) → shows drafts; `close_the_loop confirm: true` against a **test repository and test Jira project** → PR opened, ticket In Review with comment, reply in Priya's thread. Screenshot each step into `docs/request-to-done/`.
- [ ] **Step 5:** `scripts/work-demo-clean.ts`.
- [x] **Step 6: Commit** `work: demo scenario, guide and verification`.
