// 本地验收用：在 :4400 上模拟 worker 的 /api，其余请求转给 astro dev (:4321)
// 页面地址加 ?mock=empty|fail|prod|many 切换场景（从 Referer 读）；?mock=slow 加 1.2s 延迟
import http from 'node:http';

const UPSTREAM = 'http://127.0.0.1:4321';
const seed = () => [
  { id: 3, displayName: '林川', content: '我也是高中用 KPW3 背单词，最大的问题是 PDF 课件太小。\n\n后来裁边再转 mobi 才勉强能看。', createdAt: '2026-10-27T13:20:00Z' },
  { id: 2, displayName: 'mingyu', content: '270 块收的成色不错，羡慕。泡面盖警告 😂', createdAt: '2026-10-21T02:05:00Z' },
  { id: 1, displayName: '小周', content: '写得很实在，缺点那一节尤其有用。', createdAt: '2026-10-12T09:41:00Z' },
];
const state = { likes: 36, liked: false, comments: seed(), verified: false, next: 10 };
if (false) {}
const many = Array.from({ length: 26 }, (_, i) => ({ id: 100 - i, displayName: `读者${i + 1}`, content: `第 ${i + 1} 条留言。`, createdAt: new Date(Date.UTC(2026, 9, 28) - i * 864e5).toISOString() }));

const mode = (req) => { try { return new URL(req.headers.referer ?? '').searchParams.get('mock') ?? ''; } catch { return ''; } };
const json = (res, body, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
const fail = (res, code, status) => json(res, { success: false, error: { code, message: code, recoverable: true } }, status);
const read = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { r(JSON.parse(b || '{}')); } catch { r({}); } }); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/api/')) {
    const up = http.request(UPSTREAM + req.url, { method: req.method, headers: { ...req.headers, host: '127.0.0.1:4321' } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    up.on('error', () => { res.writeHead(502); res.end('upstream down'); });
    return req.pipe(up);
  }
  const m = mode(req);
  if (url.pathname === '/api/__reset') { Object.assign(state, { likes: 36, liked: false, comments: seed(), verified: false }); return json(res, { success: true, data: {} }); }
  if (m.includes('slow')) await new Promise((r) => setTimeout(r, 1200));
  if (m.includes('fail')) return fail(res, 'DATABASE_ERROR', 500);
  const p = url.pathname;

  if (p.endsWith('/engagement')) {
    if (m.includes('empty')) return json(res, { success: true, data: { views: 0, likes: 0, liked: false, comments: [], nextCursor: null } });
    if (m.includes('many')) {
      const c = Number(url.searchParams.get('cursor')) || Infinity;
      const page = many.filter((x) => x.id < c).slice(0, 20);
      const more = many.filter((x) => x.id < c).length > 20;
      return json(res, { success: true, data: { views: 0, likes: state.likes, liked: state.liked, comments: page, nextCursor: more ? String(page.at(-1).id) : null } });
    }
    return json(res, { success: true, data: { views: 120, likes: state.likes, liked: state.liked, comments: state.comments, nextCursor: null } });
  }
  if (p.endsWith('/like') && req.method === 'POST') {
    if (m.includes('empty')) return json(res, { success: true, data: { liked: true, likes: 1 } });
    if (m.includes('likeerr')) return fail(res, 'DATABASE_ERROR', 500);
    state.liked = !state.liked;
    state.likes += state.liked ? 1 : -1;
    return json(res, { success: true, data: { liked: state.liked, likes: state.likes } });
  }
  if (p === '/api/comments/verification/status') return json(res, { success: true, data: { verified: state.verified } });
  if (p === '/api/comments/verification/request') {
    const b = await read(req);
    if (!/^\S+@\S+\.\S+$/.test(b.email ?? '')) return fail(res, 'VALIDATION_ERROR', 400);
    return json(res, { success: true, data: { expiresAt: Date.now() + 6e5, ...(m.includes('prod') ? {} : { devCode: '482913' }) } });
  }
  if (p === '/api/comments/verification/verify') {
    const b = await read(req);
    if (b.code !== '482913') return fail(res, 'CODE_INVALID', 400);
    state.verified = true;
    return json(res, { success: true, data: { sessionToken: 'x', expiresAt: Date.now() + 9e9 } });
  }
  if (p.endsWith('/comments') && req.method === 'POST') {
    if (!state.verified) return fail(res, 'VERIFICATION_REQUIRED', 401);
    const b = await read(req);
    const pending = m.includes('prod');
    const comment = { id: state.next++, displayName: b.displayName, content: b.content, createdAt: new Date().toISOString() };
    if (!pending) state.comments.unshift(comment);
    return json(res, { success: true, data: { comment, pending } }, 201);
  }
  fail(res, 'NOT_FOUND', 404);
}).listen(4400, '127.0.0.1', () => console.log('mock on http://127.0.0.1:4400'));
