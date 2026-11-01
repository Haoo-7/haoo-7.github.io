import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { D1EngagementRepository } from './d1-repository';
import { handleApiRequest } from './index';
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
        async all() { return { results: sqlite.prepare(sql).all(...values), success: true }; },
        async run() {
          const result = sqlite.prepare(sql).run(...values);
          return { success: true, meta: { changes: Number(result.changes) } };
        },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

describe('D1 公众号仓储 SQL', () => {
  let sqlite;
  let repository;
  const now = Date.now();
  const challenge = (digest, code = '123456', expiresAt = now + 600_000) => ({
    challengeDigest: digest, code, visitorId: VISITOR_ID, identityHmac: null, expiresAt, createdAt: now,
  });

  beforeEach(() => {
    sqlite = new DatabaseSync(':memory:');
    const directory = new URL('../migrations/', import.meta.url);
    for (const file of readdirSync(directory).filter((name) => name.endsWith('.sql')).sort()) {
      sqlite.exec(readFileSync(new URL(file, directory), 'utf8'));
    }
    repository = new D1EngagementRepository(sqliteD1(sqlite));
  });
  afterEach(() => sqlite.close());

  it('四个迁移可执行，新挑战表含指定字段与三个索引', () => {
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
