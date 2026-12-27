# Local development

Run Closer on your machine against a local PostgreSQL that never touches a shared database.

## 1. Requirements

- **Node.js 22.** Node 26 breaks a dependency. With Homebrew: `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`.
- A **Clerk** application (development keys are fine).
- Optional: an **AI provider key** (Groq, OpenRouter, Gemini or OpenAI) for "Why this plan?". Everything else works without one.

## 2. Install and configure

```bash
npm install
cp .env.example .env.local
chmod 600 .env.local
```

Add your Clerk keys. The defaults point at the local database:

```env
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54330/postgres?sslmode=disable&connection_limit=5&pgbouncer=true"
NEXT_PUBLIC_URL="http://localhost:3000"
```

## 3. Database and app

```bash
scripts/dev-db.sh          # terminal 1: PGlite on :54330, data in .local/pgdata
npx prisma db push         # once, on a fresh database
npm run dev                # terminal 2: http://localhost:3000
```

## 4. Your first project

1. Sign up. You land on **Projects**.
2. **Import from Jira → Try with Apache Kafka** fills in a public project that needs no sign-in. Press **Check connection**.
3. Choose **Replay a past release** (for example 3.6), set an average hourly cost and, optionally, a budget, then import.
4. Open the project. You land on **Manager → Home**, which shows the headline and what needs you. Open **Plan** to run a check, inspect any number's receipt, compare plans with full objections, approve, and undo. Use the **View as** menu in the top bar to switch to Developer, QA, Finance, Sales, or Executive.
5. In `next dev`, visit `/dev/project-pages-preview` to review all Manager Home states without signing in (returns 404 outside `next dev`).

For your own team, choose Jira Cloud (email and API token) or Server (personal access token) and **Keep in sync**.

### From the command line

```bash
# Jira, into the local database only
npx tsx --env-file=.env.local scripts/import-jira.ts --url https://issues.apache.org/jira --project KAFKA --mode replay --current 3.6.0 --owner <your-clerk-user-id>

# A GitHub repository's milestones instead of Jira
GITHUB_TOKEN=$(gh auth token) npx tsx --env-file=.env.local scripts/import-github-demo.ts \
  --repo org/repo --from v1.0.0 --current v1.4.0 --owner <your-clerk-user-id> --name "My release"

# Seed, reset or verify the agent chain on a demo project
npx tsx --env-file=.env.local scripts/network-demo.ts [--reset | --verify-3x]

# Rerun the calibration backtest (writes docs/forecast-calibration.md)
GITHUB_TOKEN=$(gh auth token) npx tsx scripts/backtest-github.ts
```

## 5. Background jobs (optional)

Imports, checks and approvals work without them. To run the 15-minute Jira sync, the daily forecast refresh and the agent heartbeat locally:

```bash
npx inngest-cli@latest dev -u http://localhost:3000/api/inngest
```

## 6. Checks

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
| "Not yet calibrated" on the forecast | Expected until the project has two or more finished sprints. |
| Jira import stops with 429 | Jira is rate limiting; the client retries with `Retry-After`. Narrow the JQL filter for very large projects. |
| Approving a scope cut doesn't move tickets in Jira | Write-back is off for this connection, or the token lacks edit rights. |
