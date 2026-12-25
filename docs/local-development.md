# Local development

Run Closer on your machine against a local PostgreSQL that never touches a shared database.

## 1. Requirements

- **Node.js 22.** Node 26 breaks a dependency. With Homebrew: `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`.
- A **Clerk** application (development keys are fine).
- At least one **AI provider key**: Groq, OpenRouter, Gemini or OpenAI.
- OAuth apps for the sources you want to catch from and send to: **Google** (Gmail), **Slack** (with the user scopes in [Environment variables](environment-variables.md#connections)) and **GitHub**. Jira needs no app: you add a site URL and API token in Closer.
- Use **test accounts, a test repository and a test Jira project** while you try sends.

## 2. Install and configure

```bash
npm install
cp .env.example .env.local
chmod 600 .env.local
```

For the local database:

```env
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54330/postgres?sslmode=disable&connection_limit=5&pgbouncer=true"
NEXT_PUBLIC_URL="https://localhost:3000"
```

## 3. Database and app

```bash
scripts/dev-db.sh          # terminal 1: PGlite on :54330, data in .local/pgdata
npx prisma db push         # once, on a fresh database
npm run dev:https          # terminal 2: https://localhost:3000
```

HTTPS matters: Google and Slack only redirect back to `https` URLs.

## 4. Connect and catch

1. **Connections:** connect Google, Slack and GitHub. Under **Jira**, add the site (for example `https://your-site.atlassian.net`), project key, your email and an [API token](https://id.atlassian.com/manage-profile/security/api-tokens); switch on **Update tickets when work is sent** if you want Closer to move tickets.
2. **Work → Catch now.**
3. **Settings → Connect your editor:** build the MCP server once, then create a token and copy the snippet. See [Editor setup](editor-setup.md).

```bash
cd mcp-server && npm install && npm run build && cd ..
```

## 5. Background jobs (optional)

**Catch now** works without them. To run the 10-minute catch and the 15-minute Jira sync locally:

```bash
npx inngest-cli@latest dev -u https://localhost:3000/api/inngest
```

## 6. Demo data (optional)

The "Priya" scenario from the film: a demo email inserted into your own Gmail (nothing is sent over SMTP) and a Jira-sourced issue assigned to you.

```bash
npx tsx --env-file=.env.local scripts/work-demo.ts
npx tsx --env-file=.env.local scripts/work-demo-clean.ts   # removes exactly what it created
```

Then DM yourself from a second Slack account: *"Quick follow-up on NW-42: please make sure the homepage banner says Jan 9 too."* and press **Catch now**.

## 7. Checks

```bash
npm test                   # unit tests
scripts/test-db.sh         # integration tests on a throwaway in-memory PGlite
npx tsc --noEmit           # type check
npm run lint
npm run build
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| Crypto or `buffer-equal-constant-time` errors | Use Node 22, not 26. |
| Slack messages are never caught | The Slack app lacks the user scopes (`im:history` and others), or Slack was connected before they were added. Reconnect Slack. |
| The MCP server can't reach `https://localhost:3000` | Local certificates are self-signed: add `"NODE_TLS_REJECT_UNAUTHORIZED": "0"` to the MCP `env` block, in development only. |
| "Jira write-back is off for this connection" | Connections → Jira → your connection → switch on write-back. |
