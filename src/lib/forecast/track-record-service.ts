import 'server-only'
import { loadCompletedSprintsForBacktest } from './self-calibration'
import { evaluateTeamTrackRecord, type TeamTrackRecord } from './track-record'

export async function loadProjectTrackRecord(
  projectId: string,
  asOf: Date = new Date(),
): Promise<TeamTrackRecord> {
  const { sprints, teamCompletions } = await loadCompletedSprintsForBacktest(projectId, asOf)
  return evaluateTeamTrackRecord(sprints, teamCompletions)
}
