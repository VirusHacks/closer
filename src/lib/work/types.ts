export type Provider = 'gmail' | 'slack' | 'jira'

export interface IncomingMessage {
  provider: Provider
  externalId: string
  threadRef: string
  author: string
  authorAddress: string
  sentAt: Date
  subject?: string
  text: string
  url?: string
  fromMe: boolean
  labels?: string[]
  headers?: Record<string, string>
}

export type WorkKind = 'code' | 'doc' | 'reply' | 'other'

export type WorkStatus = 'new' | 'in_progress' | 'checking' | 'done' | 'dismissed'

export interface RequestCandidate {
  externalId: string
  isRequest: boolean
  ask: string
  requesterName: string
  dueAt: string | null
  kind: WorkKind
  jiraKeys: string[]
}

export interface Criterion {
  id: string
  text: string
  sourceQuote: string
  status: 'unchecked' | 'met' | 'unmet' | 'unclear'
  evidence?: string
  explanation?: string
}

export interface Decision {
  text: string
  sourceQuote: string
}

export interface BriefDraft {
  title: string
  ask: string
  dueAt: string | null
  kind: WorkKind
  criteria: { text: string; sourceQuote: string }[]
  decisions: { text: string; sourceQuote: string }[]
}

export interface CheckEvidence {
  diff: string
  testOutput?: string
  notes?: string
}

export interface CheckResult {
  criteria: {
    id: string
    status: Criterion['status']
    evidence?: string
    explanation: string
  }[]
  summary: string
  truncated: boolean
}
