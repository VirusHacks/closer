import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { DepartmentRole, NetworkEventType, NetworkRole } from '@prisma/client'
import {
  ArbitratedPayloadSchema,
  CritiquePostedPayloadSchema,
  ExpertRoleSchema,
  RoutedPayloadSchema,
} from './negotiation/schemas'

export const RiskBandSchema = z.enum(['safe', 'watch', 'at_risk'])

export const OptionKindSchema = z.enum([
  'REDUCE_SCOPE',
  'ADD_PEOPLE',
  'OVERTIME',
  'CHANGE_ORDER',
  'RISK_CHECK',
])

export type OptionKind = z.infer<typeof OptionKindSchema>

export const ForecastUpdatedPayloadSchema = z.object({
  scopeLabel: z.string(),
  remainingItems: z.number().int().nonnegative(),
  weeklyMean: z.number().nonnegative(),
  historyWeeks: z.number().int().nonnegative(),
  status: z.string(),
  targetDate: z.string().nullable(),
  onTimeProbability: z.number().min(0).max(1).nullable(),
  p50Date: z.string(),
  p85Date: z.string(),
  p95Date: z.string(),
  riskBand: RiskBandSchema.nullable(),
  budget: z.number().nullable(),
  overBudgetProbability: z.number().min(0).max(1).nullable(),
  totalCostP50: z.number(),
  totalCostP85: z.number(),
  weeklyRunRate: z.number(),
  contractValue: z.number().nullable(),
  marginP85: z.number().nullable(),
  contractType: z.string(),
  calibrationObservations: z.number().int().nonnegative().nullable(),
  runs: z.number().int().positive().optional(),
  calibrationApplied: z.boolean().optional(),
  typicalStretch: z.number().nullable().optional(),
  backfilledShare: z.number().min(0).max(1).optional(),
  warnings: z.array(z.string()).optional(),
  economicsSources: z
    .object({
      teamSize: z.string(),
      weeklyTeamCost: z.string(),
      costToDate: z.string(),
      budget: z.string(),
      contractValue: z.string(),
    })
    .optional(),
  confidence: z.string().optional(),
  scopeGrowthModelled: z.boolean().optional(),
  inputsSummary: z.object({
    remainingItems: z.number().int().nonnegative(),
    weeklyThroughput: z.array(z.number()),
    teamSize: z.number().int().positive(),
    weeklyRunRate: z.number(),
    budget: z.number().nullable(),
    targetDate: z.string().nullable(),
  }),
})

export const RiskRaisedPayloadSchema = z.object({
  targetDate: z.string().nullable(),
  onTimeProbability: z.number().min(0).max(1).nullable(),
  previousOnTimeProbability: z.number().min(0).max(1).nullable(),
  riskBand: RiskBandSchema.nullable(),
  previousRiskBand: RiskBandSchema.nullable(),
  reasons: z.array(z.string()).min(1),
  remainingItems: z.number().int().nonnegative(),
  safeDate: z.string(),
})

export const OptionProposedPayloadSchema = z.object({
  optionId: z.string(),
  name: z.string(),
  summary: z.string(),
  kind: OptionKindSchema,
  recommended: z.boolean(),
  isRiskCheck: z.boolean(),
  onTimeBefore: z.number().min(0).max(1).nullable(),
  onTimeAfter: z.number().min(0).max(1).nullable(),
  onTimeDelta: z.number().nullable(),
  safeDateBefore: z.string(),
  safeDateAfter: z.string(),
  p85DaysDelta: z.number(),
  costDelta: z.number(),
  marginDelta: z.number().nullable(),
  totalCostP85: z.number(),
  overBudgetProbability: z.number().min(0).max(1).nullable(),
  parameters: z.object({
    cutItems: z.number().int().nonnegative().optional(),
    addPeople: z.number().int().nonnegative().optional(),
    weeklyCostPerPerson: z.number().nonnegative().optional(),
    overtimeShare: z.number().min(0).max(1).optional(),
    overtimeWeeks: z.number().int().nonnegative().optional(),
    changeOrderRevenue: z.number().nonnegative().optional(),
  }),
  targetIssueIds: z.array(z.string()).optional(),
  targetIssuesPreview: z
    .array(
      z.object({
        id: z.string(),
        number: z.number().int(),
        title: z.string(),
        priority: z.string(),
        assigneeName: z.string().nullable(),
      })
    )
    .optional(),
  assumptions: z.array(z.string()),
  resourceHints: z
    .array(
      z.object({
        title: z.string(),
        type: z.string(),
        confidence: z.number(),
      })
    )
    .optional(),
})

export const CostAssessedPayloadSchema = z.object({
  budget: z.number().nullable(),
  costToDate: z.number(),
  totalCostP50: z.number(),
  totalCostP85: z.number(),
  overBudgetProbability: z.number().min(0).max(1).nullable(),
  weeklyRunRate: z.number(),
  contractValue: z.number().nullable(),
  contractType: z.string(),
  marginP85: z.number().nullable(),
  options: z.array(
    z.object({
      optionId: z.string(),
      name: z.string(),
      isRiskCheck: z.boolean(),
      costDelta: z.number(),
      marginDelta: z.number().nullable(),
      totalCostP85: z.number(),
      overBudgetProbability: z.number().min(0).max(1).nullable(),
    })
  ),
  alerts: z.array(z.string()),
})

