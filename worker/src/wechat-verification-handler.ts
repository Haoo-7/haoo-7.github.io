import { verificationLimits, type EmailVerificationRepository } from './verification-handler';
import { hmacSha256, randomVerificationCode, randomVerificationToken, sha256 } from './verification';

const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const MAX_STARTS = 5;
const MAX_CODE_RETRIES = 20;

export interface WechatChallengeRecord {
  challengeDigest: string;
  code: string;
  visitorId: string;
  identityHmac: string | null;
  expiresAt: number;
  createdAt: number;
}

export interface WechatVerificationRepository {
  consumeWechatAllowance(visitorId: string, now: number): Promise<boolean>;
  saveWechatChallenge(input: WechatChallengeRecord, now: number): Promise<boolean>;
  getWechatChallenge(challengeDigest: string): Promise<WechatChallengeRecord | null>;
  consumeWechatChallenge(challengeDigest: string, now: number): Promise<WechatChallengeRecord | null>;
  claimWechatCode(code: string, identityHmac: string, now: number): Promise<boolean>;
}

type Failure = {
  success: false;
  error: { code: 'RATE_LIMITED' | 'WECHAT_UNAVAILABLE' | 'CODE_INVALID'; message: string; recoverable: boolean };
};

export type WechatStartResult =
  | { success: true; data: { challengeId: string; code: string; expiresAt: number } }
  | Failure;

export type WechatStatusResult =
  | { success: true; data: { verified: false; expiresAt: number } }
  | { success: true; data: { verified: true; sessionToken: string; expiresAt: number } }
  | Failure;

export class WechatVerificationHandler {
  private readonly now: () => number;
  private readonly randomCode: () => string;
  private readonly randomToken: () => string;

  constructor(
    private readonly repository: WechatVerificationRepository,
    private readonly sessions: Pick<EmailVerificationRepository, 'createSession'>,
    private readonly options: {
      secret: string;
      now?: () => number;
      randomCode?: () => string;
      randomToken?: () => string;
    },
  ) {
    this.now = options.now ?? Date.now;
    this.randomCode = options.randomCode ?? randomVerificationCode;
    this.randomToken = options.randomToken ?? randomVerificationToken;
  }

  async start(visitorId: string): Promise<WechatStartResult> {
    const now = this.now();
    if (!await this.repository.consumeWechatAllowance(visitorId, now)) {
      return { success: false, error: { code: 'RATE_LIMITED', message: '获取验证码过于频繁，请稍后再试。', recoverable: true } };
    }

    const challengeId = this.randomToken();
    const challengeDigest = await sha256(challengeId);
    const expiresAt = now + CHALLENGE_TTL_MS;
    for (let attempt = 0; attempt < MAX_CODE_RETRIES; attempt += 1) {
      const code = this.randomCode();
      if (await this.repository.saveWechatChallenge({
        challengeDigest, code, visitorId, identityHmac: null, expiresAt, createdAt: now,
      }, now)) {
        return { success: true, data: { challengeId, code, expiresAt } };
      }
    }
    return { success: false, error: { code: 'WECHAT_UNAVAILABLE', message: '验证码暂时无法生成，请稍后再试。', recoverable: true } };
  }

  async status(challengeId: string): Promise<WechatStatusResult> {
    const now = this.now();
    const digest = await sha256(challengeId);
    const record = await this.repository.getWechatChallenge(digest);
    if (!record || record.expiresAt <= now) return this.invalidCode();
    if (!record.identityHmac) {
      return { success: true, data: { verified: false, expiresAt: record.expiresAt } };
    }

    // 原子消费，避免并发轮询重复签发会话。
    const consumed = await this.repository.consumeWechatChallenge(digest, now);
    if (!consumed?.identityHmac) return this.invalidCode();
    const sessionToken = this.randomToken();
    const expiresAt = now + verificationLimits.sessionTtlMs;
    await this.sessions.createSession({
      tokenDigest: await sha256(sessionToken),
      emailHmac: consumed.identityHmac,
      expiresAt,
    });
    return { success: true, data: { verified: true, sessionToken, expiresAt } };
  }

  async verifyMessage(code: string, openid: string): Promise<boolean> {
    const identityHmac = await hmacSha256(this.options.secret, `wechat:${openid}`);
    return this.repository.claimWechatCode(code, identityHmac, this.now());
  }

  private invalidCode(): Failure {
    return { success: false, error: { code: 'CODE_INVALID', message: '验证码无效或已过期，请重新获取。', recoverable: true } };
  }
}

export const wechatVerificationLimits = {
  challengeTtlMs: CHALLENGE_TTL_MS,
  maxStarts: MAX_STARTS,
};
