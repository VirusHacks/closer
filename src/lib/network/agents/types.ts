import type { ForecastDTO, OptionsComparisonDTO } from '@/lib/forecast/service'
import type { GeneratedRecommendation } from '@/lib/resource-allocation/types'
import type { NetworkRiskBand } from '../constants'

export interface CandidateIssue {
  id: string
  number: number
  title: string
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  status: string
  createdAt: string
  sprintId: string | null
  sprintName: string | null
  assigneeId: string | null
  assigneeName: string | null
  /** Issue type (BUG, TASK, ...), used by the Quality expert. */
  type?: string
}

export interface CommitmentSnapshot {
  id: string
  targetTitle: string
  committedTo: string
  committedDate: string
  onTimeProbability: number
  riskLevel: string
  status: string
}

export interface PreviousForecastSnapshot {
  onTimeProbability: number | null
  riskBand: NetworkRiskBand | null
  inputsHash: string
  createdAt: string
}

export interface AgentRunContext {
  projectId: string
  projectName: string
  forecast: ForecastDTO
  comparison: OptionsComparisonDTO | null
  previousForecast: PreviousForecastSnapshot | null
  /** Open issues in current scope, used to pick exact N lowest-priority items to defer. */
  openIssues: CandidateIssue[]
  commitments: CommitmentSnapshot[]
  /** Optional Thompson-sampled resource allocation recommendations. */
  resourceRecommendations: GeneratedRecommendation[]
  /** Average weekly cost per person for ADD_PEOPLE parameter capture. */
  weeklyCostPerPerson: number
  teamSize: number
  pendingDecisionsCount: number
}
