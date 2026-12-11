import { z } from 'zod';

export const NowCategorySchema = z.enum(['Making', 'Reading', 'History', 'Game', 'Life']);
export const NowStatusSchema = z.enum(['live', 'archived']);
export const NowListStatusSchema = z.union([NowStatusSchema, z.literal('all')]);
export const NowIdSchema = z.int().positive();

export const NowTagsSchema = z.array(z.string().trim().max(24)).max(5)
  .transform((tags) => [...new Set(tags.filter(Boolean))]);

function isSafeNowLink(value: string): boolean {
  // Browsers normalize backslashes and strip some control characters in URLs.
  if (/[\x00-\x1f\x7f\\]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//');
  if (!/^https?:\/\/[^/?#\s]/i.test(value)) return false;
  return URL.canParse(value);
}

const nowLinkUrl = z.string().trim().max(500)
  .refine((value) => value === '' || isSafeNowLink(value))
  .transform((value) => value || null).nullable();

const nowLinkLabel = z.string().trim().max(40)
  .transform((value) => value || null).nullable();

export const NowLinkUrlSchema = nowLinkUrl.optional();
export const NowLinkLabelSchema = nowLinkLabel.optional();

const nowEntryFields = z.object({
  category: NowCategorySchema,
  tags: NowTagsSchema,
  text: z.string().trim().min(1).max(200),
  linkUrl: NowLinkUrlSchema,
  linkLabel: NowLinkLabelSchema,
  pinned: z.boolean(),
}).strict();

export const CreateNowEntryInputSchema = nowEntryFields.extend({
  category: NowCategorySchema.default('Life'),
  tags: NowTagsSchema.default([]),
  pinned: z.boolean().default(false),
});

export const UpdateNowEntryInputSchema = nowEntryFields.extend({ status: NowStatusSchema }).partial()
  .refine((input) => Object.values(input).some((value) => value !== undefined));

export const ReorderNowEntriesInputSchema = z.object({
  status: NowStatusSchema.default('live'),
  ids: z.array(NowIdSchema).min(1).max(100).refine((ids) => new Set(ids).size === ids.length),
}).strict();

export const NowEntrySchema = nowEntryFields.extend({
  id: NowIdSchema,
  // On output these fields are always present, even when unset.
  linkUrl: nowLinkUrl,
  linkLabel: nowLinkLabel,
  status: NowStatusSchema,
  sortOrder: z.int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type NowEntry = z.infer<typeof NowEntrySchema>;
export type NowListStatus = z.infer<typeof NowListStatusSchema>;
export type CreateNowEntryInput = z.infer<typeof CreateNowEntryInputSchema>;
export type UpdateNowEntryInput = z.infer<typeof UpdateNowEntryInputSchema>;
export type ReorderNowEntriesInput = z.infer<typeof ReorderNowEntriesInputSchema>;
export type NowList = { updatedAt: string | null; entries: NowEntry[] };
