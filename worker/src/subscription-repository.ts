import type { SubscriptionRequest } from './contracts/subscription';

type PendingSubscription = Pick<SubscriptionRequest, 'email' | 'lang'> & {
  digest: string;
  expiresAt: number;
};

export interface SubscriptionRepository {
  consumeAllowance(emailHmac: string, now: number): Promise<boolean>;
  savePending(input: PendingSubscription): Promise<boolean>;
  confirm(digest: string, now: number): Promise<boolean>;
  unsubscribe(id: number): Promise<void>;
  cleanupExpired(now?: number): Promise<void>;
}

export class D1SubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly db: D1Database) {}

  async consumeAllowance(emailHmac: string, now: number): Promise<boolean> {
    // 已激活的地址也占用配额，返回状态不随订阅状态变化。旧记录由每日清理任务移除。
    const key = `subscription:${emailHmac}`;
    const result = await this.db.prepare(`
      INSERT INTO comment_rate_limits (visitor_id, window_start, request_count)
      SELECT ?, ?, 1 WHERE (
        SELECT COUNT(*) < 5 AND COALESCE(MAX(window_start), '') <= ?
        FROM comment_rate_limits
        WHERE visitor_id = ? AND window_start > ?
      )
    `).bind(
      key, new Date(now).toISOString(), new Date(now - 60_000).toISOString(),
      key, new Date(now - 3_600_000).toISOString(),
    ).run();
    return result.meta.changes === 1;
  }

  async savePending({ email, lang, digest, expiresAt }: PendingSubscription): Promise<boolean> {
    const result = await this.db.prepare(`
      INSERT INTO subscriptions (email, lang, confirmation_digest, expires_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (email) DO UPDATE SET
        lang = excluded.lang,
        confirmation_digest = excluded.confirmation_digest,
        expires_at = excluded.expires_at
      WHERE subscriptions.confirmed_at IS NULL
    `).bind(email, lang, digest, expiresAt).run();
    return result.meta.changes === 1;
  }

  async confirm(digest: string, now: number): Promise<boolean> {
    const result = await this.db.prepare(`
      UPDATE subscriptions SET confirmed_at = ?, confirmation_digest = NULL, expires_at = NULL
      WHERE confirmation_digest = ? AND confirmed_at IS NULL AND expires_at > ?
    `).bind(now, digest, now).run();
    return result.meta.changes === 1;
  }

  async unsubscribe(id: number): Promise<void> {
    await this.db.prepare('DELETE FROM subscriptions WHERE id = ? AND confirmed_at IS NOT NULL')
      .bind(id).run();
  }

  async cleanupExpired(now = Date.now()): Promise<void> {
    await this.db.prepare('DELETE FROM subscriptions WHERE confirmed_at IS NULL AND expires_at <= ?')
      .bind(now).run();
  }
}
