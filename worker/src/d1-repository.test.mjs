import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { D1EngagementRepository } from './d1-repository';
import { PostMailHandler } from './post-mail-handler';
import { D1PostMailRepository } from './post-mail-repository';
import worker, { handleApiRequest } from './index';
import { hmacSha256, sha256 } from './verification';
import { WechatVerificationHandler } from './wechat-verification-handler';
import { apiRequest, messageXml, postJson, SECRET, signedWechatUrl, VISITOR_ID, WECHAT_TOKEN } from './testing/fixtures';

// 用 SQLite 执行原始仓储 SQL，只适配测试所需的 D1 方法。
function sqliteD1(sqlite) {
  return {
    prepare(sql) {
      let values = [];
      return {
        bind(...input) { values = input; return this; },
        async first(column) {
          const row = sqlite.prepare(sql).get(...values);
          return column ? row?.[column] ?? null : row ?? null;
        },
        all() { return { results: sqlite.prepare(sql).all(...values), success: true }; },
        async run() {
          const result = sqlite.prepare(sql).run(...values);
          return { success: true, meta: { changes: Number(result.changes) } };
        },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        // D1 batch serializes statements and returns rows from RETURNING.
        const results = statements.map((statement) => statement.all());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function openDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const directory = new URL('../migrations/', import.meta.url);
  for (const file of readdirSync(directory).filter((name) => name.endsWith('.sql')).sort()) {
    sqlite.exec(readFileSync(new URL(file, directory), 'utf8'));
  }
  return sqlite;
}

describe('D1 公众号仓储 SQL', () => {
  let sqlite;
  let repository;
  const now = Date.now();
  const challenge = (digest, code = '123456', expiresAt = now + 600_000) => ({
    challengeDigest: digest, code, visitorId: VISITOR_ID, identityHmac: null, expiresAt, createdAt: now,
  });

  beforeEach(() => {
    sqlite = openDatabase();
    repository = new D1EngagementRepository(sqliteD1(sqlite));
  });
  afterEach(() => sqlite.close());

  it('迁移可执行，新挑战表含指定字段与三个索引', () => {
    const columns = sqlite.prepare('PRAGMA table_info(wechat_verification_challenges)').all();
    expect(columns.map((row) => row.name)).toEqual(['challenge_digest', 'code', 'visitor_id', 'identity_hmac', 'expires_at', 'created_at']);
    const indexes = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'wechat_challenges_%'").all();
    expect(indexes).toHaveLength(3);
  });

  it('限流为滚动 10 分钟窗口，同毫秒和并发均只允许 5 次', async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => repository.consumeWechatAllowance(VISITOR_ID, now)));
    expect(results.filter(Boolean)).toHaveLength(5);
    expect(await repository.consumeWechatAllowance(VISITOR_ID, now + 599_999)).toBe(false);
    expect(await repository.consumeWechatAllowance(VISITOR_ID, now + 600_000)).toBe(true);
    expect(await repository.consumeWechatAllowance(crypto.randomUUID(), now)).toBe(true);
  });

  it('并发签发只写入一个相同的有效验证码，过期后可复用', async () => {
    expect(await Promise.all([
      repository.saveWechatChallenge(challenge('first'), now),
      repository.saveWechatChallenge(challenge('second'), now),
    ])).toEqual([true, false]);
    expect(await repository.saveWechatChallenge(challenge('second', '123456', now + 1_200_000), now + 600_000)).toBe(true);
  });

  it('认领是原子的，同一身份可重试，其他身份及过期码不允许', async () => {
    await repository.saveWechatChallenge(challenge('first'), now);
    expect(await repository.claimWechatCode('123456', 'identity-a', now)).toBe(true);
    expect(await repository.claimWechatCode('123456', 'identity-a', now)).toBe(true);
    expect(await repository.claimWechatCode('123456', 'identity-b', now)).toBe(false);
    expect(await repository.claimWechatCode('123456', 'identity-a', now + 600_000)).toBe(false);
    expect((await repository.getWechatChallenge('first'))?.identityHmac).toBe('identity-a');
  });

  it('未验证不能消费，已验证挑战只能被并发轮询消费一次', async () => {
    await repository.saveWechatChallenge(challenge('first'), now);
    expect(await repository.consumeWechatChallenge('first', now)).toBeNull();
    await repository.claimWechatCode('123456', 'identity-a', now);
    const results = await Promise.all([repository.consumeWechatChallenge('first', now), repository.consumeWechatChallenge('first', now)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await repository.getWechatChallenge('first')).toBeNull();
  });

  it('领取会话并删掉挑战后仍累计 start 限流', async () => {
    const handler = new WechatVerificationHandler(repository, repository, { secret: SECRET, now: () => now });
    for (let count = 0; count < 5; count += 1) {
      const result = await handler.start(VISITOR_ID);
      if (!result.success) throw new Error('签发失败');
      expect(await handler.verifyMessage(result.data.code, 'reader')).toBe(true);
      expect(await handler.status(result.data.challengeId)).toMatchObject({ success: true, data: { verified: true } });
    }
    expect(await handler.start(VISITOR_ID)).toMatchObject({ error: { code: 'RATE_LIMITED' } });
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM comment_verification_sessions').get()?.count).toBe(5);
  });

  it('真实 SQL 完成 start → 微信回调 → 轮询 → Bearer 发评论', async () => {
    const context = { repository, verificationRepository: repository, wechatRepository: repository,
      wechatToken: WECHAT_TOKEN, emailHmacSecret: SECRET, environment: 'development' };
    const started = await handleApiRequest(postJson('/api/comments/verification/wechat/start'), context);
    const { data } = await started.json();
    const callback = await handleApiRequest(new Request(await signedWechatUrl(), { method: 'POST', body: messageXml({ content: data.code }) }), context);
    expect(await callback.text()).toContain('验证成功');
    const polls = await Promise.all(Array.from({ length: 2 }, () => handleApiRequest(
      postJson('/api/comments/verification/wechat/status', { challengeId: data.challengeId }), context,
    )));
    expect(polls.map((response) => response.status).sort()).toEqual([200, 400]);
    const result = await polls.find((response) => response.status === 200).json();
    const request = postJson('/api/posts/test-post/comments', { displayName: '读者', content: '真实数据库评论' });
    request.headers.set('Authorization', `Bearer ${result.data.sessionToken}`);
    expect((await handleApiRequest(request, context)).status).toBe(201);
    expect(sqlite.prepare('SELECT email_hmac FROM comments').get()?.email_hmac).toBe(await hmacSha256(SECRET, 'wechat:openid-reader'));
    const status = await handleApiRequest(apiRequest('/api/comments/verification/status', { headers: { Authorization: `Bearer ${result.data.sessionToken}` } }), context);
    expect(await status.json()).toMatchObject({ data: { verified: true } });
    expect(sqlite.prepare('SELECT token_digest FROM comment_verification_sessions').get()?.token_digest).toBe(await sha256(result.data.sessionToken));
  });

  it('定时清理删除过期挑战、邮箱码与会话，保留仍有效数据', async () => {
    await repository.saveWechatChallenge(challenge('expired', '123456', now), now);
    await repository.saveWechatChallenge(challenge('active', '654321'), now);
    await repository.saveCode({ emailHmac: 'expired', codeDigest: 'digest', expiresAt: now, lastSentAt: now, attempts: 0 });
    await repository.createSession({ emailHmac: 'expired', tokenDigest: 'expired', expiresAt: now });
    await repository.createSession({ emailHmac: 'active', tokenDigest: 'active', expiresAt: now + 600_000 });
    await repository.cleanupExpiredVerification(now);
    expect(await repository.getWechatChallenge('expired')).toBeNull();
    expect(await repository.getWechatChallenge('active')).not.toBeNull();
    expect(await repository.getCode('expired')).toBeNull();
    expect(await repository.getSession('expired')).toBeNull();
    expect(await repository.getSession('active')).not.toBeNull();
  });
});

describe('D1 Now routes', () => {
  let sqlite;
  let env;
  const adminPath = '/api/admin/now';
  const origin = 'https://haoo-7.github.io';

  function admin(path = '', method = 'GET', body) {
    return worker.fetch(new Request(`http://localhost:8787${adminPath}${path}`, {
      method, headers: { Authorization: 'Bearer fixture-admin', Origin: origin, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), env);
  }

  function publicList(requestOrigin = origin) {
    return worker.fetch(apiRequest('/api/now', { headers: { Origin: requestOrigin } }), env);
  }

  async function create(text, fields = {}) {
    const response = await admin('', 'POST', { text, ...fields });
    expect(response.status).toBe(201);
    return (await response.json()).data.entry;
  }

  async function entries(response) {
    expect(response.status).toBe(200);
    return (await response.json()).data.entries;
  }

  beforeEach(() => {
    sqlite = openDatabase();
    env = { DB: sqliteD1(sqlite), LOCAL_ADMIN_ENABLED: 'true', LOCAL_ADMIN_TOKEN: 'fixture-admin' };
  });
  afterEach(() => sqlite.close());

  it('creates at the front, patches only supplied fields, archives, restores and permanently deletes', async () => {
    const first = await create('Sketching', { category: 'Making', tags: [' ink ', '', 'ink'], pinned: true,
      linkUrl: ' /writing/sketch ', linkLabel: ' Sketchbook ' });
    const second = await create('Reading');
    expect(first).toMatchObject({
      id: 1, category: 'Making', tags: ['ink'], text: 'Sketching', linkUrl: '/writing/sketch', linkLabel: 'Sketchbook',
      pinned: true, status: 'live', sortOrder: -1,
    });
    expect(first.createdAt).toBe(new Date(first.createdAt).toISOString());
    expect(first.updatedAt).toBe(first.createdAt);
    expect(second).toMatchObject({ sortOrder: -2, linkUrl: null, linkLabel: null });
    expect((await entries(await publicList())).map(({ id }) => id)).toEqual([first.id, second.id]);

    sqlite.prepare('UPDATE now_entries SET updated_at = ? WHERE id = ?').run('2020-01-01T00:00:00.000Z', first.id);
    const archived = await admin(`/${first.id}`, 'PATCH', { text: 'Sketched', pinned: false, linkUrl: null, status: 'archived' });
    expect(archived.status).toBe(200);
    const archivedEntry = (await archived.json()).data.entry;
    expect(archivedEntry).toMatchObject({
      ...first, text: 'Sketched', pinned: false, linkUrl: null, status: 'archived', updatedAt: expect.any(String),
    });
    expect(archivedEntry.updatedAt > '2020-01-01T00:00:00.000Z').toBe(true);
    expect((await publicList().then((response) => response.json())).data).toEqual({
      updatedAt: second.updatedAt, entries: [second],
    });
    expect(await entries(await admin('?status=archived'))).toEqual([archivedEntry]);
    expect(await entries(await admin('?status=all'))).toEqual([second, archivedEntry]);
    expect((await admin(`/${first.id}`, 'PATCH', { status: 'live' })).status).toBe(200);
    expect((await entries(await admin())).map(({ id }) => id)).toEqual([second.id, first.id]);

    const removed = await admin(`/${first.id}`, 'DELETE');
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ success: true, data: { deleted: true } });
    expect(await entries(await admin('?status=all'))).toEqual([second]);
    for (const response of [await admin(`/${first.id}`, 'DELETE'), await admin(`/${first.id}`, 'PATCH', { text: 'Gone' })]) {
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
    }
  });

  it('reorders atomically, rejects missing and wrong-status IDs, and still gives pinned entries precedence', async () => {
    const first = await create('First', { pinned: true });
    const second = await create('Second');
    const third = await create('Third');
    const archived = await create('Archived');
    await admin(`/${archived.id}`, 'PATCH', { status: 'archived' });
    const order = [second.id, third.id, first.id];
    const reordered = await entries(await admin('/reorder', 'POST', { ids: order }));
    expect(reordered.map(({ id, sortOrder }) => [id, sortOrder])).toEqual([
      [second.id, 0], [third.id, 1], [first.id, 2],
    ]);
    const prior = await entries(await admin('?status=all'));
    expect(prior.map(({ id }) => id)).toEqual([first.id, archived.id, second.id, third.id]);
    for (const ids of [[third.id, 999], [third.id, archived.id], [third.id, third.id], [third.id, 0]]) {
      const response = await admin('/reorder', 'POST', { ids });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
      expect(await entries(await admin('?status=all'))).toEqual(prior);
    }
    const archiveOrder = await entries(await admin('/reorder', 'POST', { status: 'archived', ids: [archived.id] }));
    expect(archiveOrder).toMatchObject([{ id: archived.id, sortOrder: 0 }]);
    expect((await entries(await publicList())).map(({ id }) => id)).toEqual([first.id, second.id, third.id]);
  });

  it('returns at most 50 live entries but takes updatedAt from all live entries, with id as the final tiebreak', async () => {
    sqlite.exec(`
      WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 52)
      INSERT INTO now_entries (body, updated_at)
      SELECT 'Fixture', CASE WHEN n = 1 THEN '2030-01-01T00:00:00.000Z' ELSE '2026-01-01T00:00:00.000Z' END
      FROM numbers;
      INSERT INTO now_entries (body, status, updated_at) VALUES ('Hidden', 'archived', '2031-01-01T00:00:00.000Z');
    `);
    const response = await publicList();
    expect(response.status).toBe(200);
    const { data } = await response.json();
    expect(data.updatedAt).toBe('2030-01-01T00:00:00.000Z');
    expect(data.entries.map(({ id }) => id)).toEqual(Array.from({ length: 50 }, (_, index) => 52 - index));
    expect(await entries(await admin())).toHaveLength(52);
  });

  it('blocks unsafe links before persistence and exposes CORS only on the public endpoint', async () => {
    const first = await create('Reading', { linkUrl: 'https://example.org' });
    for (const linkUrl of ['javascript:alert(1)', 'data:text/html,text', '//example.org', '/\\example.org']) {
      const response = await admin(`/${first.id}`, 'PATCH', { linkUrl });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    }
    const publicResponse = await publicList();
    expect(publicResponse.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(publicResponse.headers.get('Cache-Control')).toBe('no-store');
    expect(await entries(publicResponse)).toEqual([first]);
    expect((await publicList('https://other.example')).headers.has('Access-Control-Allow-Origin')).toBe(false);
    const authorized = await admin();
    expect(authorized.status).toBe(200);
    expect(authorized.headers.has('Access-Control-Allow-Origin')).toBe(false);
    const unauthorized = await worker.fetch(apiRequest(adminPath, { headers: { Origin: origin } }), env);
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers.has('Access-Control-Allow-Origin')).toBe(false);
    expect(await unauthorized.json()).toMatchObject({ error: { code: 'ADMIN_UNAUTHORIZED' } });
  });

  it('编辑同一条时列表 Pin/Unpin 同步右侧勾选，保存后置顶与未保存正文同时生效', async () => {
    const created = await create('原始近况');
    const page = await worker.fetch(new Request('http://localhost:8787/admin'), env);
    const pageFetch = (path, init) => worker.fetch(new Request('http://localhost:8787' + path, init), env);
    const { querySelector } = mountAdminPage(await page.text(), pageFetch);
    const settle = () => expect.poll(() => querySelector('#review').ariaBusy, { timeout: 5000 }).toBe('false');
    const row = () => querySelector('#now-entries').children[0];
    const action = (act) => row().children[2].children.find((button) => button.dataset.act === act);
    const save = () => querySelector('#now-editor').dispatch('submit', { preventDefault() {} });
    const persisted = async () => (await entries(await admin()))[0];

    await settle();
    querySelector('#views').children.find((button) => button.dataset.view === 'now').click();
    await settle();
    expect(querySelector('.hero h1').textContent).toBe('最近在忙');
    expect(querySelector('#now-entries').children).toHaveLength(1);
    expect(querySelector('#now-editor-sub').hidden).toBe(true);
    expect(querySelector('#now-status').textContent).toBe('');
    expect(row().querySelector('.cat b').textContent).toBe('生活');

    action('edit').click();
    expect(querySelector('#now-editor-sub').hidden).toBe(false);
    expect(querySelector('#now-status').textContent).toBe('');
    expect(querySelector('#now-pin').checked).toBe(false);
    expect(querySelector('#now-text').value).toBe('原始近况');
    expect(querySelector('#now-cat').value).toBe('Life');
    querySelector('#now-cat').value = 'Making';
    querySelector('#now-text').value = '未保存的新文本';

    action('pin').click();
    await settle();
    expect(querySelector('#now-pin').checked).toBe(true);
    expect(querySelector('#now-cat').value).toBe('Making');
    expect(row().querySelector('.cat b').textContent).toBe('生活');
    expect(querySelector('#now-text').value).toBe('未保存的新文本');
    expect(querySelector('#now-editor-sub').textContent).toMatch(new RegExp('^#' + created.id + ' · \\d{2}/\\d{2} \\d{2}:\\d{2}$'));
    expect(action('pin').textContent).toBe('取消置顶');
    expect(querySelector('#now-status').textContent).toBe('已置顶并保存。');

    save();
    await settle();
    await expect.poll(persisted, { timeout: 5000 }).toMatchObject({ id: created.id, text: '未保存的新文本', category: 'Making', pinned: true });
    expect(row().querySelector('.cat b').textContent).toBe('制作');
    expect(querySelector('#now-status').textContent).toBe('已保存 #' + created.id + '。');
    expect(querySelector('#now-editor-sub').textContent).toBe('#' + created.id + ' · ' + row().querySelector('time').textContent);

    action('pin').click();
    await settle();
    expect(querySelector('#now-pin').checked).toBe(false);
    expect(querySelector('#now-text').value).toBe('未保存的新文本');
    expect(action('pin').textContent).toBe('置顶');

    save();
    await settle();
    await expect.poll(persisted, { timeout: 5000 }).toMatchObject({ id: created.id, text: '未保存的新文本', pinned: false });
    querySelector('#now-cancel').click();
    expect(querySelector('#now-editor-sub').hidden).toBe(true);
    expect(querySelector('#now-editor-sub').textContent).toBe('');
    expect(querySelector('#now-status').textContent).toBe('已取消编辑。');
    querySelector('#views').children.find((button) => button.dataset.view === 'comments').click();
    await settle();
    expect(querySelector('#now-status').textContent).toBe('');
    expect(querySelector('#notice').textContent).toBe('');
  });

  const livePath = adminPath + '?status=live';
  const archivedPath = adminPath + '?status=archived';
  const failure = '本地数据库暂不可用。';

  async function openNowPage(failMethod) {
    const requests = [];
    const page = await worker.fetch(new Request('http://localhost:8787/admin'), env);
    const fetcher = async (path, init) => {
      const request = new Request('http://localhost:8787' + path, init);
      if (!path.startsWith(adminPath)) return worker.fetch(request, env);
      const { method } = request;
      const fail = method === failMethod;
      if (fail) failMethod = undefined;
      const response = fail
        ? Response.json({ success: false, error: { code: 'DATABASE_ERROR', message: failure, recoverable: true } }, { status: 500 })
        : await worker.fetch(request, env);
      requests.push([method, path, response.status]);
      return response;
    };
    const { querySelector } = mountAdminPage(await page.text(), fetcher);
    const settle = () => expect.poll(() => querySelector('#review').ariaBusy).toBe('false');
    await settle();
    querySelector('#views').children.find((button) => button.dataset.view === 'now').click();
    await settle();
    return { querySelector, settle, requests, failOnce(method) { failMethod = method; } };
  }

  it('首次加载失败时新建、取消都保留错误和重试，第二次 GET 显示预存近况', async () => {
    const entry = await create('预存的近况');
    const { querySelector, settle, requests } = await openNowPage('GET');
    const expectFailure = () => {
      expect(querySelector('#now-empty').hidden).toBe(true);
      expect(querySelector('#error').textContent).toBe(failure);
      expect(querySelector('#retry').hidden).toBe(false);
    };
    expectFailure();
    querySelector('#now-new').click();
    expectFailure();
    querySelector('#now-cancel').click();
    expectFailure();
    querySelector('#now-text').value = '尚未发布的草稿';
    querySelector('#now-editor').dispatch('input', { target: querySelector('#now-text') });
    expectFailure();
    expect(requests).toEqual([['GET', livePath, 500]]);
    querySelector('#retry').click();
    await settle();
    expect(requests).toEqual([['GET', livePath, 500], ['GET', livePath, 200]]);
    expect(querySelector('#error').textContent).toBe('');
    expect(querySelector('#retry').hidden).toBe(true);
    expect(querySelector('#now-empty').hidden).toBe(true);
    expect(querySelector('#now-entries').children).toHaveLength(1);
    expect(querySelector('#now-entries').querySelector('.message').textContent).toBe(entry.text);
    expect(querySelector('#now-text').value).toBe('尚未发布的草稿');
  });

  it('切换筛选失败后可点击当前筛选恢复，空状态切换无提示', async () => {
    const { querySelector, settle, requests, failOnce } = await openNowPage();
    expect(querySelector('#now-empty').hidden).toBe(false);
    expect(querySelector('#now-empty').textContent).toBe('暂无近况');
    const archived = querySelector('#now-filters').children[1];
    failOnce('GET');
    archived.click();
    await settle();
    expect(archived.ariaPressed).toBe('true');
    expect(querySelector('#now-empty').hidden).toBe(true);
    expect(querySelector('#error').textContent).toBe(failure);
    archived.click();
    archived.click();
    await settle();
    expect(requests).toEqual([['GET', livePath, 200], ['GET', archivedPath, 500], ['GET', archivedPath, 200]]);
    expect(querySelector('#now-empty').hidden).toBe(false);
    expect(querySelector('#now-empty').textContent).toBe('暂无已归档近况');
    expect(querySelector('#error').textContent).toBe('');
    expect(querySelector('#now-status').textContent).toBe('');
    querySelector('#views').children[0].click();
    await settle();
    for (const [index, label] of ['待审核', '已通过', '已拒绝'].entries()) {
      querySelector('#filters').children[index].click();
      await expect.poll(() => querySelector('#empty-title').textContent).toBe('暂无' + label + '评论');
      expect(querySelector('#empty-title').hidden).toBe(false);
      expect(querySelector('#notice').textContent).toBe('');
    }
  });

  it.each([
    ['取消后输入', true, 'input'],
    ['直接输入', false, 'input'],
    ['直接更改', false, 'change'],
  ])('A 保存失败后%s草稿 B，旧重试不再写入', async (_, cancel, event) => {
    const original = await create('原文 A');
    const { querySelector, settle, requests } = await openNowPage('PATCH');
    const editor = querySelector('#now-editor');
    const field = querySelector('#now-text');
    const retry = querySelector('#retry');
    querySelector('#now-entries').querySelector('[data-act="edit"]').click();
    field.value = '修改 A';
    editor.dispatch('submit', { preventDefault() {} });
    await settle();
    expect(querySelector('#error').textContent).toBe(failure);
    expect(retry.hidden).toBe(false);
    const oldRetry = retry.onclick;
    if (cancel) {
      querySelector('#now-cancel').click();
      expect(retry.onclick).toBeNull();
    }
    field.value = '草稿 B';
    editor.dispatch(event, { target: field });
    expect(querySelector('#error').textContent).toBe('');
    expect(retry.hidden).toBe(true);
    expect(retry.onclick).toBeNull();
    retry.click();
    oldRetry();
    await settle();
    expect(requests.filter(([method]) => method !== 'GET')).toEqual([['PATCH', adminPath + '/' + original.id, 500]]);
    expect(await entries(await admin('?status=all'))).toEqual([original]);
  });

  it('改稿清除校验错误，保存失败后未改稿仍可重试', async () => {
    const { querySelector, settle, requests } = await openNowPage('POST');
    const editor = querySelector('#now-editor');
    editor.dispatch('submit', { preventDefault() {} });
    expect(querySelector('#error').textContent).toBe('请先填写近况正文。');
    querySelector('#now-text').value = '保留的草稿';
    editor.dispatch('input', { target: querySelector('#now-text') });
    expect(querySelector('#error').textContent).toBe('');
    editor.dispatch('submit', { preventDefault() {} });
    await settle();
    expect(querySelector('#error').textContent).toBe(failure);
    querySelector('#retry').click();
    await settle();
    expect(requests.slice(1)).toEqual([['POST', adminPath, 500], ['POST', adminPath, 201], ['GET', livePath, 200]]);
    expect(querySelector('#now-entries').querySelector('.message').textContent).toBe('保留的草稿');
  });

  it.each(['POST', 'PATCH'])('%s 保存成功后回读失败，保留回执且重试只 GET 一次', async (method) => {
    const editing = method === 'PATCH';
    if (editing) await create('修改前的近况');
    const { querySelector, settle, requests, failOnce } = await openNowPage();
    if (editing) {
      querySelector('#now-entries').querySelector('[data-act="edit"]').click();
    } else {
      // 从归档筛选新建后应回读展示中的列表。
      querySelector('#now-filters').children[1].click();
      await settle();
    }
    const text = editing ? '修改后的近况' : '新建的近况';
    querySelector('#now-text').value = text;
    const start = requests.length;
    failOnce('GET');
    querySelector('#now-editor').dispatch('submit', { preventDefault() {} });
    await settle();
    const write = editing ? ['PATCH', adminPath + '/1', 200] : ['POST', adminPath, 201];
    expect(requests.slice(start)).toEqual([write, ['GET', livePath, 500]]);
    expect(querySelector('#now-status').textContent).toBe('已保存 #1。');
    expect(querySelector('#now-empty').hidden).toBe(true);
    const list = querySelector('#now-entries');
    querySelector('#now-text').value = '下一份草稿';
    querySelector('#now-editor').dispatch('change', { target: querySelector('#now-text') });
    if (editing) {
      expect(list.querySelector('.message').textContent).toBe('修改前的近况');
      expect(list.querySelectorAll('button').map((button) => button.disabled)).toEqual([true, true, true, true, true, true]);
      list.querySelector('[data-act="edit"]').click();
      expect(querySelector('#now-text').value).toBe('下一份草稿');
      expect(querySelector('#now-controls').disabled).toBe(false);
      expect(querySelector('#now-filters').children.some((button) => button.disabled)).toBe(false);
    }
    expect(querySelector('#error').textContent).toBe(failure);
    expect(querySelector('#retry').hidden).toBe(false);
    expect(querySelector('#retry').disabled).toBe(false);
    querySelector('#retry').click();
    await settle();
    expect(requests.slice(start)).toEqual([write, ['GET', livePath, 500], ['GET', livePath, 200]]);
    expect(requests.filter(([verb]) => verb === method)).toHaveLength(1);
    expect(querySelector('#now-status').textContent).toBe('已保存 #1。');
    expect(querySelector('#error').textContent).toBe('');
    expect(querySelector('#retry').hidden).toBe(true);
    expect(querySelector('#now-entries').children).toHaveLength(1);
    expect(querySelector('#now-entries').querySelector('.message').textContent).toBe(text);
    expect(querySelector('#now-text').value).toBe('下一份草稿');
    expect(list.querySelectorAll('button').filter((button) => button.disabled).map((button) => button.dataset.act)).toEqual(['up', 'down']);
  });

  it('新写入失败时清除上次成功回执，重试写入成功后只重试回读', async () => {
    await create('置顶测试');
    const { querySelector, settle, requests, failOnce } = await openNowPage();
    const pin = () => querySelector('#now-entries').querySelector('[data-act="pin"]');
    pin().click();
    await settle();
    expect(querySelector('#now-status').textContent).toBe('已置顶并保存。');
    failOnce('PATCH');
    pin().click();
    expect(querySelector('#now-status').textContent).toBe('');
    await settle();
    expect(querySelector('#error').textContent).toBe(failure);
    expect(querySelector('#now-status').textContent).toBe('');
    failOnce('GET');
    querySelector('#retry').click();
    await settle();
    expect(querySelector('#now-status').textContent).toBe('已取消置顶并保存。');
    expect(querySelector('#error').textContent).toBe(failure);
    expect(pin().disabled).toBe(true);
    querySelector('#now-filters').children[0].click();
    await settle();
    expect(requests.slice(3)).toEqual([
      ['PATCH', adminPath + '/1', 500], ['PATCH', adminPath + '/1', 200], ['GET', livePath, 500], ['GET', livePath, 200],
    ]);
    expect(pin().textContent).toBe('置顶');
    expect(pin().disabled).toBe(false);
    expect(querySelector('#now-status').textContent).toBe('已取消置顶并保存。');
  });
});

// Execute the rendered script with a minimal DOM so the action and error path run together.
function mountAdminPage(html, fetch) {
  // 只支持脚本真正用到的三种选择器：标签、[data-*="…"]、.class，可带 :not(:disabled) 与后代组合。
  function matches(node, selector) {
    const simple = selector.replace(':not(:disabled)', '');
    if (selector.includes(':not(:disabled)') && node.disabled) return false;
    const tag = simple.match(/^[a-z]+/)?.[0];
    if (tag && node.tagName !== tag) return false;
    const attribute = simple.match(/\[data-([a-z]+)="([^"]+)"\]/);
    if (attribute && String(node.dataset[attribute[1]]) !== attribute[2]) return false;
    return [...simple.matchAll(/\.([a-z-]+)/g)]
      .every(([, name]) => String(node.className || '').split(/\s+/).includes(name));
  }

  function find(node, parts) {
    const [head, ...tail] = parts;
    const found = [];
    for (const child of node.children) {
      if (typeof child === 'string') continue; // append() 的文本节点不参与元素选择。
      if (matches(child, head)) found.push(...(tail.length ? find(child, tail) : [child]));
      found.push(...find(child, parts));
    }
    return found;
  }

  const select = (node, selector) => find(node, selector.trim().split(/\s+/));

  function element(tag = '') {
    const events = new Map();
    return {
      tagName: String(tag).toLowerCase(),
      children: [], dataset: {}, hidden: false, textContent: '', value: '', removed: false,
      addEventListener(type, callback) { events.set(type, callback); },
      click() { events.get('click')?.(); this.onclick?.(); },
      dispatch(type, event = {}) { events.get(type)?.(event); },
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren(...nodes) { this.children = [...nodes]; },
      remove() { this.removed = true; },
      removeAttribute() {},
      setAttribute() {},
      contains() { return false; },
      querySelector(selector) { return select(this, selector)[0] ?? null; },
      querySelectorAll(selector) { return select(this, selector); },
      focus() {},
    };
  }
  const ids = new Map(['#review-controls', '#status', '#comments', '#refresh', '#more', '#token-form', '#token', '#review', '#notice', '#error', '#retry',
    '#now', '#views', '.hero h1',
    '#now-controls', '#now-filters', '#now-entries', '#now-empty', '#now-status', '#now-new', '#now-editor',
    '#now-editor-title', '#now-editor-sub', '#now-cat', '#now-tags', '#now-text', '#now-count', '#pager', '#empty-title', '#filters',
    '#now-link', '#now-label', '#now-pin', '#now-cancel']
    .map((id) => [id, element()]));
  const querySelector = (id) => ids.get(id);
  const fieldset = element();
  ids.get('#token-form').querySelector = () => fieldset;
  for (const selector of ['#filters', '#now-filters']) {
    const group = html.match(new RegExp('id="' + selector.slice(1) + '"([^]*?)</div>'))[1];
    for (const [, status, label] of group.matchAll(/data-status="([^"]+)"[^>]*>([^<]+)<\/button>/g)) {
      const button = element('button');
      button.dataset.status = status;
      button.textContent = label;
      ids.get(selector).children.push(button);
    }
  }
  for (const view of ['comments', 'now']) {
    const button = element('button');
    button.className = 'view';
    button.dataset.view = view;
    ids.get('#views').children.push(button);
  }
  ids.set('#review-template', { content: { cloneNode: () => ({ querySelector }) } });
  ids.set('#now-template', { content: { cloneNode: () => ({ querySelector }) } });
  const stored = new Map([['haoo-admin-local-token', 'fixture-admin']]);
  const script = html.match(/<script nonce="[^"]+">([\s\S]+)<\/script>/)?.[1];
  runInNewContext(script, {
    document: { querySelector, createElement: element }, fetch, Headers, URLSearchParams,
    sessionStorage: {
      getItem: (key) => stored.get(key), setItem: (key, value) => stored.set(key, value), removeItem: (key) => stored.delete(key),
    },
  });
  return { querySelector };
}

