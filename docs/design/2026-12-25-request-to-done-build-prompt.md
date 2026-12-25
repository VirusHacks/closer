> **Design history.** Written while Closer was still part of Commando AI, so it uses the Commando name and paths that have since moved (Jira now connects at `/connections/jira`). Kept as the record of how Request → Done was designed and built.

# Kickoff prompt: build "Request → Done"

Paste everything below the line into a fresh coding-agent session opened in this repository.

---

You are building a feature called **Request → Done** in the Commando app (Next.js 14 App Router, Prisma, Clerk, Inngest, Vitest).

**Read these two files completely before writing any code:**
1. `docs/superpowers/specs/2026-12-25-request-to-done-design.md` — what and why (the loop, product rules, data model, screens).
2. `docs/superpowers/plans/2026-12-25-request-to-done.md` — exactly how: 18 tasks in 5 phases, each with files, interfaces, tests and commands.

**How to work**
- Branch from `build/agent-network` into `build/request-to-done`. Commit after each task (`work: …`); do not push.
- Follow the plan task by task, in order. For every task: write the failing test, run it, implement, run it again, commit. Tick the plan's checkboxes as you go.
- Use superpowers:subagent-driven-development if available (fresh implementer + reviewer per task); otherwise superpowers:executing-plans.
- The plan's **Global Constraints** and **Review Focus** apply to every task. The spec's **Product rules (§3)** are non-negotiable: nothing is sent without `confirm: true`; "Done when" points need a verbatim quote; ticks need evidence; automated mail never becomes work; every API read is scoped to the token's user.

**Environment (local only)**
- Node 22: `export PATH=/opt/homebrew/opt/node@22/bin:$PATH`.
- Local database: `scripts/dev-db.sh` (PGlite on port 54330, data in `.local/pgdata`). Apply migrations with `prisma db execute` as the plan says; never `migrate deploy`; never use the production database in `~/Desktop/Projects/Commando-AI/.env`.
- App: `NEXT_PUBLIC_URL=https://localhost:3000 next dev -p 3000 --experimental-https --experimental-https-key .local/certs/localhost-key.pem --experimental-https-cert .local/certs/localhost.pem`.
- Tests: `npm test` (unit) and `scripts/test-db.sh` (database tests on a throwaway in-memory Postgres). Add every new `*.integration.test.ts` to the list in `scripts/test-db.sh`.
- Never print or commit secrets; `.env.local` is gitignored.

**Things only the person can do (stop and ask)**
- Sign in to Google, Slack, GitHub, Notion or Jira, and reconnect Slack after the scope change in Task 5.
- Confirm any real send: GitHub PR, Jira transition or comment, Gmail or Slack reply. Use a **test repository and a test Jira project** for Task 18.
- Approve the Slack app scope change in the Slack developer console.

**Done means:** all 18 tasks ticked; `npm test`, `scripts/test-db.sh`, `tsc --noEmit` and eslint on changed files are clean; the Task 18 end-to-end run works with screenshots in `docs/request-to-done/`; demo data cleaned up. Finish with a short report: what works, what was skipped and why, anything untested.
