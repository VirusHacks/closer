# Validation results

Run 2026-12-29. Rules: [protocol.md](protocol.md), written before each test. Raw data: [results.json](results.json), [agents.json](agents.json).

## 1. Is the date honest?

189 forecasts on 63 finished releases of 8 Apache projects that were never used to build the forecaster.

| Method | Date was met | 95% range |
|---|---|---|
| Spreadsheet (work left ÷ average pace) | 24% | 8%–41% |
| Simulation only, "85% likely" date | 20% | 6%–36% |
| **Self-calibrated, "85% likely" date** | **77%** | 70%–84% |

The ideal is 85%. The pass band set in advance was 75–95%.

- The middle estimate improved too: median error 68% → 38%.
- The typical spreadsheet date allowed 48% of the time the work really took.
- The self-calibrated 85% date is cautious: typically 1.6× the time the work really took.
- HIVE and ZOOKEEPER had too few earlier releases for self-calibration, so they add no comparisons.

| Project | Forecasts | Spreadsheet | Simulation only | Self-calibrated |
|---|---|---|---|---|
| SPARK | 27 | 0% | 0% | 63% |
| FLINK | 15 | 47% | 60% | 87% |
| HBASE | 27 | 0% | 4% | 89% |
| HADOOP | 9 | 0% | 0% | 56% |
| NIFI | 27 | 41% | 11% | 78% |
| CAMEL | 24 | 58% | 21% | 67% |
| SOLR | 30 | 40% | 53% | 87% |
| IGNITE | 30 | 7% | 10% | 80% |

## 2. Do the agents change the decision?

20 replays planned, 16 compared.

| | Simplest plan (cut the lowest-priority tickets) | Arbiter's pick |
|---|---|---|
| Replays where the plan drops a bug, high-priority or critical ticket | 15 of 16 | **0 of 16** |

- The pick differed from the simplest plan in 15 of 16 replays.
- At least one agent still objected to the pick in 12 of 16, and the objection stays visible.
- A second run gave the same pick in 17 of 17.
- Protecting bugs is a rule, so 0 shows the rule works. It does not show the plan was the best business choice.

| Release | Simplest plan: tickets cut (protected) | Pick: tickets cut (protected) | Still objecting |
|---|---|---|---|
| SPARK 4.2.0 | 7 (2) | 7 (0) | Delivery, Commitment |
| HIVE 4.1.0 | 10 (6) | 0 (0) | Cost |
| HADOOP 3.4.0 | 19 (3) | 19 (0) | Delivery, Commitment |
| CAMEL 4.23.0 | 87 (48) | 130 (0) | Commitment |
| SPARK 4.3.0 | 41 (10) | 44 (0) | Commitment |
| HIVE 4.2.0 | 18 (10) | 24 (0) | none |
| HADOOP 3.5.0 | 4 (1) | 4 (0) | Delivery, Commitment |
| IGNITE 2.18 | 11 (1) | 14 (0) | none |
| FLINK kafka-5.1.0 | 5 (3) | 2 (0) | Delivery, Commitment |
| HBASE 2.6.0 | 6 (2) | 6 (0) | Delivery, Commitment |
| NIFI 2.12.0 | 10 (8) | 13 (0) | none |
| SOLR 9.11 | 15 (6) | 15 (0) | Delivery, Commitment |
| ZOOKEEPER 3.8.0 | 2 (0) | 2 (0) | Delivery, Commitment |
| FLINK 2.4.0 | 8 (4) | 7 (0) | Delivery, Commitment |
| NIFI 2.13.0 | 17 (6) | 20 (0) | none |
| SOLR 10.1 | 10 (4) | 7 (0) | Delivery, Commitment |

Not compared:
- IGNITE 3.1: failed (PrismaClientKnownRequestError: Invalid `db.project.create()` invocation in src/lib/integrations/jira/sync.ts:979:36 976 ? replayShiftedTo.getTime() - r)
- CAMEL 4.24.0: failed (PrismaClientKnownRequestError: Invalid `db.issueStatusChange.createMany()` invocation in src/lib/integrations/jira/sync.ts:812:30 809 }); 810 } 8)
- HBASE 3.0.0: failed (Error: No completed issues in 3.0.0 to replay)
- ZOOKEEPER 3.9.0: no simple cut to compare

The SPARK 4.2.0 import hit the app's 5,000-ticket limit, so that replay used only part of the history.

## Limits

- These are open-source releases, not company teams.
- The agent replays use the release's final ticket list, so they show how plans are chosen, not how accurate the forecast is. The forecast test above uses only tickets that existed at the time.
- Tickets resolved more than a week after a release count as finished on release day.
