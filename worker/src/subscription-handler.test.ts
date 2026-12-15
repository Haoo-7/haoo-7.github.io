import { describe, expect, it, vi } from 'vitest';
import { SubscriptionHandler } from './subscription-handler';
import { SubscriptionResultSchema } from './contracts/subscription';
import { hmacSha256, sha256 } from './verification';

const secret = 'test-secret';
const input = { email: ' Reader@Example.org ', lang: 'zh', turnstileToken: 'test-token' };

function setup() {
  const repository = {
    consumeAllowance: vi.fn(async () => true),
    savePending: vi.fn(async () => true),
    confirm: vi.fn(async () => true),
    unsubscribe: vi.fn(async () => {}),
    cleanupExpired: vi.fn(async () => {}),
  };
  const send = vi.fn<NonNullable<ConstructorParameters<typeof SubscriptionHandler>[1]['send']>>(async () => {});
  const verifyTurnstile = vi.fn(async () => true);
  const handler = new SubscriptionHandler(repository, { secret, environment: 'production', verifyTurnstile, send });
  return { repository, handler, verifyTurnstile, send };
}

async function post(handler: SubscriptionHandler, action: 'request' | 'confirm' | 'unsubscribe', input: unknown) {
  const request = new Request('https://example.org/api/subscriptions/' + action, {
    method: 'POST', body: JSON.stringify(input),
  });
  const response = await handler.handle(request, action);
  expect(response.headers.get('cache-control')).toBe('no-store');
  return { status: response.status, ...SubscriptionResultSchema.parse(await response.json()) };
}

describe('订阅请求与确认', () => {
  it.each(['zh', 'en'])('按 %s 发送带片段标识的确认链接，仅保存令牌摘要', async (lang) => {
    const { handler, repository, send } = setup();
    expect(await post(handler, 'request', { ...input, lang })).toEqual({ status: 200, success: true, data: {} });
    const [mail] = send.mock.calls[0];
    const url = new URL(mail.text.match(/https:\/\/[^\s]+/)![0]);
    expect(url.origin + url.pathname).toBe(`https://haoo-7.github.io/${lang === 'zh' ? 'zh/' : ''}subscribe/`);
    expect(url.search).toBe('');
    expect(url.hash).toMatch(/^#confirm=.+/);
    const token = url.hash.slice('#confirm='.length);
    const digest = await sha256(token);
    expect(mail.email).toBe('reader@example.org');
    expect(repository.savePending).toHaveBeenCalledWith({ email: mail.email, lang, digest, expiresAt: expect.any(Number) });
    expect(await post(handler, 'confirm', { token })).toMatchObject({ success: true });
    expect(repository.confirm).toHaveBeenCalledWith(digest, expect.any(Number));
    repository.confirm.mockResolvedValueOnce(false);
    expect(await post(handler, 'confirm', { token })).toMatchObject({ error: { code: 'CODE_INVALID', recoverable: false } });
  });

  it('未通过校验与人机验证时不写库、不发信', async () => {
    const { handler, repository, send, verifyTurnstile } = setup();
    expect(await post(handler, 'request', { ...input, lang: 'de' })).toMatchObject({ status: 400 });
    expect(await post(handler, 'request', { ...input, turnstileToken: '' })).toMatchObject({ error: { code: 'TURNSTILE_REQUIRED' } });
    verifyTurnstile.mockResolvedValueOnce(false);
    expect(await post(handler, 'request', input)).toMatchObject({ error: { code: 'TURNSTILE_FAILED' } });
    expect(repository.consumeAllowance).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('已订阅地址响应相同且不再发信，仍受限流约束', async () => {
    const { handler, repository, send } = setup();
    repository.savePending.mockResolvedValueOnce(false);
    expect(await post(handler, 'request', input)).toEqual({ status: 200, success: true, data: {} });
    repository.consumeAllowance.mockResolvedValueOnce(false);
    expect(await post(handler, 'request', input)).toMatchObject({ status: 429, error: { code: 'RATE_LIMITED' } });
    expect(repository.savePending).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
  });

  it('生产环境未配置或发送失败时不会假成功，只有无发送器的开发环境返回 devToken', async () => {
    const { handler, repository, send, verifyTurnstile } = setup();
    const unavailable = new SubscriptionHandler(repository, { secret, environment: 'production', verifyTurnstile });
    expect(await post(unavailable, 'request', input)).toMatchObject({ status: 503, error: { code: 'EMAIL_UNAVAILABLE' } });
    send.mockRejectedValueOnce(new Error('unavailable'));
    expect(await post(handler, 'request', input)).toMatchObject({ status: 503, error: { code: 'EMAIL_UNAVAILABLE', recoverable: true } });
    const local = new SubscriptionHandler(repository, { secret, environment: 'development' });
    expect(await post(local, 'request', { email: input.email, lang: input.lang })).toMatchObject({ data: { devToken: expect.any(String) } });
  });

  it('退订只接受签名与 ID 一致的链接', async () => {
    const { handler, repository } = setup();
    const signature = await hmacSha256(secret, 'unsubscribe:42');
    expect(await post(handler, 'unsubscribe', { token: '43.' + signature })).toMatchObject({ error: { code: 'CODE_INVALID' } });
    expect(repository.unsubscribe).not.toHaveBeenCalled();
    expect(await post(handler, 'unsubscribe', { token: '42.' + signature })).toEqual({ status: 200, success: true, data: {} });
    expect(repository.unsubscribe).toHaveBeenCalledWith(42);
  });
});