export const CommitmentItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  committedTo: z.string(),
  committedDate: z.string(),
  onTimeProbability: z.number().min(0).max(1),
  riskLevel: z.string(),
  status: z.string(),
  atRisk: z.boolean(),
})

export const CommitmentAssessedPayloadSchema = z.object({
  safeDate: z.string(),
  likelyDate: z.string(),
  targetDate: z.string().nullable(),
  targetOnTimeProbability: z.number().min(0).max(1).nullable(),
  targetAtRisk: z.boolean(),
  commitments: z.array(CommitmentItemSchema),
  atRiskCount: z.number().int().nonnegative(),
})

export const StatusPublishedPayloadSchema = z.object({
  headline: z.string(),
  facts: z.tuple([z.string(), z.string(), z.string()]),
  riskBand: RiskBandSchema.nullable(),
  phrasedByLlm: z.boolean(),
  llmProvider: z.string().nullable(),
  targetDate: z.string().nullable(),
  onTimeProbability: z.number().min(0).max(1).nullable(),
  safeDate: z.string(),
  remainingItems: z.number().int().nonnegative(),
  overBudgetProbability: z.number().min(0).max(1).nullable(),
  pendingDecisionsCount: z.number().int().nonnegative(),
})

export const DecisionEventPayloadSchema = z.object({
  decisionId: z.string(),
  optionId: z.string(),
  title: z.string(),
  kind: OptionKindSchema,
  actorId: z.string(),
  note: z.string().nullable().optional(),
  summary: z.string(),
  affectedIssueCount: z.number().int().nonnegative().optional(),
})

export const WorkChangedIssueSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  title: z.string(),
  priority: z.string(),
  previousSprintName: z.string().nullable(),
  newSprintName: z.string().nullable(),
})

export const WorkChangedPayloadSchema = z.object({
  decisionId: z.string(),
  action: z.enum([
    'MOVED_TO_NEXT_RELEASE',
    'ALLOCATION_ADDED',
    'OVERTIME_SCHEDULED',
    'CHANGE_ORDER_RECORDED',
    'RESTORED',
  ]),
  targetSprintName: z.string().nullable().optional(),
  summary: z.string(),
  totalAffectedIssues: z.number().int().nonnegative(),
  byDeveloper: z.array(
    z.object({
      userId: z.string().nullable(),
      userName: z.string(),
      issues: z.array(WorkChangedIssueSchema),
    })
  ),
})

export const CounterProposedPayloadSchema = OptionProposedPayloadSchema.extend({
  proposedBy: ExpertRoleSchema,
  inResponseTo: z.string(),
  rationale: z.string(),
  candidatesTried: z.array(z.object({ cutItems: z.number().int(), onTimeAfter: z.number().nullable() })),
})

export const PAYLOAD_SCHEMAS = {
  FORECAST_UPDATED: ForecastUpdatedPayloadSchema,
  RISK_RAISED: RiskRaisedPayloadSchema,
  OPTION_PROPOSED: OptionProposedPayloadSchema,
  COST_ASSESSED: CostAssessedPayloadSchema,
  COMMITMENT_ASSESSED: CommitmentAssessedPayloadSchema,
  STATUS_PUBLISHED: StatusPublishedPayloadSchema,
  DECISION_APPROVED: DecisionEventPayloadSchema,
  DECISION_REJECTED: DecisionEventPayloadSchema,
  DECISION_APPLIED: DecisionEventPayloadSchema,
  DECISION_UNDONE: DecisionEventPayloadSchema,
  WORK_CHANGED: WorkChangedPayloadSchema,
  ROUTED: RoutedPayloadSchema,
  CRITIQUE_POSTED: CritiquePostedPayloadSchema,
  COUNTER_PROPOSED: CounterProposedPayloadSchema,
  ARBITRATED: ArbitratedPayloadSchema,
} as const satisfies Record<NetworkEventType, z.ZodTypeAny>

export type NetworkPayloadMap = {
  [K in NetworkEventType]: z.infer<(typeof PAYLOAD_SCHEMAS)[K]>
}

export interface NetworkEventDraft<T extends NetworkEventType = NetworkEventType> {
  type: T
  source: NetworkRole
  audience: DepartmentRole[]
  title: string
  payload: NetworkPayloadMap[T]
  causedByKey?: string
  key?: string
  decisionId?: string
  actorId?: string
}

export interface StoredNetworkEvent<T extends NetworkEventType = NetworkEventType> {
  id: string
  projectId: string
  chainId: string
  causedById: string | null
  type: T
  source: NetworkRole
  audience: DepartmentRole[]
  title: string
  payload: NetworkPayloadMap[T]
  inputsHash: string
  decisionId: string | null
  actorId: string | null
  createdAt: string
}

export function parseEventPayload<T extends NetworkEventType>(
  type: T,
  payload: unknown
): NetworkPayloadMap[T] {
  const schema = PAYLOAD_SCHEMAS[type]
  return schema.parse(payload) as NetworkPayloadMap[T]
}

export function computeInputsHash(inputs: unknown): string {
  return createHash('sha256').update(JSON.stringify(inputs)).digest('hex').slice(0, 24)
}
