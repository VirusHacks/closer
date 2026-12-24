import { z } from 'zod'

export const ExpertRoleSchema = z.enum(['DELIVERY', 'COST', 'CAPACITY', 'QUALITY', 'COMMITMENT'])
export type ExpertRole = z.infer<typeof ExpertRoleSchema>
export const StanceSchema = z.enum(['support', 'neutral', 'object'])
export type Stance = z.infer<typeof StanceSchema>

export const RoutedPayloadSchema = z.object({
  trigger: z.string(),
  signals: z.array(z.object({ key: z.string(), label: z.string(), value: z.string() })),
  experts: z.array(z.object({ role: ExpertRoleSchema, weight: z.number().min(0).max(2), reason: z.string() })),
  skipped: z.array(z.object({ role: ExpertRoleSchema, reason: z.string() })),
})

export const CritiqueSchema = z.object({
  planId: z.string(),
  planName: z.string(),
  round: z.union([z.literal(1), z.literal(2)]),
  stance: StanceSchema,
  score: z.number().min(-1).max(1),
  reason: z.string(),
  veto: z.boolean(),
})
export type Critique = z.infer<typeof CritiqueSchema>

export const CritiquePostedPayloadSchema = z.object({
  role: ExpertRoleSchema,
  objective: z.string(),
  critiques: z.array(CritiqueSchema),
})

export const ArbitratedPayloadSchema = z.object({
  winnerPlanId: z.string().nullable(),
  winnerName: z.string().nullable(),
  rationale: z.string(),
  ranking: z.array(
    z.object({
      planId: z.string(),
      planName: z.string(),
      utility: z.number(),
      supports: z.array(ExpertRoleSchema),
      objections: z.array(ExpertRoleSchema),
      vetoedBy: ExpertRoleSchema.nullable(),
      proposedBy: z.string(),
    }),
  ),
  weights: z.array(
    z.object({
      role: ExpertRoleSchema,
      weight: z.number(),
      routerWeight: z.number(),
      sampledTrust: z.number(),
      trustMean: z.number(),
      agreed: z.number().int().nonnegative(),
      overruled: z.number().int().nonnegative(),
    }),
  ),
  decisionsLearnedFrom: z.number().int().nonnegative(),
  seed: z.string(),
})
