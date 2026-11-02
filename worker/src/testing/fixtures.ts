import type { ApiContext, ApiRepository } from '../index';
import type { EmailCodeRecord, EmailSessionRecord, EmailVerificationRepository } from '../verification-handler';
import { wechatVerificationLimits, type WechatChallengeRecord, type WechatVerificationRepository } from '../wechat-verification-handler';

export const VISITOR_ID = '2eec3ad0-0f86-4cbf-b0c2-856a356f2177';
export const ORIGIN = 'https://haoo-7.github.io';
export const SECRET = 'test-identity-secret';
export const WECHAT_TOKEN = 'test-wechat-token';

export function createFixture(overrides: Partial<ApiContext> = {}) {
  const codes = new Map<string, EmailCodeRecord>();
  const sessions = new Map<string, EmailSessionRecord>();
  const challenges = new Map<string, WechatChallengeRecord>();
  const starts = new Map<string, number[]>();
  const repository: ApiRepository & EmailVerificationRepository & WechatVerificationRepository = {
    getEngagement: async () => ({ views: 4, likes: 2, liked: false, comments: [] }),
    recordView: async () => ({ views: 5, counted: true }),
    toggleLike: async () => ({ likes: 3, liked: true }),
    consumeAllowance: async () => true,
    createComment: async (input) => ({
      id: 10, displayName: input.displayName, content: input.content, createdAt: '2026-11-01T00:00:00.000Z',
    }),
    getCode: async (key) => codes.get(key) ?? null,
    saveCode: async (input) => { codes.set(input.emailHmac, input); },
    incrementAttempts: async (key) => {
      const record = codes.get(key);
      if (!record) return 5;
      record.attempts += 1;
      return record.attempts;
    },
    consumeCode: async (key) => { codes.delete(key); },
    createSession: async (input) => {
      sessions.set(input.tokenDigest, { emailHmac: input.emailHmac, expiresAt: input.expiresAt });
    },
    getSession: async (key) => {
      const record = sessions.get(key);
      return record && record.expiresAt > Date.now() ? record : null;
    },
    consumeWechatAllowance: async (visitorId, now) => {
      const recent = (starts.get(visitorId) ?? []).filter((time) => time > now - wechatVerificationLimits.challengeTtlMs);
      if (recent.length >= wechatVerificationLimits.maxStarts) return false;
      starts.set(visitorId, [...recent, now]);
      return true;
    },
    saveWechatChallenge: async (input, now) => {
      if ([...challenges.values()].some((record) => record.code === input.code && record.expiresAt > now)) return false;
      challenges.set(input.challengeDigest, { ...input });
      return true;
    },
    getWechatChallenge: async (key) => challenges.get(key) ?? null,
    consumeWechatChallenge: async (key, now) => {
      const record = challenges.get(key);
      if (!record?.identityHmac || record.expiresAt <= now) return null;
      challenges.delete(key);
      return record;
    },
    claimWechatCode: async (code, identityHmac, now) => {
      const record = [...challenges.values()].find((item) => item.code === code && item.expiresAt > now);
      if (!record || (record.identityHmac !== null && record.identityHmac !== identityHmac)) return false;
      record.identityHmac = identityHmac;
      return true;
    },
  };
  const context: ApiContext = {
    repository, verificationRepository: repository, wechatRepository: repository,
    emailHmacSecret: SECRET, wechatToken: WECHAT_TOKEN, environment: 'development', ...overrides,
  };
  return { repository, context, codes, sessions, challenges, starts };
}

export function apiRequest(path: string, init: RequestInit = {}): Request {
  return new Request(`https://api.example.com${path}`, init);
}

export function postJson(path: string, body?: unknown): Request {
  return apiRequest(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Visitor-Id': VISITOR_ID, Origin: ORIGIN },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export async function signedWechatUrl(token = WECHAT_TOKEN): Promise<string> {
  const timestamp = '1793491200';
  const nonce = 'nonce-123';
  const bytes = await crypto.subtle.digest('SHA-1', new TextEncoder().encode([token, timestamp, nonce].sort().join('')));
  const signature = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `https://api.example.com/api/wechat?signature=${signature}&timestamp=${timestamp}&nonce=${nonce}`;
}

export function messageXml(fields: { from?: string; type?: string; content?: string; event?: string }, cdata = true): string {
  const value = (text: string) => cdata ? `<![CDATA[${text}]]>` : text;
  return `<xml><ToUserName>${value('gh_haoo')}</ToUserName><FromUserName>${value(fields.from ?? 'openid-reader')}</FromUserName>`
    + `<MsgType>${value(fields.type ?? 'text')}</MsgType>`
    + (fields.content === undefined ? '' : `<Content>${value(fields.content)}</Content>`)
    + (fields.event === undefined ? '' : `<Event>${value(fields.event)}</Event>`) + '</xml>';
}
