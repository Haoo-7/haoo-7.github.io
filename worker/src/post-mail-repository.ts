import type { Delivery, PostFeed, Recipient } from './contracts/post-mail';

export interface PostMailRepository {
  enqueue(feed: PostFeed): Promise<void>;
  due(slugs: string[], now: number): Promise<Delivery[]>;
  claim(delivery: Delivery, now: number): Promise<Recipient | null>;
  sent(delivery: Delivery, now: number): Promise<void>;
}

export class D1PostMailRepository implements PostMailRepository {
  constructor(private readonly db: D1Database) {}

  async enqueue(feed: PostFeed): Promise<void> {
    const slugs = JSON.stringify(feed.posts.map(post => post.slug));
    // Most polls see an unchanged feed. Avoid rescanning the subscriber list.
    const fresh = await this.db.prepare(`
      SELECT value FROM json_each(?) WHERE value NOT IN (SELECT slug FROM subscription_posts) LIMIT 1
    `).bind(slugs).first();
    if (!fresh) return;
    // Freeze the recipient list on first publication, in the same transaction as
    // recording the post. A stale feed must never move a publication date forward.
    await this.db.batch([
      this.db.prepare(`
        INSERT OR IGNORE INTO subscription_posts (slug, published_at)
        SELECT value, ? FROM json_each(?)
      `).bind(feed.builtAt, slugs),
      this.db.prepare(`
        INSERT OR IGNORE INTO subscription_deliveries (subscription_id, slug, available_at)
        SELECT s.id, p.slug, p.published_at FROM subscription_posts p
        JOIN subscriptions s ON s.confirmed_at <= p.published_at
        WHERE p.published_at = ? AND p.slug IN (SELECT value FROM json_each(?))
      `).bind(feed.builtAt, slugs),
    ]);
  }

  async due(slugs: string[], now: number): Promise<Delivery[]> {
    const result = await this.db.prepare(`
      SELECT subscription_id AS id, slug, attempts FROM subscription_deliveries
      WHERE sent_at IS NULL AND attempts < 5 AND available_at <= ?
        AND slug IN (SELECT value FROM json_each(?))
      ORDER BY available_at, subscription_id, slug LIMIT 8
    `).bind(now, JSON.stringify(slugs)).all<Delivery>();
    return result.results;
  }

  async claim({ id, slug, attempts }: Delivery, now: number): Promise<Recipient | null> {
    const next = now + 10 * 60_000 * 2 ** attempts;
    const result = await this.db.prepare(`
      UPDATE subscription_deliveries SET attempts = attempts + 1, available_at = ?
      WHERE subscription_id = ? AND slug = ? AND attempts = ?
        AND attempts < 5 AND sent_at IS NULL AND available_at <= ?
    `).bind(next, id, slug, attempts, now).run();
    if (!result.meta.changes) return null;
    return this.db.prepare(`
      SELECT email, lang FROM subscriptions WHERE id = ? AND confirmed_at IS NOT NULL
    `).bind(id).first<Recipient>();
  }

  async sent({ id, slug, attempts }: Delivery, now: number): Promise<void> {
    await this.db.prepare(`
      UPDATE subscription_deliveries SET sent_at = ?
      WHERE subscription_id = ? AND slug = ? AND attempts = ?
    `).bind(now, id, slug, attempts + 1).run();
  }
}
