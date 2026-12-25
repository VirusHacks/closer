> **Design history.** Written while Closer was still part of Commando AI, so it uses the Commando name and paths that have since moved (Jira now connects at `/connections/jira`). Kept as the record of how Request → Done was designed and built.

# Request → Done — design

Date: 2026-12-25 · Status: approved direction, ready to plan · Branch base: `build/agent-network`

## 1. Why

Work arrives as messages: a client email, a manager's Slack ping, a Jira ticket, a line in a meeting. One request is usually spread over several of them. A person's day goes to:

1. working out what is being asked, by whom, by when;
2. gathering the context from four places;
3. doing the work;
4. reporting back everywhere (reply, update Jira, tell the team).

Steps 1, 2 and 4 are "work about work". AI coding tools only help with step 3, and they help blind: they know the code, not **why** it is changing or **who** asked.

**Commando turns requests into finished, checked work.** One line: *from "can you…?" to "done, here's proof", in one place.* For engineers it elevates vibe coding: the AI writes the code; Commando makes sure it is the code that was asked for.

Audience: any individual employee (engineer first, the same loop works for anyone whose work is a doc, a reply or a sheet). Standalone: a person needs no team project to use it.

## 2. The loop

| Step | What the person sees | What Commando does |
|---|---|---|
| **Catch** | New items appear on the **Work** page | Reads Gmail, Slack and Jira; keeps real requests, drops notices; merges messages about the same piece of work into one item |
| **Brief** | One page per item: the ask, who, due, decisions, **Done when** checklist, sources | Writes the brief from the source messages only; every "Done when" point quotes the requester's words |
| **Do** | Engineers: the brief is in their editor's AI (VS Code, Cursor, Claude Code) | Serves the brief over MCP with a personal token; suggests tests from the "Done when" points |
| **Check** | Ticks next to each "Done when" point, with the evidence | Compares the person's change (diff, test output, notes) to the checklist; a tick needs evidence |
| **Close the loop** | One button; drafts shown first | Opens the GitHub PR, moves the Jira ticket to In Review with a comment, replies to the requester **in the thread they wrote in** — sends only after the person confirms |

## 3. Product rules (non-negotiable)

1. **Nothing is sent without the person's confirmation.** Replies, Slack posts and Jira moves are drafted, shown, then sent on an explicit confirm (UI button, or an MCP call with `confirm: true` after a draft call).
2. **No invented requirements.** A "Done when" point is kept only if its `sourceQuote` appears verbatim (whitespace-normalised, case-insensitive) in one of the item's source excerpts.
3. **No unearned ticks.** A criterion is `met` only if its `evidence` string appears in the submitted diff or test output; otherwise it is downgraded to `unclear`.
4. **Automated mail is not work.** Security/sign-in alerts, verification codes, newsletters, receipts, calendar notifications and the person's own sent mail never become items; codes are never copied anywhere.
5. **Per-user access only.** The editor connection uses a personal access token (hashed at rest, shown once, revocable). Every API read is scoped to the token's user; another user's item id returns 404.
6. **Plain language.** Briefs, check results and replies are plain text (no markdown asterisks), short, in the person's time zone.

## 4. Data model (new Prisma models)

```
WorkItem          one piece of work (the "brief")
  id, userId(clerkId), title, ask (text), requesterName, requesterAddress,
  kind: code|doc|reply|other, status: new|in_progress|checking|done|dismissed,
  dueAt?, criteria Json  [{id, text, sourceQuote, status: unchecked|met|unmet|unclear, evidence?, explanation?}],
  decisions Json [{text, sourceQuote}],
  repoFullName?, branch?, prUrl?, jiraKey?, issueId?,
  lastCheckedAt?, createdAt, updatedAt
  @@index([userId, status])

WorkItemSource    a message that belongs to an item
  id, workItemId, provider: gmail|slack|jira, externalId, threadRef,
  author, authorAddress, sentAt, excerpt (≤1200 chars), url?
  @@unique([provider, externalId])

WorkItemEvent     activity log on the brief page
  id, workItemId, type: caught|merged|briefed|started|checked|tests_suggested|pr_opened|jira_moved|replied|dismissed,
  detail Json, createdAt

PersonalAccessToken
  id, userId, name, prefix (first 12 chars, for display), tokenHash (sha256 hex, unique),
  lastUsedAt?, revokedAt?, createdAt

CatchCursor       where each collector stopped, per user and provider
  userId, provider, cursor (string), updatedAt   @@id([userId, provider])
```

## 5. Architecture

