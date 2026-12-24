# Local development

This guide covers running Commando locally against a durable PGlite Postgres database without touching any shared or production database.

## 1. Prerequisites

- **Node.js 22** (required; Node 26 breaks `buffer-equal-constant-time`):
  ```bash
  export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
  node -v   # v22.x
  ```
- Dependencies installed:
  ```bash
  npm install
  ```

## 2. Environment variables

Copy `.env.example` to `.env.local` (`chmod 600 .env.local`) and fill in your Clerk dev keys and any AI provider keys you want to use (the Agent Network works with no AI key at all).

Make sure `DATABASE_URL` points to the local PGlite server:
```env
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54330/postgres?sslmode=disable&connection_limit=5&pgbouncer=true"
NEXT_PUBLIC_URL="http://localhost:3010"
```

## 3. Start the local database

In terminal 1:
```bash
scripts/dev-db.sh
```
This starts PGlite on port `54330` with persistent storage in `.local/pgdata` (gitignored).

If you are setting up a fresh database for the first time, apply the Prisma migrations:
```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" npx prisma migrate deploy
```
(Or `npx prisma db push` if starting from an empty database.)

To load the demo replay data into a fresh database:
```bash
GITHUB_TOKEN=$(gh auth token) PATH="/opt/homebrew/opt/node@22/bin:$PATH" \
  npx tsx scripts/import-github-demo.ts --owner <your-clerk-id> --name "Web app relaunch" --internal
```

## 4. Start the Next.js dev server

In terminal 2:
```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" NEXT_TELEMETRY_DISABLED=1 \
  node node_modules/.bin/next dev -p 3010
```
Open `http://localhost:3010`.

## 5. Background jobs (Inngest — optional)

Manual network checks and approvals fall back to direct execution when Inngest is not running, so you do not need the Inngest dev server for local development or demos.

To test scheduled or event-driven Inngest functions locally, run in terminal 3:
```bash
PATH="/opt/homebrew/opt/node@22/bin:$PATH" \
  npx inngest-cli@latest dev -u http://localhost:3010/api/inngest
```

## 6. Tests

- Unit tests:
  ```bash
  PATH="/opt/homebrew/opt/node@22/bin:$PATH" npm test
  ```
- Database integration tests (uses an ephemeral in-memory PGlite instance; never touches `.local/pgdata` or any remote DB):
  ```bash
  PATH="/opt/homebrew/opt/node@22/bin:$PATH" scripts/test-db.sh
  ```
- Build & lint:
  ```bash
  PATH="/opt/homebrew/opt/node@22/bin:$PATH" npm run lint
  PATH="/opt/homebrew/opt/node@22/bin:$PATH" npm run build
  ```
