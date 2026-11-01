import { WechatMessageSchema, WechatSignatureInputSchema } from './contracts/engagement';
import { constantTimeEqual } from './verification';
import type { WechatVerificationHandler } from './wechat-verification-handler';

const MAX_BODY_BYTES = 16 * 1024;
const DEFAULT_WELCOME = '谢谢关注。想在 Haoo 的网站留言，请把网页上的 6 位验证码发到这里。';

export interface WechatOptions {
  token?: string;
  verification: WechatVerificationHandler | null;
  welcomeText?: string;
  defaultReply?: string;
}

function failure(code: string, message: string, status: number): Response {
  return Response.json({ success: false, error: { code, message, recoverable: false } }, {
    status, headers: { 'Cache-Control': 'no-store' },
  });
}

export async function verifyWechatSignature(url: URL, token: string): Promise<boolean> {
  const input = WechatSignatureInputSchema.safeParse({
    signature: url.searchParams.get('signature'),
    timestamp: url.searchParams.get('timestamp'),
    nonce: url.searchParams.get('nonce'),
  });
  if (!input.success) return false;
  const { signature, timestamp, nonce } = input.data;
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode([token, timestamp, nonce].sort().join('')));
  const expected = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return constantTimeEqual(expected, signature);
}

function decodeXmlText(value: string): string {
  return value.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (match, entity: string) => {
    const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (named[entity]) return named[entity];
    const code = entity.toLowerCase().startsWith('#x')
      ? Number.parseInt(entity.slice(2), 16)
      : Number(entity.slice(1));
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff
      ? String.fromCodePoint(code)
      : match;
  });
}

function xmlField(xml: string, tag: string): string | undefined {
  const value = xml.match(new RegExp(String.raw`<${tag}>([\s\S]*?)</${tag}>`))?.[1];
  if (value === undefined) return undefined;
  const parts = [...value.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/g)];
  if (parts.map((part) => part[0]).join('') !== value) return undefined;
  return parts.map((part) => part[1] ?? decodeXmlText(part[2])).join('');
}

async function readLimitedBody(request: Request): Promise<string | null> {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return '';
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

function cdata(value: string): string {
  return `<![CDATA[${value.replaceAll(']]>', ']]]]><![CDATA[>')}]]>`;
}

function reply(to: string, from: string, content: string): Response {
  return new Response(
    `<xml><ToUserName>${cdata(to)}</ToUserName><FromUserName>${cdata(from)}</FromUserName>`
    + `<CreateTime>${Math.floor(Date.now() / 1000)}</CreateTime><MsgType><![CDATA[text]]></MsgType>`
    + `<Content>${cdata(content)}</Content></xml>`,
    { headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'no-store' } },
  );
}

export async function handleWechatRequest(request: Request, options: WechatOptions): Promise<Response> {
  if (!options.token) return failure('WECHAT_UNAVAILABLE', '公众号验证尚未配置。', 503);
  const url = new URL(request.url);
  if (!await verifyWechatSignature(url, options.token)) {
    return failure('VALIDATION_ERROR', '公众号签名无效。', 403);
  }
  if (request.method === 'GET') {
    return new Response(url.searchParams.get('echostr') ?? '', {
      headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
    });
  }

  const xml = await readLimitedBody(request);
  if (xml === null) return failure('VALIDATION_ERROR', '消息内容过长。', 413);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return failure('VALIDATION_ERROR', '消息格式无效。', 400);
  const input = WechatMessageSchema.safeParse({
    toUserName: xmlField(xml, 'ToUserName'),
    fromUserName: xmlField(xml, 'FromUserName'),
    msgType: xmlField(xml, 'MsgType'),
    content: xmlField(xml, 'Content'),
    event: xmlField(xml, 'Event'),
  });
  if (!input.success) return failure('VALIDATION_ERROR', '消息格式无效。', 400);
  const message = input.data;
  let content: string | undefined;
  if (message.msgType === 'text' && /^\d{6}$/.test(message.content?.trim() ?? '')) {
    if (!options.verification) return failure('WECHAT_UNAVAILABLE', '公众号验证尚未配置。', 503);
    // 出错也要回一句话：直接 500 的话，读者在微信里只会看到「该公众号暂时无法提供服务」
    const verified = await options.verification.verifyMessage(message.content!.trim(), message.fromUserName)
      .catch(() => null);
    content = verified === null
      ? '验证暂时失败，请稍后再试。'
      : verified
        ? '验证成功，回到网页就可以留言了。'
        : '验证码不对或已过期，请在网页上重新获取。';
  } else if (message.msgType === 'event' && message.event === 'subscribe') {
    content = options.welcomeText ?? DEFAULT_WELCOME;
  } else if (message.msgType !== 'event') {
    // 默认回复只给读者主动发来的消息；取关、菜单点击、上报位置这些事件不回话
    content = options.defaultReply;
  }
  return content
    ? reply(message.fromUserName, message.toUserName, content)
    : new Response('success', { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } });
}
