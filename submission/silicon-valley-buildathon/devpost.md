# Commando: Devpost submission text

Paste each block into the Devpost field with the same name.

---

## Project name

```text
Commando: Know when your software will really ship
```

## Elevator pitch

```text
Will your software launch on time? Commando reads your team's Jira tasks, shows the real chance, and compares ways to fix a late plan. Agents point out the risks. You make the final call.
```

---

## Project story

```markdown
## Inspiration

"It'll be ready by Friday." Then Friday comes, and it isn't.

At work, it's the same story, just bigger. A launch date is promised to customers, and every week someone asks, **"Are we on track to launch on time?"** The manager says "probably". Finance asks what it will cost. Sales has already promised the 22nd. The facts are sitting in Jira, but nobody has put them together.

How big is the problem?

- **60–80%** of software projects run over on effort or schedule. [1]
- We went back to 63 finished releases of real open-source software and worked out the date a spreadsheet would give: work left divided by average pace. That date was met only **24%** of the time.
- The typical spreadsheet date allowed about **half** the time the work really took.

Teams don't need another dashboard. They need an honest date, and a way to fix it while there is still time.

## What it does

Commando connects to the Jira you already use and answers three questions: **Will we make it? What should we change? Who disagrees?**

1. **Import.** Commando reads your tickets and their full history from Jira.
2. **See the odds.** It plays out the remaining work 10,000 times at your team's real weekly pace. You see the chance of hitting your date.
3. **Compare the fixes.** It tests cutting scope, adding a developer and working overtime.
4. **Hear the objections.** Four agents each protect one thing: quality, people, budget or the promise. When a plan breaks something, they object, and a better plan can be proposed. An arbiter recommends one.
5. **Decide.** Nothing changes until you approve. You can undo it.

### One real release, from start to finish

We replayed Apache Kafka 3.6 from its public Jira, starting at the halfway point with 57 tickets left.

- **The odds:** January 22 had a **42%** chance.
- **The easy fix:** move the 15 lowest-priority tickets. Quality objected, because 6 of them were bugs.
- **The better plan:** move 18 lower-priority tickets and keep every bug.
- **The objection you still see:** Commitment warned that 32% of the planned work would slip.
- **After approval:** the chance rose to **88%**.

*Kafka's tickets and history are real, with dates shifted to today. The January 22 target, team names and pay rates are examples.*

### One answer for every role

| Role | What they need to know | What Commando shows |
| --- | --- | --- |
| Manager | What should I decide? | The odds, the plan and every objection |
| Developer | Did my work change? | The tickets that moved |
| QA | What needs testing? | Open bugs and work waiting for review |
| Finance | Will we go over budget? | The chance of an overrun and the expected cost |
| Sales | Which promises are at risk? | Every customer date, riskiest first |
| Executive | Will we launch on time? | One line, with the facts behind it |

Forecasting tools for Jira already exist. Commando goes further: it finds a fix, shows who disagrees, and carries out the plan you approve.

## How we built it

    Jira → forecast → agents → arbiter → you approve → every role sees it

- **The forecast** is a Monte Carlo simulation. Each of the 10,000 runs draws on real weeks from your team's history. Every plan is tested on the same runs, so the comparison is fair.
- **It learns how your team really works.** If your past releases took longer than their pace suggested, Commando stretches the next forecast to match.
- **The agents are clear rules, not chatbots.** They can only use numbers from the forecast and facts from your tickets, so every objection can be checked.
- **The arbiter** weighs the agents' views. Each time you approve or reject a plan, it learns whose advice you trust, using Thompson sampling.
- **AI only explains.** It turns the decision into plain words. If it writes a number that isn't in the forecast, its text is thrown away.

We used Next.js, TypeScript, PostgreSQL, Prisma, Inngest and Clerk, with Groq, Gemini and OpenRouter for the explanations. AI coding assistants helped with the code, testing and this write-up.

Commando began in February 2026 with a simpler forecast and earlier agents. During this buildathon we built the new forecast engine, Jira import and replay, the agent debate, approve and undo, and the new role pages.

## Challenges we ran into

**Our first forecasts were wrong.** When they said "85% likely", they were right only 45% of the time. Teams don't keep a steady pace all the way to a release. That is why Commando now learns from a team's past releases.

**An objection alone doesn't help.** "This plan cuts bugs" is true, but it leaves the manager stuck. So Quality must also offer a plan that keeps them.

**We found made-up numbers in our own app.** An old page showed a health score that we couldn't explain. We removed every number like it. If something is unknown, Commando now says so.

**Plans go out of date.** If tickets change after a check, Commando refuses to apply the old plan.

## Accomplishments that we're proud of

### Its dates hold up on projects it had never seen

We wrote the rules first. Then we made 189 forecasts on 63 finished releases from 8 Apache projects, using only the tickets that existed at the time.

| How the date was chosen | How often it was met |
| --- | --- |
| Spreadsheet: work left ÷ average pace | 24% |
| Simulation alone, "85% likely" date | 20% |
| **Commando, "85% likely" date** | **77%** |

A perfect score would be 85%. Our pass mark, set before the test, was 75%.

### Its agents change the decision

We ran Commando on 16 releases and counted how often each plan would push a bug out of the release.

| Plan | Releases where a bug was dropped |
| --- | --- |
| Simplest plan: cut the lowest-priority tickets | 15 of 16 |
| **The plan Commando recommended** | **0 of 16** |

In 12 of the 16, an agent still objected to the winning plan. Commando shows that objection instead of hiding it.

### It does what it promises

**157 automated tests** pass. They check that undo restores the project, out-of-date plans are refused, invented numbers are rejected, and every role sees the same figures.

### What these numbers don't show

- They come from open-source releases, not company teams.
- Commando's 85% dates are cautious. Many releases finished well before them.
- The Kafka replay starts from the release's final ticket list, so it is easier than real life. Kafka shipped 3 days after Commando's 85% date.
- The film quotes 82% from an earlier test. The 77% here is newer and harder, because none of these projects were used to build Commando.

The rules, the results and the runs that failed are all in our repo.

## What we learned

**More simulations don't make a forecast honest.** Ten thousand runs built on a wrong assumption were no better than a spreadsheet. Learning from the team's own past made the difference.

**Disagreement is useful.** A manager can defend a plan more easily when its biggest weakness is already on the screen.

## What's next for Commando

- **Run it with real teams.** Record the date they promise, the date Commando gives and the date they ship.
- **Plan for work that hasn't been written down yet,** because every release grows.
- **Learn more from each decision,** by checking whether the approved plan really helped.

**Commando: keep working in Jira. Know when it will really ship.**

[1] Moløkken and Jørgensen, [A Review of Surveys on Software Effort Estimation](https://doi.org/10.1109/ISESE.2003.1237981), 2003.
```

---

## Built with

```text
next.js, react, typescript, tailwindcss, radix-ui, react-flow, recharts, prisma, postgresql, clerk, inngest, vercel-ai-sdk, groq, gemini, openrouter, zod, vitest, jira, vercel
```

## Try it out

```text
https://closer-dusky-theta.vercel.app
https://github.com/VirusHacks/closer
```

## Video demo link

```text
[PASTE YOUTUBE LINK]
```

## How to test it in two minutes

```text
The live site and repo use Commando's new name, Closer. It is the same product.

1. Open the live site and sign up. You land on Projects.
2. Choose Import from Jira, then Try with Apache Kafka. You don't need a Jira account.
3. Choose Replay a past release, pick 3.6.0, then Import and run the network.
4. Open Plan to see the odds, the recommended plan and the objections.
5. Approve the plan, watch the odds change, then undo it.

Your dates and odds will differ slightly from the film, because the replay starts from today.
```
