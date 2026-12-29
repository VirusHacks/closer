# Fresh-data test: protocol

Written 2026-12-29, before fetching any of this data. The forecast code is unchanged from commit c605992.

**Question.** Does the self-calibrated forecast still hold up on projects that were never used to build it?

**Data.** Public Apache Jira. Ten projects fixed in advance: SPARK, FLINK, HIVE, HBASE, HADOOP, NIFI, CAMEL, SOLR, IGNITE, ZOOKEEPER. Kafka is left out because it is our demo.

**Releases.** Released feature versions (`x.y.0` or `x.y`), released since 2018-01-01, with 20 or more delivered tickets, lasting at least 4 weeks. At most the 14 most recent per project. A ticket listed in several of these belongs to the earliest one released.

**Setup** (same as `scripts/backtest-github.ts`): forecast at 25%, 50% and 75% of the release, from the previous selected release (or first completion) to the release date. Only tickets created by that point count as known work. Pace comes from that release's own completions, last 12 weeks. 4,000 simulations.

**Late housekeeping.** Tickets resolved more than 7 days after the release count as finished on the release date, following the app's replay rule.

**Three methods, on the same forecasts:**
1. Spreadsheet date: work left divided by average pace over the last 12 weeks.
2. Steady pace: the simulation alone, 85% date.
3. Closer: self-calibrated, 85% date. It may learn only from releases of the same project that finished before the forecast.

**Main measure.** Share of forecasts where the work finished on or before the date. For methods 2 and 3 the ideal is 85%. Pass band: 75% to 95%, the band already in `calibration.ts`.

**Also reported.** Results per project, a 95% interval from resampling whole projects, and median error of the middle estimate. Results are published whatever they show.

---

# Agent test: protocol

Added 2026-12-29 after the forecast test above, and before running any of these replays.

**Question.** Do the agents change the decision, or do they just decorate a forecast?

**Setup.** The same ten projects. For each, the app's own replay of its two most recent qualifying releases, from the halfway point, importing that release and the two before it. The full app chain runs on a throwaway database. No AI model is involved.

**Measures.**
1. How often the simplest plan ("move the lowest-priority tickets") would drop at least one bug, critical or high-priority ticket. Counted from the ticket records, not from what the agent says.
2. The same count for the plan the arbiter picks.
3. How often the arbiter's pick differs from the simplest plan, and how often at least one agent still objects to the pick.
4. Whether a second run on the same data gives the same pick.

A replay that fails, or where no plan is needed, is reported and not counted.
