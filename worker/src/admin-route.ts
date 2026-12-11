import { authenticateAdmin, isLocalAdminMode, type AdminAuthConfig } from './admin-auth';
import { AdminModerationHandler, type AdminRepository } from './admin-handler';
import { ADMIN_CSP, renderAdminPage } from './admin-page';
import { ModerateCommentInputSchema, ModerationStatusSchema } from './contracts/engagement';
import { AdminNowHandler, type NowRepository } from './now-handler';

const moderationErrorStatus = { NOT_FOUND: 404, MODERATION_CONFLICT: 409, DATABASE_ERROR: 500 };

export function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/')
    || pathname === '/api/admin' || pathname.startsWith('/api/admin/');
}

export function withAdminHeaders(response: Response): Response {
  const { headers } = response;
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  if (!headers.has('Content-Security-Policy')) headers.set('Content-Security-Policy', ADMIN_CSP);
  return response;
}

function notFound(): Response {
  return Response.json({
    success: false,
    error: { code: 'NOT_FOUND', message: '接口不存在。', recoverable: false },
  }, { status: 404 });
}

export async function handleAdminRequest(
  request: Request,
  url: URL,
  authConfig: AdminAuthConfig,
  nowRepository: NowRepository,
  repository?: AdminRepository,
): Promise<Response> {
  const isPage = request.method === 'GET' && url.pathname === '/admin';
  if (isPage && isLocalAdminMode(request, authConfig)) return renderAdminPage(true);

  const auth = await authenticateAdmin(request, authConfig);
  if (!auth.authenticated) {
    return Response.json({
      success: false,
      error: { code: 'ADMIN_UNAUTHORIZED', message: '需要管理员权限。', recoverable: false },
    }, { status: 401 });
  }
  if (isPage) return renderAdminPage(false);

  if (url.pathname === '/api/admin/now/reorder' && request.method === 'POST') {
    return new AdminNowHandler(nowRepository).reorder(request);
  }
  if (url.pathname === '/api/admin/now') {
    if (request.method === 'GET') return new AdminNowHandler(nowRepository).list(url);
    if (request.method === 'POST') return new AdminNowHandler(nowRepository).create(request);
  }
  const nowMatch = url.pathname.match(/^\/api\/admin\/now\/([0-9]+)$/);
  if (nowMatch) {
    if (request.method === 'PATCH') return new AdminNowHandler(nowRepository).update(request, nowMatch[1]);
    if (request.method === 'DELETE') return new AdminNowHandler(nowRepository).delete(nowMatch[1]);
  }

  const commentsMatch = url.pathname.match(/^\/api\/admin\/comments(?:\/([0-9]+))?$/);
  if (!commentsMatch) return notFound();
  if (!repository) {
    return Response.json({
      success: false,
      error: { code: 'DATABASE_ERROR', message: '审核服务尚未配置。', recoverable: false },
    }, { status: 503 });
  }

  const handler = new AdminModerationHandler(repository);
  if (request.method === 'GET' && !commentsMatch[1]) {
    const { data: status = 'pending' } = ModerationStatusSchema.safeParse(url.searchParams.get('status'));
    const parsedLimit = Number(url.searchParams.get('limit') ?? 20);
    const limit = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 50) : 20;
    const cursorValue = Number(url.searchParams.get('cursor'));
    const cursor = Number.isInteger(cursorValue) && cursorValue > 0 ? cursorValue : undefined;
    return Response.json({ success: true, data: await handler.list(status, limit, cursor) });
  }
  if (request.method === 'PATCH' && commentsMatch[1]) {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: '审核动作格式无效。', recoverable: true },
      }, { status: 400 });
    }
    const parsed = ModerateCommentInputSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: '审核动作或预期评论状态无效。', recoverable: true },
      }, { status: 400 });
    }
    const result = await handler.moderate({
      ...parsed.data,
      commentId: Number(commentsMatch[1]),
      adminId: auth.subject ?? auth.email ?? 'access-admin',
    });
    return Response.json(result, { status: result.success ? 200 : moderationErrorStatus[result.error.code] });
  }
  return notFound();
}
