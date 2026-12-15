import { D1SubscriptionRepository } from './subscription-repository';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { handleApiRequest } from './index';
import { D1EngagementRepository } from './d1-repository';
import { sha256 } from './verification';
import { apiRequest, createFixture, ORIGIN, postJson, VISITOR_ID } from './testing/fixtures';

describe('handleApiRequest', () => {
  it('验证状态接口不返回身份信息', async () => {
    const { context } = createFixture();
    const response = await handleApiRequest(apiRequest('/api/comments/verification/status'), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, data: { verified: false } });
  });

  it('邮箱验证码返回 JSON 会话，并通过 Bearer 查询状态和提交评论', async () => {
    const { repository, context } = createFixture();
    const createComment = vi.spyOn(repository, 'createComment');
    const requested = await handleApiRequest(postJson('/api/comments/verification/request', { email: ' Reader@Example.com ' }), context);
    const requestedBody = await requested.json() as { data: { devCode: string } };
    expect(requestedBody.data.devCode).toMatch(/^\d{6}$/);
    const verified = await handleApiRequest(postJson('/api/comments/verification/verify', {
      email: 'reader@example.com', code: requestedBody.data.devCode,
    }), context);
    expect(verified.status).toBe(200);
    expect(verified.headers.has('Set-Cookie')).toBe(false);
    const { data } = await verified.json() as { data: { sessionToken: string; expiresAt: number } };
    const status = await handleApiRequest(apiRequest('/api/comments/verification/status', {
      headers: { Authorization: `Bearer ${data.sessionToken}` },
    }), context);
    expect(await status.json()).toEqual({ success: true, data: { verified: true, expiresAt: data.expiresAt } });
    const request = postJson('/api/posts/test-post/comments', { displayName: 'Haoo', content: '**已验证评论**' });
    request.headers.set('Authorization', `Bearer ${data.sessionToken}`);
    const comment = await handleApiRequest(request, context);
    expect(comment.status).toBe(201);
    expect(createComment).toHaveBeenCalledWith(expect.objectContaining({ visitorId: VISITOR_ID, emailHmac: expect.stringMatching(/^[a-f0-9]{64}$/) }));
    expect(comment.headers.has('Set-Cookie')).toBe(false);
  });

  it('无效或过期 Bearer 不能发评论', async () => {
    const { context, sessions } = createFixture();
    sessions.set(await sha256('expired'), { emailHmac: 'a'.repeat(64), expiresAt: Date.now() - 1 });
    for (const authorization of ['', 'Basic token', 'Bearer invalid', 'Bearer expired']) {
      const request = postJson('/api/posts/test-post/comments', { displayName: 'Haoo', content: '已验证评论' });
      request.headers.set('Authorization', authorization);
      const response = await handleApiRequest(request, context);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: { code: 'VERIFICATION_REQUIRED' } });
    }
  });

  it('旧 cookie 不再作为访客或评论会话凭证', async () => {
    const { context, sessions } = createFixture();
    sessions.set(await sha256('valid-session'), { emailHmac: 'a'.repeat(64), expiresAt: Date.now() + 60_000 });
    const headers = { Cookie: `haoo_visitor=${VISITOR_ID}; haoo_comment_session=valid-session` };
    const status = await handleApiRequest(apiRequest('/api/comments/verification/status', { headers }), context);
    expect(await status.json()).toEqual({ success: true, data: { verified: false } });
    const view = await handleApiRequest(apiRequest('/api/posts/test-post/view', { method: 'POST', headers }), context);
    expect(view.status).toBe(400);
    const comment = postJson('/api/posts/test-post/comments', { displayName: '读者', content: '旧会话不能登录' });
    comment.headers.set('Cookie', headers.Cookie);
    expect((await handleApiRequest(comment, context)).status).toBe(401);
  });

  it('有效访客请求头用于互动查询', async () => {
    const { repository, context } = createFixture();
    const read = vi.spyOn(repository, 'getEngagement');
    const response = await handleApiRequest(apiRequest('/api/posts/test-post/engagement', { headers: { 'X-Visitor-Id': VISITOR_ID } }), context);
    expect(await response.json()).toEqual({ success: true, data: { views: 4, likes: 2, liked: false, comments: [] } });
    expect(read).toHaveBeenCalledWith({ slug: 'test-post', visitorId: VISITOR_ID });
  });

  it.each([undefined, 'invalid'])('互动 GET 无有效访客标识时使用一次性 UUID：%s', async (visitorId) => {
    const { repository, context } = createFixture();
    const read = vi.spyOn(repository, 'getEngagement');
    for (let count = 0; count < 2; count += 1) {
      const response = await handleApiRequest(apiRequest('/api/posts/test-post/engagement', { headers: visitorId ? { 'X-Visitor-Id': visitorId } : {} }), context);
      expect(response.status).toBe(200);
      expect(response.headers.has('Set-Cookie')).toBe(false);
    }
    const ids = read.mock.calls.map(([input]) => input.visitorId);
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it.each(['view', 'like'])('带访客标识写入 %s', async (action) => {
    const { context } = createFixture();
    const response = await handleApiRequest(postJson(`/api/posts/test-post/${action}`), context);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(action === 'view'
      ? { success: true, data: { views: 5, counted: true } }
      : { success: true, data: { likes: 3, liked: true } });
  });

  it.each(['view', 'like', 'comments', 'wechat/start'])('%s POST 缺失或无效访客标识返回 400', async (action) => {
    const { context } = createFixture();
    const path = action === 'wechat/start' ? '/api/comments/verification/wechat/start' : `/api/posts/test-post/${action}`;
    for (const visitor of ['', 'not-a-uuid']) {
      const response = await handleApiRequest(apiRequest(path, { method: 'POST', headers: { 'X-Visitor-Id': visitor } }), context);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ success: false, error: { code: 'VALIDATION_ERROR', message: '缺少访客标识，请刷新页面。', recoverable: true } });
    }
  });

  it('本地无会话仓储时保留评论调试行为', async () => {
    const { context } = createFixture({ verificationRepository: undefined });
    const response = await handleApiRequest(postJson('/api/posts/test-post/comments', { displayName: 'Haoo', content: '本地评论' }), context);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ data: { pending: false } });
  });

  it('生产环境仍要求 Turnstile', async () => {
    const { context } = createFixture({ environment: 'production' });
    const response = await handleApiRequest(postJson('/api/posts/test-post/comments', { displayName: 'Haoo', content: '生产评论' }), context);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: 'TURNSTILE_REQUIRED' } });
  });

  it('代理并规范化网易云歌单元数据', async () => {
    const { context } = createFixture({ musicFetcher: async (input) => {
      expect(input).toContain('id=2794581085');
      return Response.json([{ id: 99, title: '测试歌曲', artist: '测试歌手', cover: 'https://cdn.example.com/cover.jpg', audioUrl: 'https://cdn.example.com/song.mp3' }]);
    } });
    const response = await handleApiRequest(apiRequest('/api/music/playlist'), context);
    expect(await response.json()).toEqual({ playlistId: '2794581085', tracks: [{
      id: '99', title: '测试歌曲', artist: '测试歌手', cover: 'https://cdn.example.com/cover.jpg', audioUrl: 'https://cdn.example.com/song.mp3',
    }] });
  });
});

