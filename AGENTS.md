# AGENTS.md: working on Closer

Closer turns requests from Gmail, Slack and Jira into one brief whose Done-when points quote the requester, serves the brief to the AI in your editor over MCP, checks the work against the brief with evidence, and closes the loop (GitHub PR, Jira In Review, threaded reply) only after confirmation. Read [README.md](README.md) for the product, [docs/architecture.md](docs/architecture.md) for the flow, then this file before changing code.

## Stack

Next.js 14.2 (App Router) · React 18 · TypeScript · Tailwind CSS + shadcn/ui · Clerk v5 · Prisma 6 on PostgreSQL · Inngest 3 · Vercel AI SDK 4 behind `src/lib/llm` · Model Context Protocol SDK (`mcp-server/`) · Vitest.

## Commands

```bash
npm install
scripts/dev-db.sh              # local PostgreSQL (PGlite) on :54330
npx prisma db push             # fresh database
npm run dev:https              # https://localhost:3000
npm test                       # unit tests
scripts/test-db.sh             # integration tests on a throwaway PGlite (catch, close, Jira sync, API)
npx tsc --noEmit               # type check, keep at 0 errors
npm run build
cd mcp-server && npm run build # rebuild dist/ after changing the MCP server (dist is committed)
```

Use **Node.js 22**.

## Where things are

| You want to change | Look in |
|---|---|
| Which messages count as requests | `src/lib/work/noise.ts` (automated mail), `classify.ts` (AI decision) |
| How messages merge into one item | `src/lib/work/link.ts`, `catch.ts` |
| What a brief says | `src/lib/work/brief.ts` |
| How work is checked | `src/lib/work/check.ts`, `check-handler.ts` |
| What closing sends | `src/lib/work/close.ts`, `src/lib/work/send/{github,gmail,slack}.ts` |
| Reading sources | `src/lib/work/collect/{gmail,slack,jira}.ts` |
| The token API used by editors | `src/app/api/v1/work/**` and `src/lib/pat.ts` |
| MCP tools | `mcp-server/src/tools/work.ts` |
| Jira connection and mirror | `src/app/(main)/(pages)/connections/jira`, `src/lib/integrations/jira/sync.ts` |
| Schedules | `src/lib/inngest/functions.ts` |

## Rules (these are product guarantees; tests cover them)

- **Nothing is sent without confirmation.** Closing returns drafts unless `confirm: true` (API/MCP) or the UI confirmation was given. Sending reuses the last shown drafts.
- **No invented requirements.** A Done-when point or decision survives only if its `sourceQuote` appears verbatim in a source excerpt.
- **No unearned ticks.** A point stays `met` only if its evidence appears in the submitted diff or test output.
- **Automated mail is not work.** Keep `noise.ts` filtering alerts, codes, newsletters, receipts, invites, bots and self-sent mail, and redacting codes.
- **Per-user access only.** Every `/api/v1` handler resolves the owner from the token; another user's item id returns `404`. Tokens are stored hashed.
- **Plain language.** Briefs, summaries and replies are plain text, no markdown asterisks.
- **AI only through `src/lib/llm`.** Secrets never in `NEXT_PUBLIC_` variables or logs; Jira tokens go through `src/lib/crypto/secret-box.ts`.

## Gotchas

- Route files may only export HTTP handlers and Next.js config; shared logic lives in `src/lib` (for example `check-handler.ts`).
- The Gmail and GitHub token helpers live in `src/lib/workflow/live-steps.ts` (shared with Cadence, the sister project).
- Jira issues are mirrored into `Project`/`Issue` rows; Closer reads `Issue` with `externalSource = 'jira'`. The sync still contains unused forecasting code paths (release replay, allocations); don't extend them.
- Integration tests need `TEST_DATABASE_URL`, which `scripts/test-db.sh` sets; plain `npm test` skips them.
- The UI, MCP tool descriptions and the generated `claude mcp add commando` command still use the Commando name.
