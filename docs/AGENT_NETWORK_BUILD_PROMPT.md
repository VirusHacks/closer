# Prompt to give the builder (any harness)

Copy everything below the line into the other coding agent.

---

You are building a production-ready feature in an existing Next.js app. The full brief is in the repo at `docs/AGENT_NETWORK_BUILD_PLAN.md`. Read it completely before writing any code, then follow it phase by phase.

**Where:**
- **Repo:** `~/Desktop/Projects/commando-build` (a git worktree).
- **Branch:** cut `build/agent-network` from `build/delivery-core` and commit there in small, logical steps.
- **Node:** use Node 22 (`/opt/homebrew/opt/node@22/bin`). The app runs on port 3010 against a local PGlite Postgres on port 54330 (see plan section 2, and do Phase 0 first).

**What:**
- **The product:** Commando, one source of truth for a software project that sits on top of GitHub (Jira later).
- **What you build:** a network of deterministic role agents (Delivery, Options, Cost, Commitment, Status, plus a Developer step) that exchange typed, stored events carrying real numbers from the existing engines (`src/lib/forecast`, `src/lib/resource-allocation`).
- **On top of that:**
  - a PM "Agent network" page (graph, chain timeline, approve / reject / undo that apply real changes and re-forecast);
  - a feed card on each role's page (developer, finance, sales promises, executive one-line status).
- **Also:** replace every hard-coded OpenAI call with one provider layer supporting Groq, OpenRouter and Gemini, with a fallback chain. The owner has no working OpenAI key.

**Rules you must not break:**
1. Agents do math, not chat. Every number comes from an existing engine call. A language model may only phrase a summary of numbers you pass it, and you must check that its output adds no numbers. The network must work with no AI key at all.
2. Do not change the forecasting math in `src/lib/forecast/*`. You may add helpers that call it.
3. Never run migrations against, or write to, the database in `~/Desktop/Projects/Commando-AI/.env`. Use only the local PGlite database. Migrations are additive only.
4. Never print, log or commit API keys. Add the new variables to `.env.example` only. The owner will put real keys in `.env.local`.
5. Numbers must be identical on every screen (network view, feeds, Delivery forecast page). Use the existing formatting helpers in `delivery-engine/_components/forecast/format.ts`.
6. Keep the existing pages working.

**How to work:**
- **Order:** do the phases in order: 0 (groundwork), 1 (AI providers), 2 (events and agents), 3 (decisions and network view), 4 (role feeds and hardening). Meet each phase's acceptance criteria (plan section 6) before moving on.
- **Verifying a phase:** write tests, then run `next build`, lint and tests, then check the result in the browser on the demo project "Web app relaunch" (`42c32a8c-a2ab-4f6f-9ca2-ac000461b124`).
- **Sanity numbers:** use the live numbers in plan section 2 as a check, but never hard-code them.
- **When something is ambiguous,** choose the option that keeps numbers traceable and the product usable by a real team, and note your choice in `docs/AGENT_NETWORK.md`.
- **If you run short of time,** follow the cut line in plan section 6.
- **When finished,** the demo in plan section 7 must run end to end three times in a row, with Undo between runs and identical numbers each time.
- **Final report:** what you built, the commits, what you verified and how, and anything left or uncertain.
