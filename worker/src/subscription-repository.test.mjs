import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { D1SubscriptionRepository } from './subscription-repository';

describe('D1 订阅仓储 SQL', () => {
  let sqlite;
  let repository;
  const now = Date.now();
  const first = { email: 'reader@example.org', lang: 'zh', digest: 'first', expiresAt: now + 1000 };
  const row = () => sqlite.prepare('SELECT * FROM subscriptions WHERE email = ?').get(first.email);

  beforeEach(() => {
    sqlite = new DatabaseSync(':memory:');
    for (const migration of ['0001_engagement.sql', '0007_subscriptions.sql']) {
      sqlite.exec(readFileSync(new URL('../migrations/' + migration, import.meta.url), 'utf8'));
    }
    repository = new D1SubscriptionRepository({
      prepare(sql) {
        return {
          bind: (...args) => ({ run: async () => ({ meta: sqlite.prepare(sql).run(...args) }) }),
        };
      },
    });
  });
  afterEach(() => sqlite.close());

  it('同一邮箱的并发请求只允许一次，滚动一小时不超过五次', async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => repository.consumeAllowance('a', now)));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await repository.consumeAllowance('b', now)).toBe(true);
    expect(await repository.consumeAllowance('a', now + 59_999)).toBe(false);
    for (let n = 1; n < 5; n++) expect(await repository.consumeAllowance('a', now + n * 60_000)).toBe(true);
    expect(await repository.consumeAllowance('a', now + 3_599_999)).toBe(false);
    expect(await repository.consumeAllowance('a', now + 3_600_000)).toBe(true);
  });

  it('重发使旧链接失效，确认是原子的，已激活地址不再被覆盖', async () => {
    await repository.savePending(first);
    await repository.savePending({ ...first, digest: 'second', lang: 'en' });
    expect(await repository.confirm('first', now)).toBe(false);
    expect(await Promise.all([repository.confirm('second', now), repository.confirm('second', now)])).toEqual([true, false]);
    expect(await repository.savePending(first)).toBe(false);
    expect(row()).toMatchObject({ lang: 'en', confirmed_at: now, confirmation_digest: null, expires_at: null });
  });

  it('到期即失效，清理时不影响未到期和已确认订户', async () => {
    await repository.savePending(first);
    await repository.savePending({ ...first, email: 'active@example.org', digest: 'active' });
    await repository.savePending({ ...first, email: 'later@example.org', digest: 'later', expiresAt: now + 2000 });
    await repository.confirm('active', now);
    expect(await repository.confirm('first', first.expiresAt)).toBe(false);
    await repository.cleanupExpired(first.expiresAt);
    expect(row()).toBeUndefined();
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM subscriptions').get().count).toBe(2);
  });

  it('重复退订无副作用，重新订阅后旧链接不能删除新记录', async () => {
    await repository.savePending(first);
    await repository.confirm('first', now);
    const { id } = row();
    await repository.unsubscribe(id);
    expect(row()).toBeUndefined();
    await repository.savePending(first);
    await repository.confirm('first', now);
    await repository.unsubscribe(id);
    expect(row().id).toBeGreaterThan(id);
  });
});
