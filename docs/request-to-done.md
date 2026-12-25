# Request → Done, step by step

**From "can you…?" to "done, here's proof", in one place.**

Closer collects real requests sent to you across Gmail, Slack, and Jira, merges messages about the same piece of work into one brief, serves that brief to your editor's AI over MCP, checks your diff and test output against every quoted "Done when" point, and closes the loop (GitHub PR, Jira transition + comment, threaded reply) only after you confirm.

---

## The five steps

1. **Catch** — Reads Gmail, Slack, and Jira (every 10 minutes via Inngest, or on demand with **Catch now** on `/work`). Drops automated alerts, verification codes, newsletters, receipts, calendar invites, bots, and your own messages. Merges related messages into one work item.
2. **Brief** — Writes a plain-text brief (`/work/[id]`) with **The ask**, **Done when** criteria, **Decisions so far**, and clickable source chips. Every "Done when" point quotes the requester's verbatim words.
3. **Do** — Serves the brief over MCP (`list_my_work`, `get_brief`, `start_work`, `suggest_tests`) to VS Code, Cursor, or Claude Code using a personal access token.
4. **Check** — `check_my_work` (or pasting a diff on the brief page) checks each "Done when" point against your diff and test output. A criterion is marked `met` (✓) only when matching evidence appears in the diff or test output; otherwise it is downgraded to `unclear` (?).
5. **Close the loop** — Drafts the GitHub PR, Jira transition (`In Review` + comment with PR link), and a threaded Gmail or Slack reply. Nothing is sent until you confirm (`confirm: true` via MCP or the **Send** confirmation in the UI).

---

## Non-negotiable product rules

- **Nothing is sent without confirmation.** Drafts are always shown first; sending requires explicit `confirm: true`.
- **No invented requirements.** Every "Done when" criterion and decision is kept only if its `sourceQuote` appears verbatim (case-insensitive, whitespace-normalised) in one of the item's source excerpts.
- **No unearned ticks.** A criterion stays `met` only if its `evidence` snippet appears in the submitted diff or test output; otherwise it becomes `unclear`.
- **Automated mail is not work.** Sign-in alerts, verification codes, newsletters, receipts, calendar invites, Slack bots, and self-sent messages are filtered out, and verification codes are redacted to `[code]`.
- **Per-user access only.** Personal access tokens (`cmd_…`) are hashed with SHA-256 at rest, shown once, and revocable. Every `/api/v1` endpoint is scoped to the token's owner; another user's item id returns `404`.
- **Plain language.** Briefs, check summaries, and replies are plain text without markdown asterisks (`**`).

---

## Setup

### 1. Connections (Gmail, Slack, Jira, GitHub)
Connect your accounts on `/connections`. Connect Jira under **Connections → Jira** (`/connections/jira`) and switch on **Update tickets when work is sent** if you want Closer to transition Jira tickets to In Review).

### 2. Slack OAuth scopes (required for reading DMs and mentions)
To catch Slack requests, your Slack app must include these **User Token Scopes** in the Slack developer console:

```
channels:history
groups:history
im:history
mpim:history
search:read
```

Ensure `NEXT_PUBLIC_SLACK_REDIRECT` includes these in `user_scope=…`, then **reconnect Slack** on `/connections` so your stored `authedUserToken` has the updated scopes.

### 3. Connect your editor (MCP)
1. Open **Settings → Connect your editor** (`/settings/editor`).
2. Click **Create token** and copy the generated snippet for:
   - **VS Code** (`.vscode/mcp.json`)
   - **Cursor** (`~/.cursor/mcp.json`)
   - **Claude Code** (`claude mcp add commando …`)
3. In local development, build `mcp-server` first (`cd mcp-server && npm install && npm run build`) and enable the local server path option on `/settings/editor`.

---

## Running the demo scenario

1. Seed the Priya scenario (inserts a demo email into Gmail via `users.messages.insert` without sending mail, and creates a local Jira-sourced Issue `NW-42`):
   ```bash
   export PATH=/opt/homebrew/opt/node@22/bin:$PATH
   npx tsx --env-file=.env.local scripts/work-demo.ts
   ```
2. From a second test Slack account, DM yourself:
   > Quick follow-up on NW-42: please make sure the homepage banner says Jan 9 too.
3. Open `https://localhost:3000/work` and click **Catch now**.
4. Work on the brief in your editor via MCP (`list_my_work`, `get_brief`, `check_my_work`, `close_the_loop`). Use a **test repository and test Jira project** when testing real sends.
5. Clean up all demo data when finished:
   ```bash
   npx tsx --env-file=.env.local scripts/work-demo-clean.ts
   ```

---

## Troubleshooting

- **MCP returns `Set COMMANDO_URL and COMMANDO_TOKEN`**: Make sure both environment variables are present in your `.vscode/mcp.json` or `~/.cursor/mcp.json` `env` block and restart the MCP server.
- **MCP returns `401 Invalid or missing token`**: The token may have been revoked or mistyped. Create a new token on `/settings/editor`.
- **Self-signed cert error against `https://localhost:3000`**: In local development only, add `"NODE_TLS_REJECT_UNAUTHORIZED": "0"` to the MCP server `env` block.
- **Slack messages not caught**: Confirm the Slack app has the 5 user history/search scopes above and reconnect Slack on `/connections`.
- **Jira step says "Jira write-back is off for this connection"**: Open **Connections → Jira**, choose the connection and switch on write-back before closing the loop.
- **Huge diff truncated during Check**: Diffs over 200,000 characters are truncated per file while preserving every `diff --git` header (`truncated: true`). Any criterion whose evidence was cut is marked `unclear` rather than falsely ticked.
