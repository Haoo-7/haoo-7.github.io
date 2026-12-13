import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { runInNewContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { D1EngagementRepository } from './d1-repository';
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
    expect(querySelector('#hero-copy').textContent).toBe('展示在关于页的轻近况条，每条一两句，最新置前。');
    expect(querySelector('#hero-zh').hidden).toBe(false);
    expect(querySelector('#now-entries').children).toHaveLength(1);
    expect(row().querySelector('.cat b').textContent).toBe('生活（Life）');

    action('edit').click();
    expect(querySelector('#now-pin').checked).toBe(false);
    expect(querySelector('#now-text').value).toBe('原始近况');
    expect(querySelector('#now-cat').value).toBe('Life');
    querySelector('#now-cat').value = 'Making';
    querySelector('#now-text').value = '未保存的新文本';

    action('pin').click();
    await settle();
    expect(querySelector('#now-pin').checked).toBe(true);
    expect(querySelector('#now-cat').value).toBe('Making');
    expect(row().querySelector('.cat b').textContent).toBe('生活（Life）');
    expect(querySelector('#now-text').value).toBe('未保存的新文本');
    expect(querySelector('#now-editor-sub').textContent).toContain('编号 #' + created.id + ' · 更新于 ');
    expect(action('pin').textContent).toBe('取消置顶');

    save();
    await settle();
    await expect.poll(persisted, { timeout: 5000 }).toMatchObject({ id: created.id, text: '未保存的新文本', category: 'Making', pinned: true });
    expect(row().querySelector('.cat b').textContent).toBe('制作（Making）');

    action('pin').click();
    await settle();
    expect(querySelector('#now-pin').checked).toBe(false);
    expect(querySelector('#now-text').value).toBe('未保存的新文本');
    expect(action('pin').textContent).toBe('置顶');

    save();
    await settle();
    await expect.poll(persisted, { timeout: 5000 }).toMatchObject({ id: created.id, text: '未保存的新文本', pinned: false });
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
      click() { events.get('click')?.(); },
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
  const ids = new Map(['#review-controls', '#status', '#comments', '#refresh', '#more', '#token-form', '#token', '#review', '#notice', '#error',
    '#now', '#views', '.hero h1', '#hero-copy', '#hero-zh', '#folio-now',
    '#now-controls', '#now-filters', '#now-entries', '#now-empty', '#now-status', '#now-new', '#now-editor',
    '#now-editor-title', '#now-editor-sub', '#now-cat', '#now-tags', '#now-text', '#now-count',
    '#now-link', '#now-label', '#now-pin', '#now-cancel']
    .map((id) => [id, element()]));
  const querySelector = (id) => ids.get(id);
  const fieldset = element();
  ids.get('#token-form').querySelector = () => fieldset;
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
    await expect.poll(() => querySelector('#notice').textContent).toContain('当前列表没有评论');
    expect(querySelector('#error').textContent).toBe('');
  });
});