describe('独立 API 与 CORS', () => {
  it('serves the empty Now list without a visitor ID and with allowlisted CORS', async () => {
    const { context } = createFixture();
    const response = await handleApiRequest(apiRequest('/api/now', { headers: { Origin: ORIGIN } }), context);
    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ success: true, data: { updatedAt: null, entries: [] } });
  });

  it.each([ORIGIN, 'http://localhost:4321', 'http://127.0.0.1:4321'])('允许默认来源 %s', async (origin) => {
    const { context } = createFixture();
    const response = await handleApiRequest(apiRequest('/api/comments/verification/status', { headers: { Origin: origin } }), context);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(response.headers.get('Vary')).toBe('Origin');
    expect(response.headers.has('Access-Control-Allow-Credentials')).toBe(false);
  });

  it.each([undefined, 'https://evil.example', 'https://haoo-7.github.io.evil.example', 'null'])('不允许来源没有任何 CORS 头：%s', async (origin) => {
    const { context } = createFixture();
    const response = await handleApiRequest(apiRequest('/api/comments/verification/status', { headers: origin ? { Origin: origin } : {} }), context);
    expect([...response.headers.keys()].filter((key) => key.startsWith('access-control-') || key === 'vary')).toEqual([]);
  });

  it('配置来源覆盖默认名单，并去除分隔空格', async () => {
    const { context } = createFixture({ allowedOrigins: ' https://other.example, https://second.example ' });
    for (const origin of [ORIGIN, 'https://second.example']) {
      const response = await handleApiRequest(apiRequest('/api/not-found', { headers: { Origin: origin } }), context);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin === ORIGIN ? null : origin);
    }
  });

  it('预检 204 并声明请求头、方法和缓存时间', async () => {
    const { context } = createFixture();
    const response = await handleApiRequest(apiRequest('/api/posts/test-post/comments', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), context);
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(response.headers.get('Access-Control-Allow-Methods')).toBe('GET, POST, OPTIONS');
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe('Content-Type, Authorization, X-Visitor-Id');
    expect(response.headers.get('Access-Control-Max-Age')).toBe('86400');
    expect(response.headers.has('Access-Control-Allow-Credentials')).toBe(false);
  });

  it.each(['/api/wechat', '/api/admin/comments'])('%s 不提供 CORS 或浏览器预检', async (path) => {
    const { context } = createFixture();
    for (const method of ['GET', 'POST', 'OPTIONS']) {
      const response = await handleApiRequest(apiRequest(path, { method, headers: { Origin: ORIGIN } }), context);
      expect(response.status).not.toBe(204);
      expect([...response.headers.keys()].some((key) => key.startsWith('access-control-') || key === 'vary')).toBe(false);
    }
  });

  it('拒绝来源的预检仍为 204，但不附加 CORS 头', async () => {
    const { context } = createFixture();
    const response = await handleApiRequest(apiRequest('/api/missing', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), context);
    expect(response.status).toBe(204);
    expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);
    expect(response.headers.has('Access-Control-Allow-Methods')).toBe(false);
  });

  it('400、404 和 500 错误仍允许合法来源读取', async () => {
    const { context, repository } = createFixture();
    vi.spyOn(repository, 'consumeWechatAllowance').mockRejectedValue(new Error('数据库故障'));
    for (const [path, method, status] of [
      ['/api/posts/test-post/like', 'POST', 400], ['/api/missing', 'GET', 404], ['/api/comments/verification/wechat/start', 'POST', 500],
    ] as const) {
      const request = status === 500 ? postJson(path) : apiRequest(path, { method, headers: { Origin: ORIGIN } });
      const response = await handleApiRequest(request, context);
      expect(response.status).toBe(status);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
      expect(response.headers.has('Set-Cookie')).toBe(false);
    }
  });

  it('入口非 API 路径返回 JSON 404，且无需静态资源或数据库绑定', async () => {
    const response = await worker.fetch(apiRequest('/article'), { DB: undefined as unknown as D1Database });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ success: false, error: { code: 'NOT_FOUND', message: '接口不存在。', recoverable: false } });
  });

  it.each([
    ['/api/comments/verification/status', 'GET'], ['/api/comments/verification/methods', 'GET'],
    ['/api/posts/test-post/engagement', 'GET'], ['/api/posts/test-post/view', 'POST'],
    ['/api/posts/test-post/like', 'POST'], ['/api/posts/test-post/comments', 'POST'],
    ['/api/comments/verification/request', 'POST'], ['/api/comments/verification/verify', 'POST'],
    ['/api/comments/verification/wechat/start', 'POST'], ['/api/comments/verification/wechat/status', 'POST'],
    ['/api/admin/comments', 'GET'], ['/api/wechat', 'GET'], ['/api/missing', 'GET'], ['/missing', 'GET'],
    ['/api/posts/test-post/like', 'OPTIONS'],
  ])('各接口不设置 cookie：%s %s', async (path, method) => {
    const { context } = createFixture();
    const response = await handleApiRequest(apiRequest(path, { method, headers: { Origin: ORIGIN, 'X-Visitor-Id': VISITOR_ID } }), context);
    expect(response.headers.has('Set-Cookie')).toBe(false);
  });
});

