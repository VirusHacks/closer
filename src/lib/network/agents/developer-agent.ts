import type { NetworkEventDraft, NetworkPayloadMap } from '../events'

export interface AffectedIssueRecord {
  id: string
  number: number
  title: string
  priority: string
  assigneeId: string | null
  assigneeName: string | null
  previousSprintName: string | null
  newSprintName: string | null
}

export interface DeveloperStepInput {
  decisionId: string
  action: NetworkPayloadMap['WORK_CHANGED']['action']
  targetSprintName?: string | null
  summary: string
  affectedIssues: AffectedIssueRecord[]
  causedByKey?: string
}

export function runDeveloperStep(
  input: DeveloperStepInput
): NetworkEventDraft<'WORK_CHANGED'> {
  const grouped = new Map<
    string,
    {
      userId: string | null
      userName: string
      issues: NetworkPayloadMap['WORK_CHANGED']['byDeveloper'][number]['issues']
    }
  >()

  for (const issue of input.affectedIssues) {
    const key = issue.assigneeId ?? '__unassigned__'
    const existing = grouped.get(key)
    const entry = {
      id: issue.id,
      number: issue.number,
      title: issue.title,
      priority: issue.priority,
      previousSprintName: issue.previousSprintName,
      newSprintName: issue.newSprintName,
    }
    if (existing) {
      existing.issues.push(entry)
    } else {
      grouped.set(key, {
        userId: issue.assigneeId,
        userName: issue.assigneeName || (issue.assigneeId ? issue.assigneeId : 'Unassigned'),
        issues: [entry],
      })
    }
  }

  const byDeveloper = Array.from(grouped.values()).sort(
    (a, b) => b.issues.length - a.issues.length || a.userName.localeCompare(b.userName)
  )

  return {
    key: 'developer:work_changed',
    causedByKey: input.causedByKey,
    type: 'WORK_CHANGED',
    source: 'DEVELOPER',
    audience: ['DEVELOPER', 'PROJECT_MANAGER'],
    title: input.summary,
    decisionId: input.decisionId,
    payload: {
      decisionId: input.decisionId,
      action: input.action,
      targetSprintName: input.targetSprintName ?? null,
      summary: input.summary,
      totalAffectedIssues: input.affectedIssues.length,
      byDeveloper,
    },
  }
}
