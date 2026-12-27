import { describe, expect, it } from 'vitest'
import {
  evaluateTeamTrackRecord,
  MIN_TRACK_RECORD_CHECKPOINTS,
  MIN_TRACK_RECORD_SPRINTS,
  type TrackRecordSprint,
} from './track-record'

const DAY = 24 * 60 * 60 * 1000
const WEEK = 7 * DAY

function buildSyntheticHistory(sprintCount: number, sprintStretch = 1): {
  sprints: TrackRecordSprint[]
  completions: Date[]
} {
  const base = new Date('2026-01-05T00:00:00Z').getTime()
  const completions: Date[] = []

  // Seed 8 weeks of steady baseline history (5 items/week) before sprint 1
  for (let w = 0; w < 8; w++) {
    for (let k = 0; k < 5; k++) {
      completions.push(new Date(base + w * WEEK + k * DAY))
    }
  }

  const sprints: TrackRecordSprint[] = []
  let cursor = base + 8 * WEEK
  for (let s = 0; s < sprintCount; s++) {
    const startDate = new Date(cursor)
    const durationDays = Math.round(14 * sprintStretch)
    const items = Array.from({ length: 10 }, (_, i) => {
      const completedAt = new Date(cursor + Math.round(((i + 1) / 10) * durationDays) * DAY)
      completions.push(completedAt)
      return { createdAt: startDate, completedAt }
    })
    const endDate = items[items.length - 1].completedAt
    sprints.push({
      id: `sprint-${s + 1}`,
      name: `Sprint ${s + 1}`,
      startDate,
      endDate,
      items,
    })
    cursor = endDate.getTime() + 2 * DAY
  }

  return { sprints, completions }
}

describe('team track record (4.6)', () => {
  it('stays hidden below minimum completed sprints or checkpoints', () => {
    const { sprints, completions } = buildSyntheticHistory(MIN_TRACK_RECORD_SPRINTS - 1)
    const res = evaluateTeamTrackRecord(sprints, completions, { runs: 200 })
    expect(res.enoughData).toBe(false)
    expect(res.summarySentence).toBe(
      'Not enough finished sprints to score our forecasts for this team yet.',
    )
  })

  it('scores out-of-sample with count wording and never leaks future sprints into earlier checkpoints', () => {
    const baseData = buildSyntheticHistory(4, 1.0)
    const res4 = evaluateTeamTrackRecord(baseData.sprints, baseData.completions, { runs: 300 })

    expect(res4.enoughData).toBe(true)
    expect(res4.completedSprints).toBeGreaterThanOrEqual(MIN_TRACK_RECORD_SPRINTS)
    expect(res4.scoredCheckpoints).toBeGreaterThanOrEqual(MIN_TRACK_RECORD_CHECKPOINTS)
    expect(res4.summarySentence).toMatch(/85% dates were met \d+ of \d+ times\./)
    expect(res4.overlapNote).toContain(`${res4.completedSprints} completed sprints`)

    // Append a wildly stretched future sprint (5x slower) AFTER the first 4 sprints.
    // The scored result on the first 4 sprints MUST be unaffected if we compare first 4 vs with future sprint:
    // specifically, adding sprint 5 cannot increase hits on sprint 1..4 (no future leakage).
    const withSlowFuture = buildSyntheticHistory(4, 1.0)
    const lastEnd = withSlowFuture.sprints[3].endDate.getTime() + 3 * DAY
    const slowStart = new Date(lastEnd)
    const slowItems = Array.from({ length: 10 }, (_, i) => {
      const completedAt = new Date(lastEnd + (i + 1) * 14 * DAY)
      withSlowFuture.completions.push(completedAt)
      return { createdAt: slowStart, completedAt }
    })
    withSlowFuture.sprints.push({
      id: 'sprint-5-slow',
      name: 'Sprint 5 Slow',
      startDate: slowStart,
      endDate: slowItems[slowItems.length - 1].completedAt,
      items: slowItems,
    })

    // Evaluating ONLY sprints 1..4 with sprint 5's completions already in teamCompletions MUST give identical hits,
    // proving checkpoints never read completions after checkpoint time.
    const res4WithFutureCompletions = evaluateTeamTrackRecord(
      baseData.sprints,
      withSlowFuture.completions,
      { runs: 300 },
    )
    expect(res4WithFutureCompletions.p85Hits).toBe(res4.p85Hits)
    expect(res4WithFutureCompletions.scoredCheckpoints).toBe(res4.scoredCheckpoints)
  })
})
