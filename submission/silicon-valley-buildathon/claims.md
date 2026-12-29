# Claims: Commando

The submission calls the product Commando; the repo and live site call it Closer.

## Headline numbers (run 2026-12-29)

| Claim | Evidence |
|---|---|
| 189 forecasts, 63 releases, 8 projects: 24% / 20% / 77% | `docs/validation/results.json` `compared` |
| 95% range for 77%: 70–84%. Pass band 75–95%, set first | `results.json` `interval95`; `docs/validation/protocol.md` |
| Spreadsheet date allowed about half (48%) of the time really taken | `docs/validation/README.md` |
| Simplest plan dropped a bug in 15 of 16 releases, the pick in 0 of 16 | `docs/validation/agents.json` `summary` |
| An agent still objected in 12 of 16 | `agents.json` `objectionRemains` |
| 20 replays planned: 3 failed, 1 had no simple plan to compare | `agents.json` `replays` |
| Kafka: easy cut drops 6 bugs, the pick drops 0 | `agents.json` `demo` |
| 60–80% of projects overrun | Moløkken and Jørgensen 2003, abstract seen through search |

## Everything else

Checked 2026-12-29 at commit c605992. **verified** = traced to code or re-run today; **demo-only** = true of the recorded replay; **built** = in code, not proven live; **do not use** = wrong or unsupported.

| Claim | Evidence | Status |
|---|---|---|
| 10,000 simulations per forecast | `src/lib/forecast/service.ts:75` | verified |
| Kafka import: 615 issues, 57 open at replay | `docs/images/replay-a-release.png`, `delivery-forecast.png`; same on re-run 29 Dec | verified |
| Jan 22 at 42%, 85% date Jan 31 | `docs/images/delivery-forecast.png`; film 0:50 | demo-only |
| Re-run 29 Dec: 43%, same 18-ticket pick | Throwaway DB; onTimeProbability 0.434; winner `counter-delivery-safe-18` | verified |
| After approval: 88% | `docs/images/odds-after-approval.png`; film 2:24 | demo-only |
| Plan estimate 89% (an earlier take shows 89% after approval too) | `why-this-plan.png`, `executive-view.png` | demo-only; use 88% for "after" |
| 15-ticket cut drops 6 bugs; Quality objects | `odds-and-agents.png`; stance `object` on re-run | demo-only |
| 18 of 57 tickets (32%) slip; Commitment objects | `odds-and-agents.png`; same objection on re-run | verified |
| Saves $22.2k | `why-this-plan.png` says $22.2k, `arbiter-and-approvals.png` $22.5k; rates are examples | **do not use** |
| Over-budget chance falls to 9% | `finance-view.png`; example rates and budget | demo-only, not used |
| Kafka "promised" Jan 22 | Computed as work left / mean pace: `sync.ts` `spreadsheetPromise` | **do not use** as a real promise |
| Shipped 12 days after the calculated date, 3 after the 85% date | Film 2:35. Real release 2023-10-10 (Apache Jira) | demo-only |
| 20 of the 57 open tickets did not exist yet at the replay point | Re-run 29 Dec; `sync.ts` "final contents are its planned scope" | verified; must disclose |
| Forecast not calibrated in the replay | `delivery-forecast.png` "Not yet calibrated"; re-run `calibrationApplied: false` | verified |
| First backtest: 133 milestones, 301 checkpoints, 85% dates met 45% | `docs/forecast-calibration.json` `overall` | verified (recorded result, not re-run) |
| 55% → 82% on 131 checkpoints from **58** milestones | `steadyOnSameSet`, `selfCalibrated` | verified (recorded result, not re-run) |
| 55% → 82% "on 133 milestones" (old README wording, now fixed) | The 131 come from 58 milestones | **do not use** |
| Median error of the middle estimate 66% → 70% | `medianAbsoluteP50Error` | verified |
| Method developed on the same data | `src/lib/forecast/calibration.ts:184` compares settings on this backtest | verified; must disclose |
| Tests: 110 unit + 47 integration = 157 | `npm test`, `scripts/test-db.sh`, both run 29 Dec; `tsc` 0 errors | verified |
| Undo restores state; stale plans refused | `network.integration.test.ts:130`, `:245` | verified |
| AI text rejected for invented numbers or certainty | `explain.test.ts:41` | verified |
| Arbiter learns from decisions | `negotiate.test.ts:161` | verified |
| Fake numbers removed, guard test added | `docs/project-pages-build-log.md` Phase 0; `fake-numbers-guard.test.ts` | verified |
| Live sync every 15 minutes | `src/lib/inngest/functions.ts:311`; `sync.integration.test.ts` | built; schedule not observed in production |
| Jira write-back | `src/lib/integrations/jira/writeback.ts`; no dedicated test found | built |
| Live site works after sign-in | Public pages return 200; signed-in flow not checked | **unverified** |
| User testing | None recorded | planned |

## Buildathon window

- 64 of 75 commits fall in the window, all dated 24–27 Dec. The other 11 are from Feb 2026.
- **New in the window:** forecast engine and backtest (235bb95), Jira connector and negotiation (a1fb1f1), agent network, approve/undo (074900d, 0c4872a), split into Closer (0a34c29, cd40f79), role-page redesign (2df4fa4).
- **From Commando:** base app, tickets, sign-in, older forecast, resource and agent engines, sales tools.
- Many 25 Dec commits are personal-workflow features that moved to Cadence. Do not count them as Closer work.

## Still says "Commando"

The film's narration and end card, sidebar and import text in screenshots, `package.json` name, and some code identifiers.