describe('scheduled', () => {
  const unused = () => { throw new Error('Unexpected D1 query'); };
  const DB: D1Database = { prepare: unused, batch: unused, exec: unused, withSession: unused, dump: unused };

  afterEach(() => { vi.restoreAllMocks(); });

  it('默认审核 Cron 使用 GLM 处理简短正向反馈并解析 Chat Completions', async () => {
    vi.spyOn(D1EngagementRepository.prototype, 'listAiCandidates').mockResolvedValue([
      { commentId: 2, attempts: 0, slug: 'ai-assisted-learning', displayName: 'Haoo', content: 'good' },
    ]);
    const claim = vi.spyOn(D1EngagementRepository.prototype, 'claimAiReview').mockResolvedValue(true);
    const moderate = vi.spyOn(D1EngagementRepository.prototype, 'moderateComment').mockResolvedValue(null);
    const model = '@cf/zai-org/glm-4.7-flash';
    const verdict = { decision: 'approve', confidence: 0.95, reason: 'Positive feedback' };
    const run = vi.fn().mockResolvedValue({ object: 'chat.completion', choices: [{
      finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(verdict) },
    }] });
    await worker.scheduled({ cron: '*/15 * * * *', scheduledTime: 0, noRetry() {} }, { DB, AI: { run } });
    expect(claim).toHaveBeenCalledWith(2, 0, model);
    expect(run.mock.calls[0][0]).toBe(model);
    expect(moderate).toHaveBeenCalledWith({
      commentId: 2, action: 'approve', adminId: 'ai-moderator', expectedStatus: 'pending',
    }, { ...verdict, model, attempts: 1 });
  });

  it.each([
    ['17 3 * * *', 'true', true, 1, 0],
    ['17 3 * * *', 'false', false, 1, 0],
    ['*/15 * * * *', 'true', true, 0, 1],
    ['*/15 * * * *', undefined, true, 0, 1],
    ['*/15 * * * *', 'false', true, 0, 0],
    ['*/15 * * * *', 'true', false, 0, 0],
    ['0 * * * *', 'true', true, 0, 0],
    ['*/15 * * * * ', 'true', true, 0, 0],
  ] as const)('只按精确 cron、开关和绑定执行 %s %s %s', async (cron, enabled, bound, cleanups, batches) => {
    const subscriptions = vi.spyOn(D1SubscriptionRepository.prototype, 'cleanupExpired').mockResolvedValue();
    const cleanup = vi.spyOn(D1EngagementRepository.prototype, 'cleanupExpiredVerification').mockResolvedValue();
    const list = vi.spyOn(D1EngagementRepository.prototype, 'listAiCandidates').mockResolvedValue([]);
    const run = vi.fn();
    await worker.scheduled({ cron, scheduledTime: 0, noRetry() {} }, {
      DB, AI: bound ? { run } : undefined, AI_MODERATION_ENABLED: enabled,
    });
    expect(cleanup).toHaveBeenCalledTimes(cleanups);
    expect(subscriptions).toHaveBeenCalledTimes(cleanups);
    expect(list).toHaveBeenCalledTimes(batches);
    expect(run).not.toHaveBeenCalled();
  });
});
