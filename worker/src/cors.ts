const DEFAULT_ALLOWED_ORIGINS = 'https://haoo-7.github.io,http://localhost:4321,http://127.0.0.1:4321';

export function isBrowserApi(pathname: string): boolean {
  return pathname.startsWith('/api/')
    && pathname !== '/api/wechat'
    && pathname !== '/api/admin'
    && !pathname.startsWith('/api/admin/');
}

export function withCors(request: Request, response: Response, allowedOrigins = DEFAULT_ALLOWED_ORIGINS): Response {
  if (!isBrowserApi(new URL(request.url).pathname)) return response;
  const origin = request.headers.get('Origin');
  if (!origin || !allowedOrigins.split(',').map((value) => value.trim()).includes(origin)) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin);
  headers.append('Vary', 'Origin');
  if (request.method === 'OPTIONS') {
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Visitor-Id');
    headers.set('Access-Control-Max-Age', '86400');
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
