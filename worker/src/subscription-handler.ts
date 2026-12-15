import {
  SubscriptionRequestSchema, SubscriptionTokenSchema, type SubscriptionRequest, type SubscriptionResult,
} from './contracts/subscription';
import type { SubscriptionRepository } from './subscription-repository';
import { constantTimeEqual, hmacSha256, normalizeEmail, randomVerificationToken, sha256 } from './verification';

const CONFIRMATION_TTL = 24 * 60 * 60 * 1000;

interface SubscriptionOptions {
  secret: string;
  environment: 'production' | 'development';
  verifyTurnstile?: (token: string) => Promise<boolean>;
  send?: (mail: { email: string; subject: string; text: string }) => Promise<void>;
}

function respond(result: SubscriptionResult, status = 200): Response {
  return Response.json(result, { status, headers: { 'Cache-Control': 'no-store' } });
}

function success(devToken?: string): Response {
  return respond({ success: true, data: devToken ? { devToken } : {} });
}

function failure(
  status: number, code: Extract<SubscriptionResult, { success: false }>['error']['code'],
  message: string, recoverable: boolean,
): Response {
  return respond({ success: false, error: { code, message, recoverable } }, status);
}

function invalidLink(): Response {
  return failure(400, 'CODE_INVALID', '链接无效或已过期。', false);
}

function confirmationMail(email: string, lang: SubscriptionRequest['lang'], token: string) {
  const url = `https://haoo-7.github.io/${lang === 'zh' ? 'zh/' : ''}subscribe/#confirm=${token}`;
  return lang === 'zh' ? {
    email,
    subject: '确认订阅 Haoo 的新文章',
    text: `请在 24 小时内打开下面的链接，确认订阅。以后每发一篇新文章，我会给你寄一封邮件，你随时可以退订。\n\n${url}\n\n如果你没有申请订阅，忽略这封邮件就好。\n\nHaoo`,
  } : {
    email,
    subject: 'Confirm your subscription to Haoo’s blog',
    text: `Open this link within 24 hours to confirm your subscription. I’ll email you whenever I publish a new post. You can unsubscribe anytime.\n\n${url}\n\nIf you didn’t sign up, just ignore this email.\n\nHaoo`,
  };
}

export class SubscriptionHandler {
  constructor(
    private readonly repository: SubscriptionRepository,
    private readonly options: SubscriptionOptions,
  ) {}

  get enabled(): boolean {
    return !!this.options.secret && (this.options.environment === 'development'
      || !!(this.options.verifyTurnstile && this.options.send));
  }

  async handle(request: Request, action: 'request' | 'confirm' | 'unsubscribe'): Promise<Response> {
    const body = await request.json().catch(() => null);
    if (!this.options.secret) {
      return failure(503, 'EMAIL_UNAVAILABLE', '订阅服务尚未配置。', false);
    }
    try {
      if (action === 'request') {
        const input = SubscriptionRequestSchema.safeParse(body);
        if (!input.success) return failure(400, 'VALIDATION_ERROR', '请检查邮箱地址和语言。', true);
        return await this.request(input.data);
      }
      const input = SubscriptionTokenSchema.safeParse(body);
      if (!input.success) return failure(400, 'VALIDATION_ERROR', '请检查邮件中的链接。', false);
      const { token } = input.data;
      if (action === 'confirm') {
        const confirmed = await this.repository.confirm(await sha256(token), Date.now());
        return confirmed ? success() : invalidLink();
      }

      const match = /^([1-9]\d{0,15})\.([0-9a-f]{64})$/.exec(token);
      if (!match || !Number.isSafeInteger(Number(match[1]))) return invalidLink();
      const signature = await hmacSha256(this.options.secret, `unsubscribe:${match[1]}`);
      if (!constantTimeEqual(signature, match[2])) return invalidLink();
      await this.repository.unsubscribe(Number(match[1]));
      return success();
    } catch {
      return failure(500, 'DATABASE_ERROR', '暂时无法处理订阅，请稍后重试。', true);
    }
  }

  private async request({ email: rawEmail, lang, turnstileToken }: SubscriptionRequest): Promise<Response> {
    const { environment, verifyTurnstile, send, secret } = this.options;
    if (environment === 'production') {
      if (!send) return failure(503, 'EMAIL_UNAVAILABLE', '邮件发送服务尚未配置。', false);
      if (!verifyTurnstile) return failure(503, 'TURNSTILE_REQUIRED', '人机验证服务尚未配置。', false);
      if (!turnstileToken) return failure(400, 'TURNSTILE_REQUIRED', '请先完成人机验证。', true);
      try {
        if (!await verifyTurnstile(turnstileToken)) {
          return failure(403, 'TURNSTILE_FAILED', '人机验证失败，请重试。', true);
        }
      } catch {
        return failure(503, 'TURNSTILE_FAILED', '人机验证暂时不可用，请稍后重试。', true);
      }
    }

    const email = normalizeEmail(rawEmail);
    const now = Date.now();
    if (!await this.repository.consumeAllowance(await hmacSha256(secret, email), now)) {
      return failure(429, 'RATE_LIMITED', '请求过于频繁，请稍后再试。', true);
    }
    const token = randomVerificationToken();
    const pending = await this.repository.savePending({
      email, lang, digest: await sha256(token), expiresAt: now + CONFIRMATION_TTL,
    });
    if (!pending) return success();
    if (!send) return success(token);
    try {
      await send(confirmationMail(email, lang, token));
      return success();
    } catch {
      return failure(503, 'EMAIL_UNAVAILABLE', '确认邮件暂时无法发送，请稍后重试。', true);
    }
  }
}
