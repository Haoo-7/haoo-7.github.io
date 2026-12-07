import type { ModerateCommentInput, ModerationStatus } from './contracts/engagement';

export interface ModerationComment {
  id: number;
  slug: string;
  status: ModerationStatus;
  displayName: string;
  content: string;
  contentHtml: string;
  createdAt: string;
}

export interface ModerationCommand extends ModerateCommentInput {
  commentId: number;
  adminId: string;
}

type ModerationChange = { comment: ModerationComment } | { deleted: true };

export interface AdminRepository {
  listComments(input: { status: ModerationStatus; limit: number; cursor?: number }): Promise<{
    comments: ModerationComment[];
    nextCursor: string | null;
  }>;
  moderateComment(input: ModerationCommand): Promise<ModerationChange | null>;
}

type ModerationResult =
  | { success: true; data: ModerationChange }
  | { success: false; error: { code: 'NOT_FOUND' | 'MODERATION_CONFLICT' | 'DATABASE_ERROR'; message: string; recoverable: boolean } };

export class AdminModerationHandler {
  constructor(private readonly repository: AdminRepository) {}

  async list(status: ModerationStatus, limit: number, cursor?: number) {
    return this.repository.listComments({ status, limit, cursor });
  }

  async moderate(input: ModerationCommand): Promise<ModerationResult> {
    try {
      const result = await this.repository.moderateComment(input);
      if (result) return { success: true, data: result };
      if (input.expectedStatus !== undefined) {
        return {
          success: false,
          error: { code: 'MODERATION_CONFLICT', message: '评论状态已变化或评论已删除，请点击 Refresh 刷新列表后再操作。', recoverable: true },
        };
      }
      return { success: false, error: { code: 'NOT_FOUND', message: '评论不存在。', recoverable: false } };
    } catch {
      return {
        success: false,
        error: { code: 'DATABASE_ERROR', message: '审核操作暂时无法完成。', recoverable: true },
      };
    }
  }
}
