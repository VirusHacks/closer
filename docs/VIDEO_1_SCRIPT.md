# Video 1: Delivery forecast (3 to 3.5 minutes)

**Who it's for:** owners and delivery leads at software agencies doing fixed-price client work.
**The one idea:** "Know which client project is about to cost you money, weeks before it does, and what to change."

Everything on screen is the real app running against a **replay of a real open-source team**
(Mattermost's web app, release v7.7.0). Work items and finish times are real; dates are shifted so
the halfway point of that release is "today". Contract value, budget and hourly rates are illustrative.
Say this once, plainly (scene 2). It makes the ending land harder, not softer.

Numbers below are what the replay produced on 2026-12-24. Read the live values off the screen when
recording; they can move by a day if you re-import.

| Fact | Value |
|---|---|
| Work left in the release | 61 items |
| Team pace (last 12 weeks) | about 9 items a week |
| Spreadsheet promise (work left ÷ average pace) | Feb 9 |
| Forecast: 85% likely by | Feb 22 |
| Chance of making the Feb 9 promise | 68% |
| What really happened | Finished Feb 24 |
| Recommended option | Move 13 lowest-priority items to a later phase: 84% on time, about +$25.7k margin |
| Proof (131 replays, 10 projects) | 85% dates met 55% of the time with steady pace only, 82% when tuned to each team |

---

## Storyline

### 0:00–0:15 Opening (voice over a black screen, then the hero)
> "Most software projects aren't late because the team is slow. They're late because the date was a guess.
> Here's a project, halfway through. The plan says February 9th. Let's see if that's true."

Cut to: the Delivery forecast page, hero visible: **"85% likely by Feb 22"** and **"You promised Feb 9, 68% chance."**

### 0:15–0:40 The problem, in one screen
- Point at the promise box. "The spreadsheet said February 9th: 61 items left, about 9 a week. Simple maths. One date."
- Hover the curve at Feb 9 → tooltip "68% chance". Hover further right → "85% by Feb 22".
- "That one date hides a one-in-three chance of being late. The date we can actually stand behind is February 22nd."

### 0:40–1:10 Where the numbers come from (trust)
- Scroll to **What the forecast is built on**. "No estimates, no story points. Just what this team actually finished each week, slow weeks included."
- "We replay ten thousand possible futures from those weeks."
- Point at **Tuned to this team: Yes**. "And it learns how this team really delivers from its finished sprints."
- Say the honesty line: "This is a replay of a real open-source team's history, dates shifted to today. The money figures are illustrative."

### 1:10–1:45 What it costs
- **What it will cost** panel. "On a fixed-price contract every extra week comes out of your margin."
- Read: likely total cost, chance of going over budget, margin at the likely date vs. the safe date.
- "Same forecast, same futures. Dates and dollars never disagree."

### 1:45–2:35 What to do about it (the decision)
- Scroll to **What you can do about it**. "Now the part a spreadsheet can't do."
- Walk the rows top to bottom: keep going (68%), **move 13 lowest-priority items to a later phase (Recommended: 84% on time, +$25.7k)**, add a developer (a few days earlier, costs margin), short overtime push, change order, and the risk check "one person out for two weeks".
- "Adding a developer feels like the fix. It barely moves the date and costs fourteen thousand dollars. Moving thirteen low-priority items protects the date and the margin."
- Optional: in **Try your own combination**, type 8 items + 1 person → Compare. "Any combination, answered in a second."

### 2:35–3:05 What actually happened (the payoff)
> "Because this is a replay, we know how the story ended. The spreadsheet promised February 9th.
> We said 85% by February 22nd. The team really finished on February 24th."

Then the proof: scroll to **How often these forecasts come true**.
> "We didn't cherry-pick one project. We replayed 131 moments across 10 open-source projects.
> A plain average hits its '85% date' only 55% of the time. Tuned to each team, it's 82%."

### 3:05–3:20 Close
> "Your spreadsheet gives you a date. Commando tells you the odds of that date, what it will cost,
> and the cheapest way to keep your promise. Know before you're late."

End card: product name + one line ("Delivery and margin forecasts for software agencies").

---

## Shot list and clicks

1. Projects list → open **Client portal (replay of mattermost-webapp v7.7.0)** → project dashboard → **Delivery forecast** (first shortcut in the top row).
2. Scope picker (top right): choose **v7.7.0 (active)**. The hero, curve and options refresh.
3. Curve hovers: Feb 9, then Feb 22.
4. Scroll: money panel → pace chart → options → proof chart.
5. Optional: **Contract and budget** tab to show where the contract value and promised date come from (don't save changes on camera unless rehearsed).
6. Optional: **Promises** tab: add "Release v7.7.0 to client" for Feb 9 to show it scored at about 68%.

## Don't show

- Old pages with static numbers (the previous "Speed up delivery" cards, agents chatting, meetings, workflows).
- The development preview page (`/dev/delivery-preview`); film the real signed-in app.
- Any number not on screen (no "75% accuracy", no "3-day accuracy").

## Re-create the demo

```bash
# local throwaway database
node /path/to/pglite-socket/server --port=54330 --max-connections=6 --db=<data dir>

# import the replay under your account
GITHUB_TOKEN=$(gh auth token) DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54330/postgres?sslmode=disable&connection_limit=1&pgbouncer=true" \
  npx tsx scripts/import-github-demo.ts --at 0.5 --owner <your Clerk user id> --owner-email <email> --owner-name "<name>"

# run the app (Node 22)
PATH=/opt/homebrew/opt/node@22/bin:$PATH npx next dev -p 3010
```
