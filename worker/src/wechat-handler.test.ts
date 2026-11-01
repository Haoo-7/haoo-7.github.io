import { describe, expect, it, vi } from 'vitest';
import worker, { handleApiRequest } from './index';
import { hmacSha256, sha256 } from './verification';
import { verificationLimits } from './verification-handler';
import { WechatVerificationHandler, wechatVerificationLimits } from './wechat-verification-handler';
import { apiRequest, createFixture, messageXml, ORIGIN, postJson, SECRET, signedWechatUrl, VISITOR_ID, WECHAT_TOKEN } from './testing/fixtures';

type Challenge = { challengeId: string; code: string; expiresAt: number };

async function start(context: ReturnType<typeof createFixture>['context']): Promise<Challenge> {
  const response = await handleApiRequest(postJson('/api/comments/verification/wechat/start'), context);
  expect(response.status).toBe(200);
  expect(response.headers.has('Set-Cookie')).toBe(false);
  return (await response.json() as { data: Challenge }).data;
}

async function push(context: ReturnType<typeof createFixture>['context'], xml: string): Promise<Response> {
  const response = await handleApiRequest(new Request(await signedWechatUrl(), {
    method: 'POST', headers: { 'Content-Type': 'application/xml', Origin: ORIGIN }, body: xml,
  }), context);
  expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);
  expect(response.headers.has('Set-Cookie')).toBe(false);
  return response;
}

describe('公众号回调', () => {
  it('GET 签名通过时原样回 echostr，不需要身份密钥', async () => {
    const url = new URL(await signedWechatUrl());
    const echo = 'echo<&中文';
    url.searchParams.set('echostr', echo);
    const response = await worker.fetch(new Request(url), { DB: undefined as unknown as D1Database, WECHAT_TOKEN });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/plain');
    expect(await response.text()).toBe(echo);
  });

  it.each(['GET', 'POST'])('%s 错签名、缺失参数均返回 403', async (method) => {
    const { context, repository } = createFixture();
    const claim = vi.spyOn(repository, 'claimWechatCode');
    for (const url of [(await signedWechatUrl()).replace(/signature=[^&]+/, `signature=${'0'.repeat(40)}`), 'https://api.example.com/api/wechat']) {
      const response = await handleApiRequest(new Request(url, { method }), context);
      expect(response.status).toBe(403);
    }
    expect(claim).not.toHaveBeenCalled();
  });

  it('没配置 WECHAT_TOKEN 时返回 503', async () => {
    const { context } = createFixture({ wechatToken: undefined });
    expect((await handleApiRequest(new Request(await signedWechatUrl()), context)).status).toBe(503);
  });

  it.each([true, false])('六位码命中标记身份并返回成功 XML，支持 CDATA=%s', async (cdata) => {
    const { context, challenges, repository } = createFixture();
    const challenge = await start(context);
    expect(challenge.code).toMatch(/^\d{6}$/);
    expect(challenges.has(await sha256(challenge.challengeId))).toBe(true);
    expect(challenges.has(challenge.challengeId)).toBe(false);
    const claim = vi.spyOn(repository, 'claimWechatCode');
    const response = await push(context, messageXml({ content: ` ${challenge.code} ` }, cdata));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/xml');
    const xml = await response.text();
    expect(xml).toContain('<ToUserName><![CDATA[openid-reader]]></ToUserName>');
    expect(xml).toContain('<FromUserName><![CDATA[gh_haoo]]></FromUserName>');
    expect(xml).toMatch(/<CreateTime>\d{10}<\/CreateTime>/);
    expect(xml).toContain('验证成功，回到网页就可以留言了。');
    const identity = await hmacSha256(SECRET, 'wechat:openid-reader');
    expect(challenges.get(await sha256(challenge.challengeId))?.identityHmac).toBe(identity);
    expect(claim).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([...challenges.values()])).not.toContain('openid-reader');
  });

  it('同一微信用户重发仍成功，其他身份不能抢已验证的码', async () => {
    const { context, challenges } = createFixture();
    const challenge = await start(context);
    for (let count = 0; count < 2; count += 1) {
      expect(await (await push(context, messageXml({ content: challenge.code }))).text()).toContain('验证成功');
    }
    expect(await (await push(context, messageXml({ from: 'another-openid', content: challenge.code }))).text()).toContain('验证码不对或已过期');
    expect(challenges.get(await sha256(challenge.challengeId))?.identityHmac).toBe(await hmacSha256(SECRET, 'wechat:openid-reader'));
  });

  it('错码或过期码回复失败，不写入身份', async () => {
    const { context, challenges } = createFixture();
    expect(await (await push(context, messageXml({ content: '000000' }))).text()).toContain('验证码不对或已过期');
    const challenge = await start(context);
    const record = challenges.get(await sha256(challenge.challengeId))!;
    record.expiresAt = Date.now() - 1;
    expect(await (await push(context, messageXml({ content: challenge.code }))).text()).toContain('验证码不对或已过期');
    expect(record.identityHmac).toBeNull();
  });

  it('subscribe 默认欢迎语和配置欢迎语均可用', async () => {
    const { context } = createFixture();
    const xml = messageXml({ type: 'event', event: 'subscribe' });
    expect(await (await push(context, xml)).text()).toContain('谢谢关注。想在 Haoo 的网站留言，请把网页上的 6 位验证码发到这里。');
    context.wechatWelcomeText = '自定义欢迎语';
    expect(await (await push(context, xml)).text()).toContain('自定义欢迎语');
  });

  it.each([{ content: 'hello' }, { type: 'image' }, { type: 'event', event: 'unsubscribe' }])('其他消息默认返回纯文本 success：%j', async (fields) => {
    const { context } = createFixture();
    const response = await push(context, messageXml(fields));
    expect(response.headers.get('Content-Type')).toBe('text/plain');
    expect(await response.text()).toBe('success');
  });

  it.each([{ type: 'event', event: 'unsubscribe' }, { type: 'event', event: 'CLICK' }, { type: 'event', event: 'LOCATION' }])('配置了默认回复，事件仍只回 success：%j', async (fields) => {
    const { context } = createFixture({ wechatDefaultReply: '收到' });
    expect(await (await push(context, messageXml(fields))).text()).toBe('success');
  });

  it('核对验证码时数据库出错，回复读者稍后再试而不是 500', async () => {
    const { context, repository } = createFixture();
    context.wechatRepository = { ...repository, claimWechatCode: async () => { throw new Error('D1 down'); } };
    const response = await push(context, messageXml({ content: '123456' }));
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('验证暂时失败，请稍后再试。');
  });

  it('默认回复可配置，CDATA 的结束标记会拆分', async () => {
    const { context } = createFixture({ wechatDefaultReply: '收到 ]]> 谢谢' });
    const response = await push(context, messageXml({ content: 'hello' }));
    expect(await response.text()).toContain('<Content><![CDATA[收到 ]]]]><![CDATA[> 谢谢]]></Content>');
  });

  it('非 CDATA 内容解码 XML 实体', async () => {
    const { context } = createFixture();
    const challenge = await start(context);
    const encoded = challenge.code.split('').map((digit) => `&#${digit.charCodeAt(0)};`).join('');
    expect(await (await push(context, messageXml({ content: encoded }, false))).text()).toContain('验证成功');
  });

  it('按 UTF-8 字节数拒绝超过 16KB 的消息，即使没有 Content-Length', async () => {
    const { context, repository } = createFixture();
    const claim = vi.spyOn(repository, 'claimWechatCode');
    const response = await push(context, messageXml({ content: '汉'.repeat(6000) }));
    expect(response.status).toBe(413);
    expect(claim).not.toHaveBeenCalled();
  });

  it('拒绝缺失身份字段或带实体声明的 XML', async () => {
    const { context } = createFixture();
    for (const xml of ['<xml><MsgType>text</MsgType></xml>', '<!DOCTYPE xml [<!ENTITY value SYSTEM "file:///etc/passwd">]><xml/>']) {
      expect((await push(context, xml)).status).toBe(400);
    }
  });
});

