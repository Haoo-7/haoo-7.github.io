import type { CreateCommentCommand, EngagementData, ModerationStatus, PublicComment, VisitorCommand } from './contracts/engagement';
import type { AiModerationRepository } from './ai-moderation-handler';
import {
  AiActionReviewSchema, AiCandidateSchema, AiClaimSchema, AiPendingReviewSchema,
  type AiActionReview, type AiCandidate, type AiPendingReview,
} from './contracts/ai-moderation';
import type { ApiRepository } from './index';
import type {
  EmailCodeRecord,
  EmailSessionRecord,
  EmailVerificationRepository,
} from './verification-handler';
import { renderSafeMarkdown } from './verification';
import type { AdminRepository, ModerationCommand, ModerationComment } from './admin-handler';
import {
  NowEntrySchema,
  type CreateNowEntryInput,
  type NowEntry,
  type NowList,
  type NowListStatus,
  type ReorderNowEntriesInput,
  type UpdateNowEntryInput,
} from './contracts/now';
import {
  wechatVerificationLimits,
  type WechatChallengeRecord,
  type WechatVerificationRepository,
} from './wechat-verification-handler';

interface CommentRow {
  id: number;
  display_name: string;
  content: string;
  website: string | null;
  created_at: string;
}

interface EmailCodeRow {
  email_hmac: string;
  code_digest: string;
  expires_at: number;
  last_sent_at: number;
  attempts: number;
}

interface EmailSessionRow {
  // email_hmac 在会话表和评论表中兼容邮箱或微信身份摘要。
  email_hmac: string;
  expires_at: number;
}

interface WechatChallengeRow {
  challenge_digest: string;
  code: string;
  visitor_id: string;
  identity_hmac: string | null;
  expires_at: number;
  created_at: number;
}

interface AdminCommentRow {
  id: number;
  slug: string;
  status: ModerationStatus;
  display_name: string;
  content: string;
  website: string | null;
  created_at: string;
}

