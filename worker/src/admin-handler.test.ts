import { describe, expect, it, vi } from 'vitest';
import { AdminModerationHandler, type AdminRepository } from './admin-handler';

const command = { commentId: 7, action: 'approve', adminId: 'local-admin' } as const;

function createHandler() {
  const repository = {
    listComments: vi.fn<AdminRepository['listComments']>(),
    moderateComment: vi.fn<AdminRepository['moderateComment']>(),
  };
  return { repository, handler: new AdminModerationHandler(repository) };
}

describe('AdminModerationHandler', () => {
  it('delegates the action, audit identity and expected status in one call', async () => {
    const { repository, handler } = createHandler();
    const comment = {
      id: 7, slug: 'post', status: 'approved', displayName: '读者', content: '评论',
      contentHtml: '<p>评论</p>', createdAt: '2026-11-01T00:00:00.000Z',
    } as const;
    repository.moderateComment.mockResolvedValue({ comment });
    const conditionalCommand = { ...command, expectedStatus: 'pending' } as const;

    await expect(handler.moderate(conditionalCommand)).resolves.toEqual({ success: true, data: { comment } });
    expect(repository.moderateComment).toHaveBeenCalledExactlyOnceWith(conditionalCommand);
  });

  it('uses a conflict for a stale conditional action and 404 for a missing legacy action', async () => {
    const { repository, handler } = createHandler();
    repository.moderateComment.mockResolvedValue(null);

    await expect(handler.moderate({ ...command, expectedStatus: 'pending' })).resolves.toMatchObject({
      success: false, error: { code: 'MODERATION_CONFLICT', message: expect.stringContaining('刷新列表') },
    });
    await expect(handler.moderate(command)).resolves.toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
  });
});
