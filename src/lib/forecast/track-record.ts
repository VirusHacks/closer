import {
  applySelfCalibration,
  backtestMilestone,
  learnSelfCalibration,
  summarizeCalibration,
  type BacktestPoint,
  type BacktestWorkItem,
} from './calibration'

export const MIN_TRACK_RECORD_SPRINTS = 3
export const MIN_TRACK_RECORD_CHECKPOINTS = 10

export interface TrackRecordSprint {
  id: string
  name: string
  startDate: Date
  endDate: Date
  items: BacktestWorkItem[]
}

export interface TeamTrackRecord {
  enoughData: boolean
  completedSprints: number
  scoredCheckpoints: number
  p85Hits: number
  p85HitRate: number | null
  tunedCheckpoints: number
  summarySentence: string
  overlapNote: string
}

/**
 * Pure out-of-sample team track record scorer (section 4.6).
 * Strictly enforces no lookahead:
 * - Each checkpoint only sees team completions before that checkpoint.
 * - To score the tuned method at checkpoint t, self-calibration is learned ONLY from sprints
 *   that finished strictly before t (`sprint.endDate < t`).
 * - Hidden below 3 completed sprints and 10 scored checkpoints.
 */
export function evaluateTeamTrackRecord(
  sprints: readonly TrackRecordSprint[],
  teamCompletions: readonly Date[],
  options: { runs?: number } = {},
): TeamTrackRecord {
  const runs = options.runs ?? 1000
  const ordered = [...sprints].sort((a, b) => a.endDate.getTime() - b.endDate.getTime())

  // First pass: generate raw steady-pace backtest points per sprint (each point only sees history <= checkpoint)
  const sprintPoints = new Map<string, { sprint: TrackRecordSprint; points: BacktestPoint[] }>()

  for (const sprint of ordered) {
    const start = sprint.startDate.getTime()
    const end = sprint.endDate.getTime()
    if (end <= start || sprint.items.length < 3) continue
    const checkpoints = [0.1, 0.25, 0.4, 0.55, 0.7].map((f) => new Date(start + f * (end - start)))
    const pts = backtestMilestone({
      label: sprint.id,
      milestoneItems: sprint.items,
      teamCompletions,
      checkpoints,
      runs,
    })
    if (pts.length > 0) {
      sprintPoints.set(sprint.id, { sprint, points: pts })
    }
  }

  // Second pass: score each checkpoint using ONLY sprints that finished strictly before that checkpoint
  const scoredPoints: BacktestPoint[] = []
  let tunedCheckpoints = 0
  const contributingSprintIds = new Set<string>()

  for (const sprint of ordered) {
    const entry = sprintPoints.get(sprint.id)
    if (!entry) continue

    for (const pt of entry.points) {
      const priorPoints: BacktestPoint[] = []
      for (const other of ordered) {
        if (other.id === sprint.id) continue
        if (other.endDate.getTime() < pt.checkpoint.getTime()) {
          const otherEntry = sprintPoints.get(other.id)
          if (otherEntry) priorPoints.push(...otherEntry.points)
        }
      }

      const cal = learnSelfCalibration(priorPoints)
      if (cal) {
        const adjusted = applySelfCalibration(pt.forecastWeeks.p50, cal)
        scoredPoints.push({
          ...pt,
          forecastWeeks: {
            p50: adjusted.p50,
            p85: adjusted.p85,
            p95: adjusted.p95,
          },
        })
        tunedCheckpoints++
      } else {
        scoredPoints.push(pt)
      }
      contributingSprintIds.add(sprint.id)
    }
  }

  const completedSprints = contributingSprintIds.size
  const scoredCheckpoints = scoredPoints.length

  if (completedSprints < MIN_TRACK_RECORD_SPRINTS || scoredCheckpoints < MIN_TRACK_RECORD_CHECKPOINTS) {
    return {
      enoughData: false,
      completedSprints,
      scoredCheckpoints,
      p85Hits: 0,
      p85HitRate: null,
      tunedCheckpoints,
      summarySentence: 'Not enough finished sprints to score our forecasts for this team yet.',
      overlapNote: `Needs at least ${MIN_TRACK_RECORD_SPRINTS} completed sprints and ${MIN_TRACK_RECORD_CHECKPOINTS} scored checkpoints.`,
    }
  }

  const summary = summarizeCalibration(scoredPoints)
  const p85Hits = scoredPoints.filter((p) => p.actualWeeks <= p.forecastWeeks.p85).length

  return {
    enoughData: true,
    completedSprints,
    scoredCheckpoints,
    p85Hits,
    p85HitRate: summary.coverage.p85,
    tunedCheckpoints,
    summarySentence: `On this team\u2019s past sprints, 85% dates were met ${p85Hits} of ${scoredCheckpoints} times.`,
    overlapNote: `Across ${completedSprints} completed sprints (checkpoints within one sprint overlap).`,
  }
}