describe('D1 评论审核事务', () => {
  let sqlite;
  let env;
  const url = 'http://localhost:8787';
  const apiPath = '/api/admin/comments';
  const fixtureHeaders = { Authorization: 'Bearer fixture-admin' };

  function request(path, init) {
    return worker.fetch(new Request(url + path, init), env);
  }

  function moderate(action, expectedStatus) {
    return request(`${apiPath}/7`, {
      method: 'PATCH', headers: { ...fixtureHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, expectedStatus }),
    });
  }

  function commentStatus() {
    return sqlite.prepare('SELECT status FROM comments WHERE id = 7').get()?.status;
  }

  function audits() {
    return sqlite.prepare('SELECT comment_id, admin_id, action, previous_status, next_status FROM moderation_audit ORDER BY id').all();
  }

  beforeEach(() => {
    sqlite = openDatabase();
    sqlite.exec(`INSERT INTO comments (id, slug, visitor_id, display_name, content) VALUES (7, 'test-post', 'visitor', '读者', '评论')`);
    env = { DB: sqliteD1(sqlite), LOCAL_ADMIN_ENABLED: 'true', LOCAL_ADMIN_TOKEN: 'fixture-admin' };
  });
  afterEach(() => sqlite.close());

  it.each(['approve', 'delete'])('审计失败时回滚 %s，故障解除后可重试', async (action) => {
    sqlite.exec(`CREATE TRIGGER fail_audit BEFORE INSERT ON moderation_audit BEGIN SELECT RAISE(ABORT, 'audit failed'); END`);
    const response = await moderate(action, 'pending');
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: { code: 'DATABASE_ERROR' } });
    expect(commentStatus()).toBe('pending');
    expect(audits()).toEqual([]);

    sqlite.exec('DROP TRIGGER fail_audit');
    expect((await moderate(action, 'pending')).status).toBe(200);
    expect(audits()).toEqual([{
      comment_id: 7, admin_id: 'local-admin', action, previous_status: 'pending', next_status: action === 'approve' ? 'approved' : null,
    }]);
  });

  it.each([['approve', 'UPDATE'], ['delete', 'DELETE']])('变更失败时回滚已插入的 %s 审计', async (action, operation) => {
    sqlite.exec(`CREATE TRIGGER fail_mutation BEFORE ${operation} ON comments BEGIN
      SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM moderation_audit WHERE comment_id = OLD.id)
        THEN RAISE(IGNORE) END;
      SELECT RAISE(ABORT, 'mutation failed');
    END`);
    const response = await moderate(action, 'pending');
    expect(response.status).toBe(500);
    expect(commentStatus()).toBe('pending');
    expect(audits()).toEqual([]);
  });

  it.each([['approve', 'reject'], ['approve', 'delete']])(
    '同一待审项并发 %s/%s，只接受第一个写入，另一操作返回 409', async (...actions) => {
      const responses = await Promise.all(actions.map((action) => moderate(action, 'pending')));
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
      const winnerIndex = responses.findIndex(({ status }) => status === 200);
      const applied = responses[winnerIndex];
      const conflict = responses.find(({ status }) => status === 409);
      const action = actions[winnerIndex];
      const nextStatus = { approve: 'approved', reject: 'rejected', delete: null }[action];
      const data = nextStatus === null ? { deleted: true } : { comment: { id: 7, status: nextStatus } };
      expect(await applied.json()).toMatchObject({ success: true, data });
      expect(await conflict.json()).toMatchObject({ error: { code: 'MODERATION_CONFLICT', recoverable: true } });
      expect(commentStatus()).toBe(nextStatus ?? undefined);
      expect(audits()).toEqual([{
        comment_id: 7, admin_id: 'local-admin', action, previous_status: 'pending', next_status: nextStatus,
      }]);
    },
  );

  it('旧请求继续工作，审计记录数据库里的真实旧状态并在删除后保留', async () => {
    expect((await moderate('reject')).status).toBe(200);
    expect((await moderate('approve')).status).toBe(200);
    expect((await moderate('delete')).status).toBe(200);
    expect(commentStatus()).toBeUndefined();
    expect((await moderate('delete')).status).toBe(404);
    expect((await moderate('approve', 'approved')).status).toBe(409);
    expect(audits()).toEqual([
      { comment_id: 7, admin_id: 'local-admin', action: 'reject', previous_status: 'pending', next_status: 'rejected' },
      { comment_id: 7, admin_id: 'local-admin', action: 'approve', previous_status: 'rejected', next_status: 'approved' },
      { comment_id: 7, admin_id: 'local-admin', action: 'delete', previous_status: 'approved', next_status: null },
    ]);
  });

  it('审核页提交它读到的状态，遇到另一管理员已操作时显示刷新提示', async () => {
    const page = await request('/admin');
    const { querySelector } = mountAdminPage(await page.text(), request);
    await expect.poll(() => querySelector('#comments').children.length).toBe(1);
    const [row] = querySelector('#comments').children;
    const [approve] = row.children[2].children;
    expect((await moderate('reject', 'pending')).status).toBe(200);

    approve.click();
    await expect.poll(() => querySelector('#error').textContent).toContain('评论状态已变化，请刷新列表后重试');
    expect(row.removed).toBe(false);
    expect(commentStatus()).toBe('rejected');
    expect(audits().map(({ action }) => action)).toEqual(['reject']);

    querySelector('#refresh').click();
    await expect.poll(() => ({
      rows: querySelector('#comments').children.length,
      hidden: querySelector('#empty-title').hidden,
      title: querySelector('#empty-title').textContent,
    })).toEqual({ rows: 0, hidden: false, title: '暂无待审核评论' });
    expect(querySelector('#error').textContent).toBe('');
  });
});

