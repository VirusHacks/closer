export type EvidenceKind = 'measured' | 'entered' | 'forecast' | 'estimate'

export const EVIDENCE_KIND_LABEL: Record<EvidenceKind, string> = {
  measured: 'Counted from your tickets',
  entered: 'Entered by your team',
  forecast: 'Simulated from your team\u2019s pace',
  estimate: 'Estimated, see the assumption',
}

export type MetricId =
  | 'target.chance'
  | 'date.safe'
  | 'date.even'
  | 'work.left'
  | 'work.pace'
  | 'cost.overChance'
  | 'cost.p85'
  | 'cost.p50'
  | 'cost.weekly'
  | 'cost.toDate'
  | 'cost.budget'
  | 'promise.chance'
  | 'plan.chanceAfter'
  | 'plan.costChange'
  | 'quality.openBugs'
  | 'work.urgentUnassigned'
  | 'team.finished'
  | 'team.load'

export interface EvidenceInput {
  label: string
  display: string
  href?: string
}

interface EvidenceBase {
  id: MetricId
  label: string
  meaning: string
}

export interface KnownEvidence extends EvidenceBase {
  known: true
  kind: EvidenceKind
  value: number | string
  display: string
  inputs: EvidenceInput[]
  method: string
  asOf: string
  limits: string[]
  source: {
    eventId?: string
    chainId?: string
    inputsHash?: string
    table?: string
  }
}

export interface UnknownEvidence extends EvidenceBase {
  known: false
  reason: string
  fix?: { label: string; href: string }
}

export type Evidence = KnownEvidence | UnknownEvidence