describe('公众号网页验证', () => {
  it('轮询从未验证到验证成功，只返回一次 90 天会话并可用于评论', async () => {
    const { context, challenges, sessions, repository } = createFixture();
    const createComment = vi.spyOn(repository, 'createComment');
    const challenge = await start(context);
    const poll = () => handleApiRequest(postJson('/api/comments/verification/wechat/status', { challengeId: challenge.challengeId }), context);
    expect(await (await poll()).json()).toEqual({ success: true, data: { verified: false, expiresAt: challenge.expiresAt } });
    await push(context, messageXml({ content: challenge.code }));
    const before = Date.now();
    const results = await Promise.all([poll(), poll()]);
    expect(results.map((response) => response.status).sort()).toEqual([200, 400]);
    const verified = await results.find((response) => response.status === 200)!.json() as { data: { verified: boolean; sessionToken: string; expiresAt: number } };
    expect(verified.data.verified).toBe(true);
    expect(verified.data.expiresAt).toBeGreaterThanOrEqual(before + verificationLimits.sessionTtlMs);
    expect(challenges.size).toBe(0);
    expect(sessions.size).toBe(1);
    expect(sessions.has(await sha256(verified.data.sessionToken))).toBe(true);
    expect(await (await poll()).json()).toMatchObject({ success: false, error: { code: 'CODE_INVALID' } });
    const commentRequest = postJson('/api/posts/test-post/comments', { displayName: '读者', content: '微信验证评论' });
    commentRequest.headers.set('Authorization', `Bearer ${verified.data.sessionToken}`);
    expect((await handleApiRequest(commentRequest, context)).status).toBe(201);
    expect(createComment).toHaveBeenCalledWith(expect.objectContaining({ emailHmac: await hmacSha256(SECRET, 'wechat:openid-reader') }));
  });

  it('未知或已过期挑战返回 CODE_INVALID', async () => {
    const { context, challenges } = createFixture();
    const challenge = await start(context);
    challenges.get(await sha256(challenge.challengeId))!.expiresAt = Date.now();
    for (const challengeId of ['missing', challenge.challengeId]) {
      const response = await handleApiRequest(postJson('/api/comments/verification/wechat/status', { challengeId }), context);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ success: false, error: { code: 'CODE_INVALID', recoverable: true } });
    }
  });

  it('无效的轮询请求返回 VALIDATION_ERROR', async () => {
    const { context } = createFixture();
    for (const body of [undefined, {}, { challengeId: '' }, { challengeId: 1 }]) {
      const response = await handleApiRequest(postJson('/api/comments/verification/wechat/status', body), context);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    }
  });

  it.each(['wechatToken', 'emailHmacSecret'] as const)('缺少 %s 时 start 返回不可重试 503', async (key) => {
    const { context } = createFixture({ [key]: undefined });
    const response = await handleApiRequest(postJson('/api/comments/verification/wechat/start'), context);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: 'WECHAT_UNAVAILABLE', recoverable: false } });
  });

  it('实际入口不以本地邮箱调试密钥开启公众号验证', async () => {
    const env = { DB: undefined as unknown as D1Database, WECHAT_TOKEN };
    const methods = await worker.fetch(new Request('http://localhost/api/comments/verification/methods'), env);
    // 本地入口：邮箱靠 devCode 可用，公众号仍然不开
    expect(await methods.json()).toEqual({ success: true, data: { email: true, wechat: false } });
    const start = await worker.fetch(new Request('http://localhost/api/comments/verification/wechat/start', {
      method: 'POST', headers: { 'X-Visitor-Id': VISITOR_ID },
    }), env);
    expect(start.status).toBe(503);
    expect(await start.json()).toMatchObject({ error: { code: 'WECHAT_UNAVAILABLE', recoverable: false } });
  });

  it('同一访客 10 分钟内最多 5 次，消费挑战不重置限流', async () => {
    const { context, challenges } = createFixture();
    for (let count = 0; count < 5; count += 1) {
      await start(context);
      challenges.clear();
    }
    const limited = await handleApiRequest(postJson('/api/comments/verification/wechat/start'), context);
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED', recoverable: true } });
    const another = postJson('/api/comments/verification/wechat/start');
    another.headers.set('X-Visitor-Id', crypto.randomUUID());
    expect((await handleApiRequest(another, context)).status).toBe(200);
  });

  it.each([
    [false, false, false, false, false], [true, true, true, true, true],
    [false, true, true, false, true], [true, false, true, true, false], [true, true, false, false, false],
  ])('methods 按实际配置报告能力：%j %j %j', async (email, wechat, secret, expectedEmail, expectedWechat) => {
    const { context } = createFixture({
      sendVerificationEmail: email ? async () => undefined : undefined,
      wechatToken: wechat ? WECHAT_TOKEN : undefined, emailHmacSecret: secret ? SECRET : undefined,
      environment: 'production',
    });
    const response = await handleApiRequest(apiRequest('/api/comments/verification/methods'), context);
    expect(await response.json()).toEqual({ success: true, data: { email: expectedEmail, wechat: expectedWechat } });
  });

  it('开发环境没配 Resend 时邮箱也算可用，验证码放在 devCode 里', async () => {
    const { context } = createFixture({ sendVerificationEmail: undefined });
    const methods = await handleApiRequest(apiRequest('/api/comments/verification/methods'), context);
    expect(await methods.json()).toMatchObject({ data: { email: true } });
    const request = await handleApiRequest(postJson('/api/comments/verification/request', { email: 'reader@example.com' }), context);
    expect(await request.json()).toMatchObject({ success: true, data: { devCode: expect.stringMatching(/^\d{6}$/) } });
  });
});

