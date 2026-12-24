# Forecast calibration on real GitHub projects

Generated 2026-12-24 by `scripts/backtest-github.ts` (throughput mode: milestone).

For each closed milestone we went back to 25%, 50% and 75% of its life, forecast with only what was known
then, and checked when the known work actually finished. A well-calibrated forecaster meets its P85 date
about 85% of the time.

| Set | Milestones | Checkpoints | P50 met | P85 met | P95 met | Median P50 error | Verdict |
|---|---|---|---|---|---|---|---|
| All | 133 | 301 | 26% | 45% | 51% | 74% | OPTIMISTIC |
| ≥ 8 weeks history | 54 | 87 | 28% | 44% | 56% | 85% | OPTIMISTIC |

## Self-calibration (learning from the team's own finished milestones)

Same checkpoints, two methods. Self-calibration may only use milestones that had finished before the checkpoint.

| Method | Checkpoints | P50 met | P85 met | P95 met | Median P50 error | Verdict |
|---|---|---|---|---|---|---|
| Steady pace only | 131 | 33% | 55% | 60% | 66% | OPTIMISTIC |
| Self-calibrated | 131 | 51% | 82% | 88% | 70% | CALIBRATED |

## By repository

| Repository | Milestones | Checkpoints | P50 met | P85 met | P95 met | Median P50 error |
|---|---|---|---|---|---|---|
| pandas-dev/pandas | 14 | 40 | 8% | 35% | 48% | 66% |
| matplotlib/matplotlib | 14 | 35 | 11% | 31% | 54% | 81% |
| scikit-learn/scikit-learn | 14 | 33 | 58% | 82% | 82% | 48% |
| napari/napari | 12 | 24 | 50% | 63% | 67% | 59% |
| jupyterlab/jupyterlab | 14 | 28 | 14% | 29% | 36% | 72% |
| grafana/grafana | 9 | 20 | 55% | 55% | 55% | 94% |
| home-assistant/frontend | 14 | 34 | 9% | 15% | 21% | 95% |
| astropy/astropy | 15 | 38 | 5% | 29% | 32% | 73% |
| nextcloud/server | 14 | 19 | 16% | 42% | 42% | 72% |
| mattermost/mattermost-webapp | 13 | 30 | 60% | 83% | 87% | 62% |

## Calibration histogram (where actual finishes fell inside the forecast)

Ideal: about 10% in each bucket. Too much on the right = forecasts too optimistic; on the left = too pessimistic.

| Forecast percentile | 0-10% | 10-20% | 20-30% | 30-40% | 40-50% | 50-60% | 60-70% | 70-80% | 80-90% | 90-100% |
|---|---|---|---|---|---|---|---|---|---|---|
| Share of actual finishes | 16% | 3% | 2% | 4% | 2% | 6% | 5% | 5% | 5% | 52% |

## Method and limitations

- Throughput: delivered milestone work (merged PRs and completed issues) per week across the repository; items closed as "not planned" and unmerged PRs are excluded.
- Scope at a checkpoint: milestone items created by then. GitHub does not expose when an item was added to a milestone, so late re-milestoning inflates scope and makes forecasts look optimistic.
- Open-source release milestones mix volunteer pace, release freezes and bulk moves; client projects with a stable team are expected to be more predictable.
- 4,000 simulations per checkpoint, Bayesian-bootstrap weekly throughput, last 12 weeks of history.
