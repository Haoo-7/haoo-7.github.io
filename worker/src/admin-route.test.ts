import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdminRepository } from './admin-handler';
import worker, { handleApiRequest } from './index';
import { createFixture, ORIGIN } from './testing/fixtures';

const localUrl = 'http://127.0.0.1:8787';
const productionUrl = 'https://api.example.com';
const teamDomain = 'https://team.example';
const audience = 'test-access-audience';
const database = undefined as unknown as D1Database;

function request(base: string, path: string, init: RequestInit = {}): Request {
  const headers = new Headers(init.headers);
  headers.set('Origin', ORIGIN);
  return new Request(base + path, { ...init, headers });
}

function expectAdminHeaders(response: Response): void {
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(response.headers.get('X-Frame-Options')).toBe('DENY');
  expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
  expect([...response.headers.keys()].filter((key) => key.startsWith('access-control-') || key === 'vary')).toEqual([]);
}

async function expectAdminPage(response: Response): Promise<string> {
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
  expectAdminHeaders(response);
  const html = await response.text();
  const nonce = html.match(/<script nonce="([^"]+)">/)?.[1];
  expect(nonce).toBeTruthy();
  expect(response.headers.get('Content-Security-Policy')).toContain(`script-src 'nonce-${nonce}'`);
  expect(response.headers.get('Content-Security-Policy')).toContain(`style-src 'nonce-${nonce}'`);
  expect(response.headers.get('Content-Security-Policy')).toContain("form-action 'none'");
  expect(response.headers.get('Content-Security-Policy')).toContain("connect-src 'self'");
  expect(html).toContain(`<style nonce="${nonce}">`);
  expect(html).toContain('<title>管理后台 · Haoo Blog</title>');
  expect(html).toContain('<h1>评论审核</h1>');
  expect(html).toContain('data-status="pending" aria-pressed="true">待审核</button>');
  expect(html).toContain('data-status="approved" aria-pressed="false">已通过</button>');
  expect(html).toContain('data-status="rejected" aria-pressed="false">已拒绝</button>');
  expect(html).toContain('加载更多');
  expect(html).toContain("textElement('span', comment.displayName)");
  expect(html).toContain("textElement('p', comment.content)");
  expect(html).toContain('element.textContent = text');
  expect(html).not.toMatch(/<script[^>]+src=|\.innerHTML|comment\.contentHtml/);
  return html;
}

function adminFixture() {
  const repository = {
    listComments: vi.fn(async () => ({ comments: [], nextCursor: null })),
    moderateComment: vi.fn<AdminRepository['moderateComment']>().mockResolvedValue({ deleted: true }),
  };
  const { context } = createFixture({ adminRepository: repository });
  return { repository, context };
}

function base64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function accessSigner() {
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: Uint8Array.of(1, 0, 1), hash: 'SHA-256' };
  const keys = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify']) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey('jwk', keys.publicKey);
  const kid = 'test-key';
  const fetchJwks = vi.fn(async () => Response.json({ keys: [{ ...jwk, kid }] }));
  vi.stubGlobal('fetch', fetchJwks);
  const encode = (value: object) => base64Url(new TextEncoder().encode(JSON.stringify(value)));
  const sign = async (claims: Record<string, unknown> = {}) => {
    const data = `${encode({ alg: 'RS256', kid })}.${encode({
      iss: teamDomain, aud: [audience], sub: 'test-admin', exp: Math.floor(Date.now() / 1000) + 60, ...claims,
    })}`;
    const signature = await crypto.subtle.sign(algorithm.name, keys.privateKey, new TextEncoder().encode(data));
    return `${data}.${base64Url(new Uint8Array(signature))}`;
  };
  return { sign, fetchJwks };
}

afterEach(() => vi.unstubAllGlobals());

