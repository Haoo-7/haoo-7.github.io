import { $, lang } from './core';
import { nowLabels as labels, nowText } from '../i18n/now';
import { pathFor } from '../i18n/lang';
import { ScrollTrigger } from './motion';

// About 页左栏首章前的「最近在忙」便条。接口在 worker/，两版页面读同一份原文，
// 不传访客标识、不传语言参数，顺序完全照服务端给的不重排。
type Entry = {
  id: number;
  category: string;
  text: string;
  linkUrl: string | null;
  linkLabel: string | null;
  pinned: boolean;
  updatedAt: string;
};
type State = 'loading' | 'ready' | 'empty' | 'failed';

const VISIBLE = 2; // 默认只露前两条，其余收进 EARLIER
const TIMEOUT = 10_000;

const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', day: '2-digit', month: 'short' });
const stamp = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : day.format(date).toUpperCase();
};

// 后台填的链接再校验一遍：只认 http(s) 和站内单斜杠路径
const safeUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  if (!url || url.length > 500) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(url)) return null;
  if (url.startsWith('//')) return null;
  if (url.startsWith('/')) return url;
  if (!/^https?:\/\/[^/?#\s]/i.test(url)) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
};

const toEntry = (value: unknown): Entry | null => {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.text !== 'string' || !raw.text.trim()) return null;
  return {
    id: typeof raw.id === 'number' ? raw.id : 0,
    category: typeof raw.category === 'string' ? raw.category : 'Life',
    text: raw.text,
    linkUrl: typeof raw.linkUrl === 'string' ? raw.linkUrl : null,
    linkLabel: typeof raw.linkLabel === 'string' ? raw.linkLabel : null,
    pinned: raw.pinned === true,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function initNow(): void {
  const root = $<HTMLElement>('[data-now]');
  const base = String(import.meta.env.PUBLIC_API_BASE ?? '').trim().replace(/\/$/, '');
  if (!root || !base) return; // 没配接口就不发无效请求

  const body = $<HTMLElement>('[data-now-body]', root)!;
  const more = $<HTMLButtonElement>('[data-now-more]', root)!;
  const updated = $<HTMLElement>('[data-now-upd]', root)!;
  const copy = nowText(lang);
  let entries: Entry[] = [];
  let listUpdatedAt: string | null = null;
  let expanded = false;

  const row = (entry: Entry) => {
    const p = el('p', 'nd-row nw-text');
    p.lang = /[\u3400-\u9fff]/.test(entry.text) ? 'zh-CN' : 'en';
    const category = el('span', 'nw-cat', entry.category);
    category.lang = 'en';
    p.append(category, ' ', entry.text);
    const url = safeUrl(entry.linkUrl);
    if (url) {
      const link = el('a', undefined, (entry.linkLabel ?? '').trim() || labels.link);
      link.href = url;
      link.lang = 'en';
      if (/^https?:\/\//i.test(url)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      p.append(link);
    }
    return p;
  };

  const loading = () => {
    const box = el('div', 'nd-load');
    box.setAttribute('aria-busy', 'true');
    box.setAttribute('aria-hidden', 'true');
    box.append(el('span', 'sk sk-line w-80'), el('span', 'sk sk-line w-60'));
    return box;
  };

  const empty = () => {
    const wrap = el('div', 'nd-empty');
    const box = el('div', 'nw-empty');
    const glyph = el('span', 'nw-glyph');
    glyph.setAttribute('aria-hidden', 'true');
    const words = el('div');
    const line = el('p', 'nw-e1', labels.empty);
    line.lang = 'en';
    words.append(line);
    if (lang === 'zh') {
      const sub = el('p', 'nw-e2', copy('empty').text);
      sub.lang = 'zh-CN';
      words.append(sub);
    }
    box.append(glyph, words);
    wrap.append(box);
    return wrap;
  };

  const failed = () => {
    const wrap = el('div', 'nd-fb');
    const box = el('div', 'nw-fallback');
    const sentence = copy('fallback');
    const p = el('p', undefined, sentence.text);
    p.lang = sentence.lang;
    const acts = el('span', 'acts');
    const home = el('a', undefined, labels.fallbackLink);
    home.href = pathFor('/', lang) + '#now';
    home.lang = 'en';
    const retry = el('button', undefined, labels.retry);
    retry.type = 'button';
    retry.lang = 'en';
    retry.addEventListener('click', () => void load());
    acts.append(home, retry);
    box.append(p, acts);
    wrap.append(box);
    return wrap;
  };

  const paint = (state: State) => {
    body.replaceChildren();
    body.removeAttribute('aria-busy');
    more.hidden = true;
    updated.hidden = true;
    if (state === 'loading') {
      body.append(loading());
      body.setAttribute('aria-busy', 'true');
    } else if (state === 'ready') {
      body.append(...(expanded ? entries : entries.slice(0, VISIBLE)).map(row));
      const rest = entries.length - VISIBLE;
      more.hidden = rest <= 0;
      more.textContent = expanded ? labels.hideEarlier : labels.earlier.replace('{count}', String(rest));
      more.setAttribute('aria-expanded', String(expanded));
      const date = stamp(listUpdatedAt) || stamp(entries[0]?.updatedAt);
      updated.textContent = date;
      updated.hidden = !date;
    } else {
      body.append(state === 'empty' ? empty() : failed());
    }
    // 左栏高度变了，右侧粘性摄影帧的触发点要跟着重算
    ScrollTrigger.refresh();
  };

  async function load(): Promise<void> {
    paint('loading');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), TIMEOUT);
    try {
      const response = await fetch(base + '/api/now', { signal: controller.signal, cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || result?.success !== true) throw new Error('Now request failed.');
      const list: unknown[] = Array.isArray(result.data?.entries) ? result.data.entries : [];
      entries = list.map(toEntry).filter((entry): entry is Entry => entry !== null);
      listUpdatedAt = typeof result.data?.updatedAt === 'string' ? result.data.updatedAt : null;
      expanded = false;
      paint(entries.length ? 'ready' : 'empty');
    } catch {
      paint('failed');
    } finally {
      window.clearTimeout(timer);
    }
  }

  more.addEventListener('click', () => {
    expanded = !expanded;
    paint('ready');
  });

  void load();
}