```
src/lib/work/
  types.ts          IncomingMessage, BriefDraft, Criterion, CheckEvidence, CheckResult
  collect/gmail.ts  collectGmail(userId, since)  -> IncomingMessage[]
  collect/slack.ts  collectSlack(userId, since)  -> IncomingMessage[]
  collect/jira.ts   collectJira(userId)          -> IncomingMessage[]
  noise.ts          isAutomatedMessage(m) (rules)          [pure]
  classify.ts       classifyRequests(msgs) -> RequestCandidate[]   (LLM, batched)
  link.ts           linkScore(item, msg), linkCandidate(...)       [pure + LLM tie-break]
  brief.ts          writeBrief(sources) -> BriefDraft; keepQuotedCriteria(draft, sources) [pure guard]
  catch.ts          catchRequests(userId) orchestrates collect→noise→classify→link→brief→persist
  check.ts          checkWork(item, evidence) -> CheckResult; enforceEvidence(result, evidence) [pure guard]
  tests.ts          suggestTests(item, language) -> string
  close.ts          draftClose(item) -> CloseDraft; sendClose(userId, itemId, choices) -> CloseResult
src/lib/pat.ts      createToken, verifyToken (sha256), revokeToken
src/app/api/v1/...  token-authenticated REST for the editor (public in Clerk middleware; own auth)
src/app/(main)/(pages)/work/...           Work list + brief page
src/app/(main)/(pages)/settings/editor/... Connect your editor (tokens + config snippets)
mcp-server/         becomes a thin client of /api/v1 (COMMANDO_URL + COMMANDO_TOKEN)
```

Existing pieces reused: `src/lib/workflow/live-steps.ts` (Google auth, `gmailRead`, `decodeEntities`), `src/lib/sources/jira/client.ts` (`JiraClient`), `src/lib/integrations/jira/sync.ts` (`clientForConnection`), `src/lib/github-helpers.ts` (token refresh), `src/lib/llm` (`generateTextSafe`, `generateObjectSafe`), `src/lib/crypto/secret-box.ts`, Inngest (`src/lib/inngest/functions.ts`).

## 6. Screens

**Work** (`/work`, new sidebar item, first in the list): rows of briefs — title, requester, source icons (Gmail/Slack/Jira), due, status chip, "Done when" progress (2/3). Filters: Open · Done. Button **Catch now**. Empty state: "Connect Gmail, Slack or Jira and Commando will collect what people ask you for."

**Brief** (`/work/[id]`):
- Header: title, requester, due, status, sources as chips (click → original message).
- **The ask** (2–3 sentences).
- **Done when** checklist: each point with the requester's quote in grey; after a check, a tick / cross / question mark and one line of evidence.
- **Decisions so far.**
- **Work on it**: *Open in editor* (copies `Get my Commando brief <id> and work on it` and shows the editor setup if no token yet), *Check my work* (paste a diff; linking a PR is later), *Suggest tests*.
- **Close the loop** panel: three toggles (Open PR · Move Jira to In Review · Reply to requester) each with its draft text editable, and **Send** (confirm).
- Activity log.

**Connect your editor** (`/settings/editor`): create token (shown once), list/revoke tokens, copy-paste config for VS Code (`.vscode/mcp.json`), Cursor (`~/.cursor/mcp.json`), Claude Code (`claude mcp add commando …`).

## 7. Editor (MCP) tools

`list_my_work` · `get_brief(id)` · `start_work(id, branch?)` · `suggest_tests(id, language?)` · `check_my_work(id, base?, testCommand?)` (the MCP server runs `git diff <base>...HEAD` and, if given, the test command, in the workspace, then posts evidence) · `close_the_loop(id, confirm?)` (without confirm: returns drafts; with confirm: sends the chosen steps).

Legacy DB-direct tools stay available only when `COMMANDO_LEGACY_DB=1`.

## 8. Out of scope (later)

Meeting transcripts as a source; Microsoft Teams/Outlook; non-code "Do" surfaces (docs/sheets); auto-merge of PRs; team views of briefs.

## 9. Success

A person with Gmail + Slack + Jira + GitHub connected can: see Priya's email, her Slack follow-up and the Jira ticket as **one** brief with three quoted "Done when" points; open it in VS Code via MCP; have Commando flag the one unmet point; fix it; see three ticks; and with one confirm get a PR, a Jira ticket in review with the PR link, and a threaded reply to Priya.

## 10. Film (Part 3, after the build)

~90 s: Priya's email + Slack + Jira light up → one brief → VS Code: the AI codes from the brief → Commando's check catches the missed banner → fixed, three ticks → one confirm: PR, Jira, reply. Line: *"Your AI writes the code. Commando makes sure it's the right code."*
