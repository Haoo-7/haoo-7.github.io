import { z } from 'zod';

export const AiCommentSchema = z.object({
  slug: z.string(),
  displayName: z.string(),
  content: z.string(),
});

export const AiCandidateSchema = AiCommentSchema.extend({
  commentId: z.int().positive(),
  attempts: z.int().min(0).max(2),
});
export type AiCandidate = z.infer<typeof AiCandidateSchema>;

export const AiDecisionSchema = z.strictObject({
  decision: z.enum(['approve', 'reject', 'unsure']),
  confidence: z.number().finite().min(0).max(1),
  reason: z.string().min(1).max(200).refine((text) => text.trim().length > 0 && !/[<>\p{Cc}]/u.test(text)),
});
const aiThresholds = { approve: 0.85, reject: 0.90 };

// Only accept a completed first choice. Never fall back to another field on truncation.
const AiEnvelopeSchema = z.union([
  z.object({
    choices: z.array(z.object({
      finish_reason: z.literal('stop').optional(),
      message: z.object({ content: z.unknown() }),
    })).length(1),
  }).transform(({ choices }) => choices[0].message.content),
  z.object({ choices: z.never().optional(), response: z.unknown(), finish_reason: z.literal('stop').optional() })
    .transform(({ response }) => response),
  z.string(),
  AiDecisionSchema,
]);

export function parseAiDecision(output: unknown) {
  const payload = AiEnvelopeSchema.parse(output);
  const result = AiDecisionSchema.parse(typeof payload === 'string' ? JSON.parse(payload) : payload);
  const { decision, confidence } = result;
  if (decision === 'unsure' || confidence < aiThresholds[decision]) {
    return { ...result, decision: 'unsure' as const };
  }
  return { ...result, decision };
}

const AiErrorSchema = z.object({
  decision: z.literal('error'),
  confidence: z.null(),
  reason: z.literal(''),
  lastError: z.enum(['request failed', 'request timed out', 'invalid AI response']),
});
export type AiError = z.infer<typeof AiErrorSchema>;

export const AiClaimSchema = z.object({
  decision: z.literal('claimed'),
  attempts: z.int().min(1).max(3),
  model: z.string().min(1),
});
const AiReviewMetadataSchema = AiClaimSchema.omit({ decision: true });
export const AiActionReviewSchema = AiReviewMetadataSchema.extend({
  ...AiDecisionSchema.shape,
  decision: z.enum(['approve', 'reject']),
}).refine(({ decision, confidence }) => confidence >= aiThresholds[decision]);
export type AiActionReview = z.infer<typeof AiActionReviewSchema>;

export const AiPendingReviewSchema = z.discriminatedUnion('decision', [
  AiReviewMetadataSchema.extend({ ...AiDecisionSchema.shape, decision: z.literal('unsure') }),
  AiReviewMetadataSchema.extend(AiErrorSchema.shape),
]);
export type AiPendingReview = z.infer<typeof AiPendingReviewSchema>;