interface NowRow {
  id: number;
  category: string;
  tags: string;
  body: string;
  link_url: string | null;
  link_label: string | null;
  pinned: number;
  status: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

function toNowEntry(row: NowRow): NowEntry {
  return NowEntrySchema.parse({
    id: row.id,
    category: row.category,
    tags: JSON.parse(row.tags),
    text: row.body,
    linkUrl: row.link_url,
    linkLabel: row.link_label,
    pinned: row.pinned === 1,
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

const NOW_TIMESTAMP = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

export class D1EngagementRepository implements ApiRepository, EmailVerificationRepository, AdminRepository, AiModerationRepository, WechatVerificationRepository {
  constructor(private readonly database: D1Database) {}

  async listNowEntries(status: NowListStatus, limit = -1): Promise<NowList> {
    const filter = status === 'all' ? '' : 'WHERE status = ?';
    const bindings = status === 'all' ? [] : [status, status];
    const { results } = await this.database.prepare(`
      SELECT *, (SELECT MAX(updated_at) FROM now_entries ${filter}) AS latest_update
      FROM now_entries ${filter}
      ORDER BY pinned DESC, sort_order ASC, id DESC
      LIMIT ?
    `).bind(...bindings, limit).all<NowRow & { latest_update: string }>();
    return { updatedAt: results[0]?.latest_update ?? null, entries: results.map(toNowEntry) };
  }

  async createNowEntry(input: CreateNowEntryInput): Promise<NowEntry> {
    const row = await this.database.prepare(`
      INSERT INTO now_entries (category, tags, body, link_url, link_label, pinned, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MIN(sort_order), 0) - 1 FROM now_entries))
      RETURNING *
    `).bind(input.category, JSON.stringify(input.tags), input.text, input.linkUrl ?? null,
      input.linkLabel ?? null, Number(input.pinned)).first<NowRow>();
    if (!row) throw new Error('D1 did not return the created Now entry.');
    return toNowEntry(row);
  }

  async updateNowEntry(id: number, input: UpdateNowEntryInput): Promise<NowEntry | null> {
    const fields = [
      ['category', input.category],
      ['tags', input.tags === undefined ? undefined : JSON.stringify(input.tags)],
      ['body', input.text],
      ['link_url', input.linkUrl],
      ['link_label', input.linkLabel],
      ['pinned', input.pinned === undefined ? undefined : Number(input.pinned)],
      ['status', input.status],
    ] as const;
    const changes = fields.filter(([, value]) => value !== undefined);
    const assignments = changes.map(([column]) => `${column} = ?`);
    assignments.push(`updated_at = ${NOW_TIMESTAMP}`);
    const row = await this.database.prepare(`
      UPDATE now_entries SET ${assignments.join(', ')} WHERE id = ? RETURNING *
    `).bind(...changes.map(([, value]) => value), id).first<NowRow>();
    return row ? toNowEntry(row) : null;
  }

  async reorderNowEntries({ status, ids }: ReorderNowEntriesInput): Promise<NowEntry[] | null> {
    // Check the whole set in the same statement so no concurrent status change can cause a partial reorder.
    const { results } = await this.database.prepare(`
      WITH requested AS (SELECT key AS position, value AS entry_id FROM json_each(?))
      UPDATE now_entries
      SET sort_order = (SELECT position FROM requested WHERE entry_id = now_entries.id),
          updated_at = ${NOW_TIMESTAMP}
      WHERE status = ? AND id IN (SELECT entry_id FROM requested)
        AND (SELECT COUNT(*) FROM now_entries WHERE status = ? AND id IN (SELECT entry_id FROM requested))
          = (SELECT COUNT(*) FROM requested)
      RETURNING *
    `).bind(JSON.stringify(ids), status, status).all<NowRow>();
    return results.length ? results.map(toNowEntry).sort((a, b) => a.sortOrder - b.sortOrder) : null;
  }

  async deleteNowEntry(id: number): Promise<boolean> {
    const result = await this.database.prepare('DELETE FROM now_entries WHERE id = ?').bind(id).run();
    return (result.meta.changes ?? 0) > 0;
  }

  async getEngagement(input: VisitorCommand): Promise<EngagementData> {
    const [views, likes, liked, commentRows] = await Promise.all([
      this.database.prepare('SELECT views FROM article_stats WHERE slug = ?')
        .bind(input.slug)
        .first<number>('views'),
      this.database.prepare('SELECT COUNT(*) AS count FROM article_likes WHERE slug = ?')
        .bind(input.slug)
        .first<number>('count'),
      this.database.prepare('SELECT 1 AS liked FROM article_likes WHERE slug = ? AND visitor_id = ?')
        .bind(input.slug, input.visitorId)
        .first<number>('liked'),
      this.database.prepare(`
        SELECT id, display_name, content, website, created_at
        FROM comments
        WHERE slug = ? AND status = 'approved' AND (? IS NULL OR id < ?)
        ORDER BY created_at DESC, id DESC
        LIMIT 21
      `).bind(input.slug, input.commentCursor ?? null, input.commentCursor ?? null).all<CommentRow>(),
    ]);

    const commentResults = commentRows.results as CommentRow[];
    const hasNextComments = commentResults.length > 20;
    const comments = commentResults.slice(0, 20);

    return {
      views: views ?? 0,
      likes: likes ?? 0,
      liked: liked === 1,
      comments: comments.map((row) => this.toPublicComment(row)),
      nextCursor: hasNextComments ? String(comments.at(-1)?.id ?? '') : null,
    };
  }

  async recordView(input: VisitorCommand): Promise<{ views: number; counted: boolean }> {
    const viewedOn = new Date().toISOString().slice(0, 10);
    const insertion = await this.database.prepare(`
      INSERT OR IGNORE INTO article_views (slug, visitor_id, viewed_on)
      VALUES (?, ?, ?)
    `).bind(input.slug, input.visitorId, viewedOn).run();
    const counted = (insertion.meta.changes ?? 0) > 0;

    if (counted) {
      await this.database.prepare(`
        INSERT INTO article_stats (slug, views, updated_at)
        VALUES (?, 1, CURRENT_TIMESTAMP)
        ON CONFLICT(slug) DO UPDATE SET
          views = views + 1,
          updated_at = CURRENT_TIMESTAMP
      `).bind(input.slug).run();
    }

    const views = await this.database.prepare('SELECT views FROM article_stats WHERE slug = ?')
      .bind(input.slug)
      .first<number>('views');
    return { views: views ?? 0, counted };
  }

  async toggleLike(input: VisitorCommand): Promise<{ liked: boolean; likes: number }> {
    const existing = await this.database.prepare(`
      SELECT 1 AS liked FROM article_likes WHERE slug = ? AND visitor_id = ?
    `).bind(input.slug, input.visitorId).first<number>('liked');

    let liked: boolean;
    if (existing === 1) {
      await this.database.prepare('DELETE FROM article_likes WHERE slug = ? AND visitor_id = ?')
        .bind(input.slug, input.visitorId)
        .run();
      liked = false;
    } else {
      await this.database.prepare(`
        INSERT OR IGNORE INTO article_likes (slug, visitor_id) VALUES (?, ?)
      `).bind(input.slug, input.visitorId).run();
      liked = true;
    }

    const likes = await this.database.prepare('SELECT COUNT(*) AS count FROM article_likes WHERE slug = ?')
      .bind(input.slug)
      .first<number>('count');
    return { liked, likes: likes ?? 0 };
  }

  async consumeAllowance(input: CreateCommentCommand): Promise<boolean> {
    const windowStart = new Date(Math.floor(Date.now() / 600_000) * 600_000).toISOString();
    await this.database.prepare(`
      INSERT INTO comment_rate_limits (visitor_id, window_start, request_count)
      VALUES (?, ?, 1)
      ON CONFLICT(visitor_id, window_start) DO UPDATE SET
        request_count = request_count + 1
    `).bind(input.visitorId, windowStart).run();

    const requestCount = await this.database.prepare(`
      SELECT request_count FROM comment_rate_limits WHERE visitor_id = ? AND window_start = ?
    `).bind(input.visitorId, windowStart).first<number>('request_count');
    return (requestCount ?? 1) <= 3;
  }

  async createComment(input: CreateCommentCommand): Promise<PublicComment> {
    const row = await this.database.prepare(`
      INSERT INTO comments (
        slug, visitor_id, display_name, content, website, email_hmac, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      RETURNING id, display_name, content, website, created_at
    `).bind(
      input.slug,
      input.visitorId,
      input.displayName,
      input.content,
      null,
      input.emailHmac ?? null,
      input.status,
    ).first<CommentRow>();

    if (!row) throw new Error('D1 did not return the created comment.');
    return this.toPublicComment(row);
  }

  private toPublicComment(row: CommentRow): PublicComment {
    return {
      id: row.id,
      displayName: row.display_name,
      content: row.content,
      contentHtml: renderSafeMarkdown(row.content),
      createdAt: new Date(`${row.created_at.replace(' ', 'T')}Z`).toISOString(),
    };
  }

  async getCode(emailHmac: string): Promise<EmailCodeRecord | null> {
    const row = await this.database.prepare(`
      SELECT email_hmac, code_digest, expires_at, last_sent_at, attempts
      FROM email_verification_codes
      WHERE email_hmac = ?
    `).bind(emailHmac).first<EmailCodeRow>();
    return row ? {
      emailHmac: row.email_hmac,
      codeDigest: row.code_digest,
      expiresAt: row.expires_at,
      lastSentAt: row.last_sent_at,
      attempts: row.attempts,
    } : null;
  }

  async saveCode(input: EmailCodeRecord): Promise<void> {
    await this.database.prepare(`
      INSERT INTO email_verification_codes (
        email_hmac, code_digest, expires_at, last_sent_at, attempts
      ) VALUES (?, ?, ?, ?, 0)
      ON CONFLICT(email_hmac) DO UPDATE SET
        code_digest = excluded.code_digest,
        expires_at = excluded.expires_at,
        last_sent_at = excluded.last_sent_at,
        attempts = 0
    `).bind(
      input.emailHmac,
      input.codeDigest,
      input.expiresAt,
      input.lastSentAt,
    ).run();
  }

  async incrementAttempts(emailHmac: string): Promise<number> {
    await this.database.prepare(`
      UPDATE email_verification_codes
      SET attempts = attempts + 1
      WHERE email_hmac = ?
    `).bind(emailHmac).run();
    const row = await this.database.prepare(`
      SELECT attempts FROM email_verification_codes WHERE email_hmac = ?
    `).bind(emailHmac).first<{ attempts: number }>();
    return row?.attempts ?? 5;
  }

  async consumeCode(emailHmac: string): Promise<void> {
    await this.database.prepare('DELETE FROM email_verification_codes WHERE email_hmac = ?')
      .bind(emailHmac)
      .run();
  }

  async createSession(input: { tokenDigest: string; emailHmac: string; expiresAt: number }): Promise<void> {
    await this.database.prepare(`
      INSERT INTO comment_verification_sessions (token_digest, email_hmac, expires_at)
      VALUES (?, ?, ?)
    `).bind(input.tokenDigest, input.emailHmac, input.expiresAt).run();
  }

  async getSession(tokenDigest: string): Promise<EmailSessionRecord | null> {
    const row = await this.database.prepare(`
      SELECT email_hmac, expires_at
      FROM comment_verification_sessions
      WHERE token_digest = ? AND expires_at > ?
    `).bind(tokenDigest, Date.now()).first<EmailSessionRow>();
    return row ? { emailHmac: row.email_hmac, expiresAt: row.expires_at } : null;
  }

  async cleanupExpiredVerification(now = Date.now()): Promise<void> {
    await this.database.batch([
      this.database.prepare('DELETE FROM email_verification_codes WHERE expires_at <= ?').bind(now),
      this.database.prepare('DELETE FROM comment_verification_sessions WHERE expires_at <= ?').bind(now),
      this.database.prepare('DELETE FROM wechat_verification_challenges WHERE expires_at <= ?').bind(now),
      this.database.prepare(`DELETE FROM comment_rate_limits WHERE window_start < ?`)
        .bind(new Date(now - 24 * 60 * 60 * 1000).toISOString()),
    ]);
  }

  async consumeWechatAllowance(visitorId: string, now: number): Promise<boolean> {
    // 独立前缀复用限流表，消费挑战后仍保留滚动窗口计数。
    const key = `wechat:${visitorId}`;
    const result = await this.database.prepare(`
      INSERT INTO comment_rate_limits (visitor_id, window_start, request_count)
      SELECT ?, ?, 1
      WHERE (
        SELECT COALESCE(SUM(request_count), 0) FROM comment_rate_limits
        WHERE visitor_id = ? AND window_start > ?
      ) < ?
      ON CONFLICT(visitor_id, window_start) DO UPDATE SET
        request_count = request_count + 1
    `).bind(
      key, new Date(now).toISOString(), key,
      new Date(now - wechatVerificationLimits.challengeTtlMs).toISOString(),
      wechatVerificationLimits.maxStarts,
    ).run();
    return (result.meta.changes ?? 0) > 0;
  }

  async saveWechatChallenge(input: WechatChallengeRecord, now: number): Promise<boolean> {
    // 查重与插入同一条 SQL，避免并发签发相同的有效码。
    const result = await this.database.prepare(`
      INSERT INTO wechat_verification_challenges (
        challenge_digest, code, visitor_id, identity_hmac, expires_at, created_at
      ) SELECT ?, ?, ?, NULL, ?, ?
      WHERE NOT EXISTS (
        SELECT 1 FROM wechat_verification_challenges WHERE code = ? AND expires_at > ?
      )
    `).bind(
      input.challengeDigest, input.code, input.visitorId,
      input.expiresAt, input.createdAt, input.code, now,
    ).run();
    return (result.meta.changes ?? 0) > 0;
  }

  async getWechatChallenge(challengeDigest: string): Promise<WechatChallengeRecord | null> {
    const row = await this.database.prepare(`
      SELECT challenge_digest, code, visitor_id, identity_hmac, expires_at, created_at
      FROM wechat_verification_challenges WHERE challenge_digest = ?
    `).bind(challengeDigest).first<WechatChallengeRow>();
    return row ? this.toWechatChallenge(row) : null;
  }

  async consumeWechatChallenge(challengeDigest: string, now: number): Promise<WechatChallengeRecord | null> {
    const row = await this.database.prepare(`
      DELETE FROM wechat_verification_challenges
      WHERE challenge_digest = ? AND expires_at > ? AND identity_hmac IS NOT NULL
      RETURNING challenge_digest, code, visitor_id, identity_hmac, expires_at, created_at
    `).bind(challengeDigest, now).first<WechatChallengeRow>();
    return row ? this.toWechatChallenge(row) : null;
  }

  async claimWechatCode(code: string, identityHmac: string, now: number): Promise<boolean> {
    const row = await this.database.prepare(`
      UPDATE wechat_verification_challenges SET identity_hmac = ?
      WHERE code = ? AND expires_at > ?
        AND (identity_hmac IS NULL OR identity_hmac = ?)
      RETURNING challenge_digest
    `).bind(identityHmac, code, now, identityHmac).first<{ challenge_digest: string }>();
    return row !== null;
  }

  private toWechatChallenge(row: WechatChallengeRow): WechatChallengeRecord {
    return {
      challengeDigest: row.challenge_digest, code: row.code, visitorId: row.visitor_id,
      identityHmac: row.identity_hmac, expiresAt: row.expires_at, createdAt: row.created_at,
    };
  }

  async listComments(input: { status: ModerationStatus; limit: number; cursor?: number }): Promise<{
    comments: ModerationComment[];
    nextCursor: string | null;
  }> {
    const rows = await this.database.prepare(`
      SELECT id, slug, status, display_name, content, website, created_at
      FROM comments
      WHERE status = ? AND (? IS NULL OR id < ?)
      ORDER BY id DESC
      LIMIT ?
    `).bind(input.status, input.cursor ?? null, input.cursor ?? null, input.limit + 1).all<AdminCommentRow>();
    const results = rows.results as AdminCommentRow[];
    const hasNext = results.length > input.limit;
    const comments = results.slice(0, input.limit).map((row) => this.toModerationComment(row));
    return {
      comments,
      nextCursor: hasNext ? String(comments.at(-1)?.id ?? '') : null,
    };
  }

  async listAiCandidates(lastSeenId = 0, limit = 10): Promise<AiCandidate[]> {
    const rows = await this.database.prepare(`
      SELECT c.id AS commentId, c.slug, c.display_name AS displayName, c.content,
             COALESCE(r.attempts, 0) AS attempts
      FROM comments c LEFT JOIN comment_ai_reviews r ON r.comment_id = c.id
      WHERE c.status = 'pending' AND c.id > ?
        AND (r.comment_id IS NULL OR (r.decision = 'error' AND r.attempts < 3))
      ORDER BY c.id ASC LIMIT ?
    `).bind(lastSeenId, limit).all();
    if (!rows.success) throw new Error('AI moderation queue read failed');
    return AiCandidateSchema.array().parse(rows.results);
  }

  async claimAiReview(commentId: number, expectedAttempts: number, model: string): Promise<boolean> {
    if (expectedAttempts >= 3) return false;
    const claim = AiClaimSchema.parse({ decision: 'claimed', attempts: expectedAttempts + 1, model });
    // The LEFT JOIN distinguishes a new comment (version 0) from a failed
    // attempt. The same snapshot can win only once, even across overlapping runs.
    const result = await this.database.prepare(`
      INSERT INTO comment_ai_reviews (comment_id, decision, model, attempts)
      SELECT c.id, ?, ?, ? FROM comments c
      LEFT JOIN comment_ai_reviews r ON r.comment_id = c.id
      WHERE c.id = ? AND c.status = 'pending' AND COALESCE(r.attempts, 0) = ?
        AND (r.comment_id IS NULL OR (r.decision = 'error' AND r.attempts < 3))
      ON CONFLICT(comment_id) DO UPDATE SET
        decision = excluded.decision, model = excluded.model, attempts = excluded.attempts,
        confidence = NULL, reason = '', last_error = NULL, updated_at = CURRENT_TIMESTAMP
    `).bind(claim.decision, claim.model, claim.attempts, commentId, expectedAttempts).run();
    if (!result.success) throw new Error('AI moderation claim failed');
    return result.meta.changes === 1;
  }

  private reviewStatement(commentId: number, review: AiActionReview | AiPendingReview) {
    return this.database.prepare(`
      UPDATE comment_ai_reviews
      SET decision = ?, confidence = ?, reason = ?, last_error = ?, updated_at = CURRENT_TIMESTAMP
      WHERE comment_id = ? AND decision = 'claimed' AND attempts = ? AND model = ?
        AND EXISTS (SELECT 1 FROM comments WHERE id = comment_id AND status = 'pending')
    `).bind(review.decision, review.confidence, review.reason,
      review.decision === 'error' ? review.lastError : null, commentId, review.attempts, review.model);
  }

  async savePendingReview(commentId: number, review: AiPendingReview): Promise<boolean> {
    const result = await this.reviewStatement(commentId, AiPendingReviewSchema.parse(review)).run();
    if (!result.success) throw new Error('AI moderation review write failed');
    return result.meta.changes === 1;
  }

  async moderateComment({ commentId, adminId, action, expectedStatus }: ModerationCommand, review?: AiActionReview) {
    if (review && (adminId !== 'ai-moderator' || expectedStatus !== 'pending' || action !== review.decision)) {
      throw new Error('Invalid AI moderation command');
    }
    const targetStatus = { approve: 'approved', reject: 'rejected', delete: null } as const;
    const nextStatus = targetStatus[action];
    // In the AI batch, each statement requires the previous write to have won:
    // conditional review → audit → status. D1 executes the batch in one transaction.
    const predicate = 'id = ? AND (? IS NULL OR status = ?)' + (review ? ' AND changes() = 1' : '');
    const condition = [commentId, expectedStatus ?? null, expectedStatus ?? null];
    // Capture the old status before modifying the same row in this D1 batch.
    const audit = this.database.prepare(`
      INSERT INTO moderation_audit (
        comment_id, admin_id, action, previous_status, next_status
      ) SELECT id, ?, ?, status, ? FROM comments WHERE ${predicate}
    `).bind(adminId, action, nextStatus, ...condition);
    const mutation = nextStatus === null
      ? this.database.prepare(`DELETE FROM comments WHERE ${predicate} RETURNING id`).bind(...condition)
      : this.database.prepare(`
        UPDATE comments SET status = ? WHERE ${predicate}
        RETURNING id, slug, status, display_name, content, website, created_at
      `).bind(nextStatus, ...condition);
    const statements = [audit, mutation];
    if (review) statements.unshift(this.reviewStatement(commentId, AiActionReviewSchema.parse(review)));
    const results = await this.database.batch<AdminCommentRow>(statements);
    if (results.some((entry) => !entry.success)) throw new Error('Comment moderation batch failed');
    const result = results[results.length - 1];
    const [row] = result.results;
    if (!row) return null;
    return nextStatus === null ? { deleted: true as const } : { comment: this.toModerationComment(row) };
  }

  private toModerationComment(row: AdminCommentRow): ModerationComment {
    return {
      id: row.id,
      slug: row.slug,
      status: row.status,
      displayName: row.display_name,
      content: row.content,
      contentHtml: renderSafeMarkdown(row.content),
      createdAt: new Date(`${row.created_at.replace(' ', 'T')}Z`).toISOString(),
    };
  }
}