describe('admin routes', () => {
  it('creates Now entries after loopback admin authentication and normalizes input', async () => {
    const { context } = createFixture({ localAdminEnabled: true, localAdminToken: 'test-token' });
    const response = await handleApiRequest(request(localUrl, '/api/admin/now', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '  Reading today  ', tags: [' paper ', '', 'paper'], linkUrl: ' ', linkLabel: ' ' }),
    }), context);
    expect(response.status).toBe(201);
    expectAdminHeaders(response);
    expect(await response.json()).toEqual({ success: true, data: { entry: {
      id: 1, category: 'Life', tags: ['paper'], text: 'Reading today', linkUrl: null,
      linkLabel: null, pinned: false, status: 'live', sortOrder: -1,
      createdAt: expect.any(String), updatedAt: expect.any(String),
    } } });
  });

  it('生产缺少 Access 时拒绝页面和 API，包括 Host 伪造和仅配置本地 token', async () => {
    for (const path of ['/admin', '/api/admin/comments', '/api/admin/now', '/api/admin/now/reorder', '/api/admin/now/1']) {
      for (const host of [productionUrl, localUrl]) {
        const response = await worker.fetch(request(host, path, {
          headers: { Host: 'localhost', Authorization: 'Bearer test-token' },
        }), { DB: database, LOCAL_ADMIN_TOKEN: 'test-token' });
        expect(response.status).toBe(401);
        expectAdminHeaders(response);
      }
    }
  });

  it('Access 断言通过同一验证器放行顶级导航和审核 API', async () => {
    const { sign, fetchJwks } = await accessSigner();
    const headers = { 'Cf-Access-Jwt-Assertion': await sign() };
    const env = { DB: database, ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUDIENCE: audience };
    const html = await expectAdminPage(await worker.fetch(request(productionUrl, '/admin', { headers }), env));
    expect(html).not.toContain('id="token-form"');

    const { repository, context } = adminFixture();
    const accessContext = {
      ...context, environment: 'production', accessTeamDomain: teamDomain, accessAudience: audience,
    } as const;
    const response = await handleApiRequest(request(productionUrl, '/api/admin/comments?status=rejected&cursor=19', { headers }), accessContext);
    expect(response.status).toBe(200);
    expectAdminHeaders(response);
    expect(repository.listComments).toHaveBeenCalledWith({ status: 'rejected', limit: 20, cursor: 19 });
    expect(fetchJwks).toHaveBeenCalledTimes(2);
    expect(fetchJwks).toHaveBeenCalledWith(`${teamDomain}/cdn-cgi/access/certs`);
    const now = await handleApiRequest(request(productionUrl, '/api/admin/now', { headers }), accessContext);
    expect(now.status).toBe(200);
    expectAdminHeaders(now);
    expect(await now.json()).toEqual({ success: true, data: { updatedAt: null, entries: [] } });

    const legacyResponse = await worker.fetch(request(productionUrl, '/admin', { headers }), {
      DB: database, CF_ACCESS_TEAM_DOMAIN: teamDomain, CF_ACCESS_AUD: audience,
    });
    expect(legacyResponse.status).toBe(200);
  });

  it('keeps Now preflights closed and only routes decimal item IDs', async () => {
    const { context } = createFixture({ localAdminEnabled: true, localAdminToken: 'test-token' });
    const headers = { Authorization: 'Bearer test-token' };
    for (const [method, path, status] of [
      ['OPTIONS', '/api/admin/now', 404],
      ['PATCH', '/api/admin/now/reorder', 404],
      ['DELETE', '/api/admin/now/1.0', 404],
      ['DELETE', '/api/admin/now/0', 400],
      ['DELETE', '/api/admin/now/9007199254740992', 400],
    ] as const) {
      const response = await handleApiRequest(request(localUrl, path, { method, headers }), context);
      expect(response.status).toBe(status);
      expectAdminHeaders(response);
    }
  });

  it('配置 Access 后，无断言、签名无效、过期或 audience 不匹配均不能退回本地 token', async () => {
    const { sign } = await accessSigner();
    const [header, claims, signature] = (await sign()).split('.');
    const invalidSignature = (signature[0] === 'a' ? 'b' : 'a') + signature.slice(1);
    const invalidAssertions = [undefined, `${header}.${claims}.${invalidSignature}`, await sign({ exp: 0 }),
      await sign({ exp: undefined }), await sign({ aud: ['other-audience'] })];
    const env = {
      DB: database, ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUDIENCE: audience,
      LOCAL_ADMIN_ENABLED: 'true', LOCAL_ADMIN_TOKEN: 'test-token',
    };
    for (const assertion of invalidAssertions) {
      const headers = new Headers({ Authorization: 'Bearer test-token' });
      if (assertion) headers.set('Cf-Access-Jwt-Assertion', assertion);
      for (const path of ['/admin', '/api/admin/comments']) {
        const response = await worker.fetch(request(localUrl, path, { headers }), env);
        expect(response.status).toBe(401);
        expectAdminHeaders(response);
      }
    }

    const partial = await worker.fetch(request(localUrl, '/admin', {
      headers: { 'Cf-Access-Jwt-Assertion': await sign() },
    }), { ...env, ACCESS_AUDIENCE: undefined, CF_ACCESS_AUD: audience });
    expect(partial.status).toBe(401);
  });

  it('显式本地模式只在回环地址显示表单，API 仍要求正确的 Bearer', async () => {
    const env = { DB: database, LOCAL_ADMIN_ENABLED: 'true', LOCAL_ADMIN_TOKEN: 'test-token' };
    const html = await expectAdminPage(await worker.fetch(request(localUrl, '/admin'), env));
    expect(html).toContain('<form id="token-form">');
    expect(html).toContain('<label for="token">管理令牌（LOCAL_ADMIN_TOKEN）</label>');
    expect(html).toContain('<div id="review"></div>');
    expect(html).toContain('function readLocalToken()');
    expect(html).toContain('function saveLocalToken(token)');
    expect(html).toContain('function clearLocalToken()');
    expect(html).toContain("try { return sessionStorage.getItem(tokenKey) || ''; } catch { return ''; }");
    expect(html).toContain('try { sessionStorage.setItem(tokenKey, token); } catch {}');
    expect(html).toContain('try { sessionStorage.removeItem(tokenKey); } catch {}');
    expect(html).toContain("const controller = typeof AbortController === 'function'");
    expect(html).toContain('}, 15_000)');
    expect(html).toContain('signal: controller.signal');
    expect(html).toContain('请求超时，请重试。');
    expect(html).toContain('clearTimeout(timer)');
    expect(html).toContain("headers.set('Authorization', 'Bearer ' + localToken)");
    expect(html).not.toContain('test-token');
    expect((await worker.fetch(request(productionUrl, '/admin'), env)).status).toBe(401);
    expect((await worker.fetch(request(localUrl, '/admin'), { ...env, LOCAL_ADMIN_TOKEN: undefined })).status).toBe(401);

    const { repository, context } = adminFixture();
    const config = { ...context, localAdminEnabled: true, localAdminToken: 'test-token' };
    const invalidHeaders: Record<string, string>[] = [{}, { Authorization: 'Bearer wrong' }, { 'Cf-Access-Jwt-Assertion': 'test-token' }];
    for (const headers of invalidHeaders) {
      const response = await handleApiRequest(request(localUrl, '/api/admin/comments', { headers }), config);
      expect(response.status).toBe(401);
      expectAdminHeaders(response);
    }
    expect(repository.listComments).not.toHaveBeenCalled();

    const headers = { Authorization: 'Bearer test-token' };
    const list = await handleApiRequest(request(localUrl, '/api/admin/comments', { headers }), config);
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual({ success: true, data: { comments: [], nextCursor: null } });
    expect(repository.listComments).toHaveBeenCalledWith({ status: 'pending', limit: 20, cursor: undefined });
    const patch = await handleApiRequest(request(localUrl, '/api/admin/comments/10', {
      headers, method: 'PATCH', body: JSON.stringify({ action: 'delete' }),
    }), config);
    expect(patch.status).toBe(200);
    expectAdminHeaders(patch);
    expect(repository.moderateComment).toHaveBeenCalledWith({ commentId: 10, adminId: 'local-admin', action: 'delete' });
  });

  it('管理页同时提供 Now 编辑台，且全程不使用 innerHTML 与外链脚本', async () => {
    const env = { DB: database, LOCAL_ADMIN_ENABLED: 'true', LOCAL_ADMIN_TOKEN: 'test-token' };
    const html = await expectAdminPage(await worker.fetch(request(localUrl, '/admin'), env));
    expect(html).toContain('data-view="comments" aria-pressed="true">评论审核</button>');
    expect(html).toContain('data-view="now" aria-pressed="false">最近在忙</button>');
    expect(html).not.toContain('hero-zh');
    expect(html).not.toContain('hero-copy');
    expect(html).not.toContain('folio');
    const categories = html.match(/<select id="now-cat">([\s\S]*?)<\/select>/)?.[1];
    expect(categories?.trim()).toBe([
      '<option value="Making">制作</option>',
      '<option value="Reading">阅读</option>',
      '<option value="History">历史</option>',
      '<option value="Game">游戏</option>',
      '<option value="Life">生活</option>',
    ].join(''));
    expect(html).toContain('data-status="live" aria-pressed="true">展示中</button>');
    expect(html).toContain('data-status="archived" aria-pressed="false">已归档</button>');
    expect(html).toContain('新建近况');
    expect(html).toContain('<label for="now-tags">标签</label>');
    expect(html).toContain('<label for="now-link">链接</label>');
    expect(html).toContain('<label for="now-label">链接文字</label>');
    expect(html).toContain('placeholder="逗号分隔"');
    expect(html).toContain('placeholder="https:// 或 /path"');
    expect(html).toContain('置顶</span>');
    expect(html).toContain('id="now-editor-sub" hidden');
    expect(html).toContain('class="mono mast-time">Asia/Shanghai · UTC+8</span>');
    expect(html).not.toContain('建议');
    expect(html).not.toContain('草稿 · 提交后保存');
    expect(html).not.toContain('选择一条近况');
    expect(html).not.toContain('已显示 ');
    expect(html).toContain('0 / 200');
    expect(html).toContain("const nowApi = '/api/admin/now'");
    expect(html).toContain("adminFetch(nowApi + '/reorder'");
    expect(html).toContain("method: 'DELETE'");
    expect(html).toContain('永久删除');
    expect(html).toContain('event.preventDefault()');
    expect(html).not.toMatch(/\.innerHTML|window\.confirm|<script[^>]+src=/);

    const production = await expectAdminPage(await worker.fetch(request(productionUrl, '/admin', {
      headers: { 'Cf-Access-Jwt-Assertion': await (await accessSigner()).sign() },
    }), { DB: database, ACCESS_TEAM_DOMAIN: teamDomain, ACCESS_AUDIENCE: audience }));
    expect(production).not.toContain('id="token-form"');
  });

  it('管理员路径的 OPTIONS、未匹配路径、校验失败和异常均无 CORS', async () => {
    const { repository, context } = adminFixture();
    repository.listComments.mockRejectedValue(new Error('database failed'));
    const config = { ...context, localAdminEnabled: true, localAdminToken: 'test-token' };
    const headers = { Authorization: 'Bearer test-token' };
    for (const [path, method, expected, body] of [
      ['/admin', 'OPTIONS', 404], ['/admin/missing', 'GET', 404], ['/api/admin', 'OPTIONS', 404],
      ['/api/admin/missing', 'GET', 404], ['/api/admin/comments', 'OPTIONS', 404],
      ['/api/admin/comments/10', 'PATCH', 400, 'invalid json'],
      ['/api/admin/comments/10', 'PATCH', 400, '{"action":"approve","expectedStatus":"unknown"}'],
      ['/api/admin/comments', 'GET', 500],
    ] as const) {
      const response = await handleApiRequest(request(localUrl, path, { method, headers, body }), config);
      expect(response.status).toBe(expected);
      expectAdminHeaders(response);
    }
  });
});