describe('公众号挑战边界', () => {
  it('随机码冲突时重新生成，已过期码可以复用', async () => {
    const { repository, challenges } = createFixture();
    let now = Date.now();
    const randomCode = vi.fn().mockReturnValueOnce('123456').mockReturnValueOnce('123456').mockReturnValue('654321');
    const handler = new WechatVerificationHandler(repository, repository, { secret: SECRET, now: () => now, randomCode });
    const first = await handler.start(VISITOR_ID);
    const second = await handler.start(VISITOR_ID);
    expect(first).toMatchObject({ data: { code: '123456' } });
    expect(second).toMatchObject({ data: { code: '654321' } });
    expect(randomCode).toHaveBeenCalledTimes(3);
    expect(challenges.size).toBe(2);
    now += wechatVerificationLimits.challengeTtlMs;
    const reuse = await handler.start(VISITOR_ID);
    expect(reuse).toMatchObject({ success: true, data: { code: '654321' } });
  });

  it('碰撞重试有上限，不会无限循环', async () => {
    const { repository } = createFixture();
    const handler = new WechatVerificationHandler(repository, repository, { secret: SECRET, randomCode: () => '123456' });
    await handler.start(VISITOR_ID);
    const save = vi.spyOn(repository, 'saveWechatChallenge');
    expect(await handler.start(VISITOR_ID)).toMatchObject({ success: false, error: { code: 'WECHAT_UNAVAILABLE', recoverable: true } });
    expect(save).toHaveBeenCalledTimes(20);
  });
});
