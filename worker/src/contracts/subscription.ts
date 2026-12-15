import { z } from 'zod';
import { EmailSchema, EngagementFailureSchema } from './engagement';

export const SubscriptionRequestSchema = z.strictObject({
  email: EmailSchema,
  lang: z.enum(['en', 'zh']),
  turnstileToken: z.string().max(2048).optional(),
});

export const SubscriptionTokenSchema = z.strictObject({
  token: z.string().min(1).max(256),
});

export const SubscriptionResultSchema = z.discriminatedUnion('success', [
  z.object({ success: z.literal(true), data: z.strictObject({ devToken: z.string().optional() }) }),
  EngagementFailureSchema,
]);

export type SubscriptionRequest = z.infer<typeof SubscriptionRequestSchema>;
export type SubscriptionResult = z.infer<typeof SubscriptionResultSchema>;