describe('D1 AI 评论审核', () => {
  let sqlite;
  let repository;
  let DB;
  const model = '@cf/zai-org/glm-4.7-flash';
  const verdict = (decision, attempts = 1) => ({ attempts, model, decision, confidence: 0.95, reason: '分类' });
  const error = (attempts = 1) => ({
    attempts, model, decision: 'error', confidence: null, reason: '', lastError: 'request failed',
  });
  const add = (id, status = 'pending') => sqlite.prepare(`
    INSERT INTO comments (id, slug, visitor_id, display_name, content, status)
    VALUES (?, 'post', 'visitor', '读者', '谢谢分享', ?)
  `).run(id, status);
  const review = (id) => sqlite.prepare('SELECT * FROM comment_ai_reviews WHERE comment_id = ?').get(id);
  const status = (id) => sqlite.prepare('SELECT status FROM comments WHERE id = ?').get(id)?.status;
  const audits = () => sqlite.prepare('SELECT comment_id, admin_id, action, previous_status, next_status FROM moderation_audit ORDER BY id').all();
  const moderate = (commentId, action, attempts = 1) => repository.moderateComment({
    commentId, action, expectedStatus: 'pending', adminId: 'ai-moderator',
  }, verdict(action, attempts));
  const claim = (id, attempts = 0) => repository.claimAiReview(id, attempts, model);
  const publicComments = async () => (await repository.getEngagement({ slug: 'post', visitorId: VISITOR_ID })).comments;
  const approved = { response: { decision: 'approve', confidence: 0.99, reason: '正常' } };
  const tick = (run) => worker.scheduled({ cron: '*/15 * * * *' }, { DB, AI: { run } });

  beforeEach(() => {
    sqlite = openDatabase();
    DB = sqliteD1(sqlite);
    repository = new D1EngagementRepository(DB);
  });
  afterEach(() => {
    vi.useRealTimers();
    sqlite.close();
    vi.restoreAllMocks();
  });

  it('外键已启用，待审索引按 status、id 排序，只选最早十条可处理评论', async () => {
    expect(sqlite.prepare('PRAGMA foreign_keys').get().foreign_keys).toBe(1);
    expect(sqlite.prepare('PRAGMA index_info(comments_status_id_idx)').all().map((r) => r.name)).toEqual(['status', 'id']);
    for (let id = 18; id > 0; id--) add(id, id === 1 ? 'approved' : id === 2 ? 'rejected' : 'pending');
    sqlite.exec(`INSERT INTO comment_ai_reviews (comment_id, decision, model, attempts)
      VALUES (3, 'approve', 'x', 1), (4, 'reject', 'x', 1), (5, 'unsure', 'x', 1),
             (6, 'error', 'x', 3), (7, 'error', 'x', 2)`);
    const rows = await repository.listAiCandidates();
    expect(rows.map((r) => r.commentId)).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    expect(rows[0]).toEqual({ commentId: 7, attempts: 2, slug: 'post', displayName: '读者', content: '谢谢分享' });
    const run = vi.fn(async () => ({ response: { decision: 'unsure', confidence: 1, reason: '语境不明' } }));
    await tick(run);
    expect(run).toHaveBeenCalledTimes(10);
    expect((await repository.listAiCandidates()).map((r) => r.commentId)).toEqual([17, 18]);
  });

  it('多轮 Cron 只重试 error，第三次后停止，低分和 unsure 永远待人工', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    add(1); add(2); add(3);
    const run = vi.fn(async () => { throw new Error('private'); })
      .mockResolvedValueOnce({ response: 'invalid' })
      .mockResolvedValueOnce({ response: { decision: 'approve', confidence: 0.7, reason: '可能正常' } })
      .mockResolvedValueOnce({ response: { decision: 'unsure', confidence: 1, reason: '反讽' } });
    for (const attempts of [1, 2, 3]) {
      await tick(run);
      expect(review(1)).toMatchObject({ attempts, decision: 'error', confidence: null, model, reason: '',
        last_error: attempts === 1 ? 'invalid AI response' : 'request failed' });
    }
    await tick(run);
    expect(run).toHaveBeenCalledTimes(5);
    expect(log).toHaveBeenCalledTimes(2);
    expect(review(2)).toMatchObject({ decision: 'unsure', attempts: 1, confidence: 0.7 });
    expect(review(3)).toMatchObject({ decision: 'unsure', attempts: 1 });
    expect([1, 2, 3].map(status)).toEqual(['pending', 'pending', 'pending']);
    expect(audits()).toEqual([]);
    expect(await repository.savePendingReview(1, error(2))).toBe(false);
    expect(await moderate(1, 'approve', 2)).toBeNull();
    expect(await claim(1, 3)).toBe(false);
    expect(review(1).attempts).toBe(3);
  });

  it.each([['approve', 'approved'], ['reject', 'rejected']])('%s 重试成功清空错误，与状态和唯一审计一起落库', async (action, next) => {
    add(1);
    expect(await claim(1)).toBe(true);
    expect(await repository.savePendingReview(1, error())).toBe(true);
    await tick(async (id) => {
      expect(id).toBe(model);
      return { choices: [{ message: { role: 'assistant', content: JSON.stringify({
        decision: action, confidence: 0.99, reason: '分类',
      }) }, finish_reason: 'stop' }] };
    });
    expect(status(1)).toBe(next);
    expect(review(1)).toMatchObject({ decision: action, model, attempts: 2, confidence: 0.99, last_error: null });
    expect(await moderate(1, action, 1)).toBeNull();
    expect(await repository.savePendingReview(1, error(1))).toBe(false);
    expect(audits()).toEqual([{
      comment_id: 1, admin_id: 'ai-moderator', action, previous_status: 'pending', next_status: next,
    }]);
    await repository.moderateComment({ commentId: 1, adminId: 'human', action: 'delete', expectedStatus: next });
    expect(review(1)).toBeUndefined();
    expect(status(1)).toBeUndefined();
    expect(audits().map((r) => r.action)).toEqual([action, 'delete']);
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it.each(['approve', 'reject', 'delete'])('人工先 %s 后所有过时的 AI 结果都安全跳过', async (action) => {
    add(1);
    expect(await repository.listAiCandidates()).toHaveLength(1);
    await repository.moderateComment({ commentId: 1, adminId: 'human', action, expectedStatus: 'pending' });
    expect(await claim(1)).toBe(false);
    expect(await moderate(1, 'approve')).toBeNull();
    expect(await repository.savePendingReview(1, verdict('unsure'))).toBe(false);
    expect(await repository.savePendingReview(1, error())).toBe(false);
    expect(review(1)).toBeUndefined();
    expect(status(1)).toBe({ approve: 'approved', reject: 'rejected' }[action]);
    expect(audits()).toHaveLength(1);
    expect(audits()[0].admin_id).toBe('human');
  });

  it('重叠批次只接受同一版本的首个结果，过时写入不耗费重试、不越过 unsure、不重复审计', async () => {
    add(1); add(2);
    expect(await claim(1, 1)).toBe(false);
    expect(await claim(1)).toBe(true);
    expect(await Promise.all([
      repository.savePendingReview(1, error()), repository.savePendingReview(1, error()),
      repository.savePendingReview(1, verdict('unsure')), moderate(1, 'approve'),
    ])).toEqual([true, false, false, null]);
    expect(review(1).attempts).toBe(1);
    expect(await claim(1, 0)).toBe(false);
    expect(await claim(1, 1)).toBe(true);
    expect(await claim(1, 1)).toBe(false);
    expect(await repository.savePendingReview(1, error(1))).toBe(false);
    expect(await repository.savePendingReview(1, verdict('unsure', 1))).toBe(false);
    expect(await moderate(1, 'approve', 1)).toBeNull();
    expect(review(1)).toMatchObject({ decision: 'claimed', attempts: 2 });
    expect(await repository.savePendingReview(1, verdict('unsure', 2))).toBe(true);
    expect(await moderate(1, 'approve', 1)).toBeNull();
    expect(await repository.savePendingReview(1, error(2))).toBe(false);
    expect(review(1)).toMatchObject({ decision: 'unsure', attempts: 2 });
    expect(status(1)).toBe('pending');
    expect(await claim(2)).toBe(true);
    const results = await Promise.all([moderate(2, 'reject'), moderate(2, 'approve')]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(audits().map((r) => r.action)).toEqual(['reject']);
    expect(status(2)).toBe('rejected');
  });

  it.each(['INSERT ON moderation_audit', 'UPDATE ON comments', 'INSERT ON comment_ai_reviews', 'UPDATE ON comment_ai_reviews'])(
    '%s 出错时写入回滚，记录脱敏日志，下一条仍可通过', async (operation) => {
      add(1); add(2);
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      sqlite.exec(`CREATE TRIGGER fail_one BEFORE ${operation}
        WHEN NEW.${operation === 'UPDATE ON comments' ? 'id' : 'comment_id'} = 1
        BEGIN SELECT RAISE(ABORT, 'sensitive database details'); END`);
      await tick(async () => ({ response: { decision: 'approve', confidence: 1, reason: '正常' } }));
      expect(status(1)).toBe('pending');
      expect(status(2)).toBe('approved');
      expect(audits().map((r) => r.comment_id)).toEqual([2]);
      if (operation === 'INSERT ON comment_ai_reviews') {
        expect(review(1)).toBeUndefined();
        expect(log.mock.calls).toEqual([['AI moderation claim failed', { commentId: 1 }]]);
      } else {
        expect(review(1)).toMatchObject({ decision: 'claimed', attempts: 1, confidence: null, last_error: null });
        expect(log.mock.calls).toEqual([['AI moderation database write failed', { commentId: 1 }]]);
      }
    },
  );
  it.each([['approve', 0.70], ['unsure', 0.96]])('%s 写入 unsure 失败后，下一轮不会重新推理或公开', async (decision, confidence) => {
    add(1);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    sqlite.exec(`CREATE TRIGGER fail_unsure BEFORE UPDATE ON comment_ai_reviews WHEN NEW.decision = 'unsure'
      BEGIN SELECT RAISE(ABORT, 'private'); END`);
    const run = vi.fn(async () => approved).mockResolvedValueOnce({ response: { decision, confidence, reason: '语境' } });
    await tick(run);
    sqlite.exec('DROP TRIGGER fail_unsure');
    await tick(run);
    expect(run).toHaveBeenCalledTimes(1);
    expect(review(1)).toMatchObject({ attempts: 1, decision: 'claimed', last_error: null, confidence: null });
    expect(status(1)).toBe('pending');
    expect(await publicComments()).toEqual([]);
    expect(audits()).toEqual([]);
    expect(log.mock.calls).toEqual([['AI moderation database write failed', { commentId: 1 }]]);
  });

  it.each(['claimed', 'approve', 'error'])('前十条持续写 %s 失败，四轮内不重复推理且处理第 11 条', async (failure) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (let id = 1; id <= 11; id++) add(id);
    sqlite.exec(`UPDATE comments SET content = CAST(id AS TEXT);
      CREATE TRIGGER fail_first_ten BEFORE ${failure === 'claimed' ? 'INSERT' : 'UPDATE'} ON comment_ai_reviews
      WHEN NEW.comment_id <= 10 AND NEW.decision = '${failure}' BEGIN SELECT RAISE(ABORT, 'private'); END`);
    const calls = Array(11).fill(0);
    const rounds = [];
    const run = vi.fn(async (_, { messages }) => {
      const id = Number(JSON.parse(messages[1].content).content);
      calls[id - 1]++;
      if (failure === 'error' && id <= 10) throw new Error('private');
      return approved;
    });
    for (let i = 0; i < 4; i++) {
      run.mockClear();
      await tick(run);
      rounds.push(run.mock.calls.length);
      expect(run.mock.calls.length).toBeLessThanOrEqual(10);
    }
    const blocked = failure === 'claimed';
    expect(rounds).toEqual(blocked ? [1, 0, 0, 0] : [10, 1, 0, 0]);
    expect(calls).toEqual([...Array(10).fill(blocked ? 0 : 1), 1]);
    expect(log.mock.calls.filter(([message]) => message === 'AI moderation request failed')).toHaveLength(failure === 'error' ? 10 : 0);
    expect(log.mock.calls.filter(([message]) => message !== 'AI moderation request failed')).toHaveLength(blocked ? 40 : 10);
    for (let id = 1; id <= 10; id++) {
      expect(status(id)).toBe('pending');
      if (blocked) expect(review(id)).toBeUndefined();
      else expect(review(id)).toMatchObject({ attempts: 1, decision: 'claimed', last_error: null });
    }
    expect(status(11)).toBe('approved');
    expect(review(11)).toMatchObject({ attempts: 1, decision: 'approve' });
    expect(audits().map((a) => a.comment_id)).toEqual([11]);
    expect(await publicComments()).toHaveLength(1);
  });

  it.each(['timeout', 'exception'])('模拟 AI %s，只有成功落库的 error 可重试，四轮只计三次', async (failure) => {
    add(1);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers();
    const run = vi.fn(async () => {
      if (failure === 'timeout') return new Promise(() => {});
      throw new Error('5028: private');
    });
    for (const attempts of [1, 2, 3, 3]) {
      const work = tick(run);
      await vi.advanceTimersByTimeAsync(15_000);
      await work;
      expect(run).toHaveBeenCalledTimes(attempts);
      expect(log).toHaveBeenCalledTimes(attempts);
      expect(log).toHaveBeenLastCalledWith('AI moderation request failed', {
        commentId: 1, model, errorName: 'Error', errorCode: failure === 'timeout' ? null : 5028,
      });
      expect(review(1)).toMatchObject({ attempts, decision: 'error', confidence: null,
        last_error: failure === 'timeout' ? 'request timed out' : 'request failed' });
    }
    expect(status(1)).toBe('pending');
    expect(audits()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('两轮强制读取同一快照后才允许占位，只有一个 AI 请求', async () => {
    add(1);
    const list = D1EngagementRepository.prototype.listAiCandidates;
    let release;
    const both = new Promise((resolve) => { release = resolve; });
    const snapshots = [];
    vi.spyOn(D1EngagementRepository.prototype, 'listAiCandidates').mockImplementation(async function (...args) {
      const rows = await list.apply(this, args);
      snapshots.push(rows);
      if (snapshots.length === 2) release();
      await both;
      return rows;
    });
    const run = vi.fn(async () => approved);
    await Promise.all([tick(run), tick(run)]);
    expect(snapshots).toHaveLength(2);
    expect(snapshots[0]).toEqual(snapshots[1]);
    expect(run).toHaveBeenCalledTimes(1);
    expect(review(1)).toMatchObject({ attempts: 1, decision: 'approve' });
    expect(audits()).toHaveLength(1);
  });

  it.each(['approve', 'reject', 'delete'])('已占位后人工先 %s，所有模型结果均无效', async (action) => {
    add(1);
    expect(await claim(1)).toBe(true);
    await repository.moderateComment({ commentId: 1, adminId: 'human', action, expectedStatus: 'pending' });
    expect(await moderate(1, 'approve')).toBeNull();
    expect(await repository.savePendingReview(1, verdict('unsure'))).toBe(false);
    expect(await repository.savePendingReview(1, error())).toBe(false);
    expect(status(1)).toBe({ approve: 'approved', reject: 'rejected' }[action]);
    expect(review(1)?.decision).toBe(action === 'delete' ? undefined : 'claimed');
    expect(audits().map((r) => r.admin_id)).toEqual(['human']);
    expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });
});

describe('新文章邮件与订阅名单', () => {
  let sqlite, db, handler, send, feed;
  const post = { slug: 'new-post', title: '标题', description: '摘要', titleEn: 'Title', dekEn: 'Summary' };
  beforeEach(() => {
    sqlite = openDatabase();
    db = sqliteD1(sqlite);
    sqlite.exec(`
      INSERT INTO subscriptions(email, lang, confirmed_at)
        VALUES ('first@example.org', 'zh', 50), ('late@example.org', 'en', 150);
      INSERT INTO subscriptions(email, lang, confirmation_digest, expires_at)
        VALUES ('waiting@example.org', 'zh', 'token', 200);
    `);
    feed = { builtAt: 100, posts: [post, { ...post, slug: 'ai-assisted-learning' }] };
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(feed)));
    send = vi.fn(async () => {});
    handler = new PostMailHandler(new D1PostMailRepository(db), SECRET, send);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sqlite.close();
  });

  it('只通知首次发布之前已确认的读者，重叠任务和文章更新不重复投递', async () => {
    await Promise.all([handler.run(), handler.run()]);
    feed.builtAt = 300;
    await handler.run();
    expect(send).toHaveBeenCalledTimes(1);
    const mail = send.mock.calls[0][0];
    expect(mail).toMatchObject({ email: 'first@example.org', subject: 'Haoo · 标题' });
    expect(mail.text).toContain('https://haoo-7.github.io/zh/writing/new-post/');
    const token = mail.text.split('#unsubscribe=')[1];
    const response = await worker.fetch(postJson('/api/subscriptions/unsubscribe', { token }), {
      DB: db, EMAIL_HMAC_SECRET: SECRET,
    });
    expect(response.status).toBe(200);
    expect(sqlite.prepare('SELECT COUNT(*) AS n FROM subscription_deliveries').get().n).toBe(0);
    feed.posts.push({ ...post, slug: 'later-post' });
    await handler.run();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1][0]).toMatchObject({
      email: 'late@example.org', subject: 'Haoo · Title',
      text: expect.stringContaining('Summary\n\nhttps://haoo-7.github.io/writing/later-post/'),
    });
  });

  it('发送失败时退避，撤下的文章不发，重新上线沿用同一个邮件 ID', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    send.mockRejectedValueOnce(new Error('offline'));
    await handler.run();
    await handler.run();
    now.mockReturnValue(601000);
    feed.posts = [];
    await handler.run();
    expect(send).toHaveBeenCalledTimes(1);
    feed.posts = [post];
    await handler.run();
    await handler.run();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0].key).toBe(send.mock.calls[1][0].key);
  });
});
