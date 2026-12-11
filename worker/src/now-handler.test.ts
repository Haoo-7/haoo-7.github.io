import { describe, expect, it } from 'vitest';
import { AdminNowHandler } from './now-handler';
import { createFixture } from './testing/fixtures';

function adminNow() {
  return new AdminNowHandler(createFixture().repository);
}

function json(body: unknown): Request {
  return new Request('http://localhost/api/admin/now', { method: 'POST', body: JSON.stringify(body) });
}

async function expectValidation(response: Response) {
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR', recoverable: true } });
}

describe('Now request validation', () => {
  it.each([
    'javascript:alert(1)', 'data:text/html,content', 'vbscript:msgbox(1)', '//example.org',
    '/\\example.org', '/\t/example.org', 'https:///example.org', 'relative/path',
  ])('rejects unsafe or unsupported URL %j', async (linkUrl) => {
    const handler = adminNow();
    await expectValidation(await handler.create(json({ text: 'Reading', linkUrl })));
    await expectValidation(await handler.update(json({ linkUrl }), '1'));
  });

  it.each(['https://example.org/notes', 'http://example.org/notes', '/writing/post?x=1#notes'])(
    'accepts and trims supported URL %s', async (linkUrl) => {
      const response = await adminNow().create(json({ text: 'Reading', linkUrl: ` ${linkUrl} ` }));
      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({ success: true, data: { entry: { linkUrl } } });
    },
  );

  it('rejects malformed JSON, empty updates, unknown fields and out-of-bounds content', async () => {
    const handler = adminNow();
    await expectValidation(await handler.create(new Request('http://localhost/api/admin/now', { method: 'POST', body: '{' })));
    await expectValidation(await handler.update(json({}), '1'));
    await expectValidation(await handler.update(json({ status: 'deleted' }), '1'));
    await expectValidation(await handler.list(new URL('http://localhost/api/admin/now?status=pending')));
    for (const body of [
      { text: ' ' }, { text: 'a'.repeat(201) }, { category: 'Work' }, { tags: [12] },
      { tags: ['t'.repeat(25)] }, { tags: ['a', 'b', 'c', 'd', 'e', 'f'] },
      { linkLabel: 'a'.repeat(41) }, { linkUrl: '/' + 'x'.repeat(500) }, { pinned: 1 }, { status: 'archived' },
    ]) {
      await expectValidation(await handler.create(json({ text: 'Reading', ...body })));
    }
  });

  it('requires unique positive safe integers and at most 100 reorder IDs', async () => {
    const handler = adminNow();
    await handler.create(json({ text: 'Reading' }));
    for (const ids of [[], [1, 1], [0], [-1], [1.5], ['1'], [Number.MAX_SAFE_INTEGER + 1],
      Array.from({ length: 101 }, (_, index) => index + 1)]) {
      await expectValidation(await handler.reorder(json({ ids })));
    }
    await expectValidation(await handler.reorder(json({ status: 'all', ids: [1] })));
    const valid = await handler.reorder(json({ ids: [1] }));
    expect(valid.status).toBe(200);
    expect(await valid.json()).toMatchObject({ success: true, data: { entries: [{ id: 1, sortOrder: 0 }] } });
  });
});
