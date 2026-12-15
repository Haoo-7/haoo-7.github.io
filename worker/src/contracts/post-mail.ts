import { z } from 'zod';
import { ArticleSlugSchema } from './engagement';

export const PostFeedSchema = z.object({
  builtAt: z.number().int().positive(),
  posts: z.array(z.object({
    slug: ArticleSlugSchema,
    title: z.string().min(1),
    description: z.string(),
    titleEn: z.string().optional(),
    dekEn: z.string().optional(),
  })),
});

export type PostFeed = z.infer<typeof PostFeedSchema>;
export type Delivery = { id: number; slug: string; attempts: number };
export type Recipient = { email: string; lang: 'en' | 'zh' };
export type SendMail = (message: { email: string; subject: string; text: string; key?: string }) => Promise<void>;
