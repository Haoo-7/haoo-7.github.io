import { $, lang, reduce } from './core';
import { notesLabels as labels, notesText, type NotesCopyKey } from '../i18n/notes';

// 文末的「读完了」和留言。接口在 worker/，读完了复用点赞接口
type Note = { id: number; displayName: string; content: string; createdAt: string; pending?: boolean };
type Fail = { success: false; error: { code: string; message: string; recoverable: boolean } };
type Res<T> = { success: true; data: T } | Fail;
type Engagement = { views: number; likes: number; liked: boolean; comments: Note[]; nextCursor?: string | null };
type CommentSession = { token: string; expiresAt: number };
type VerifiedSession = { sessionToken: string; expiresAt: number };

const API = String(import.meta.env.PUBLIC_API_BASE ?? '').trim().replace(/\/$/, '') + '/api';
const SITE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY as string | undefined;
const SESSION_KEY = 'haoo:comment-session';
const store = {
  get: <T>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return d; } },
  set: (k: string, v: unknown) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const commentSession = (): CommentSession | null => {
  const saved = store.get<Partial<CommentSession> | null>(SESSION_KEY, null);
  if (saved && typeof saved.token === 'string' && saved.token.trim() && typeof saved.expiresAt === 'number' && Number.isFinite(saved.expiresAt) && saved.expiresAt > Date.now()) {
    return { token: saved.token, expiresAt: saved.expiresAt };
  }
  store.set(SESSION_KEY, null);
  return null;
};

let visitor = '';
const visitorId = () => {
  if (visitor) return visitor;
  try { visitor = localStorage.getItem('haoo:visitor') ?? ''; } catch {}
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitor)) {
    visitor = crypto.randomUUID();
    try { localStorage.setItem('haoo:visitor', visitor); } catch {}
  }
  return visitor;
};

const req = async <T>(path: string, body?: unknown, method: 'GET' | 'POST' = body === undefined ? 'GET' : 'POST'): Promise<Res<T>> => {
  try {
    const headers: Record<string, string> = { 'X-Visitor-Id': visitorId() };
    const session = commentSession();
    if (session) headers.Authorization = `Bearer ${session.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(API + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await r.json();
    if (typeof j?.success === 'boolean') {
      if (!j.success && j.error?.code === 'VERIFICATION_REQUIRED') store.set(SESSION_KEY, null);
      return j;
    }
  } catch {}
  return { success: false, error: { code: 'NETWORK', message: '', recoverable: true } };
};

const say: Record<string, NotesCopyKey> = {
  NETWORK: 'network',
  RATE_LIMITED: 'rateLimited',
  CODE_INVALID: 'codeInvalid',
  EMAIL_UNAVAILABLE: 'emailUnavailable',
  WECHAT_UNAVAILABLE: 'wechatUnavailable',
  TURNSTILE_REQUIRED: 'turnstileRequired',
  TURNSTILE_FAILED: 'turnstileFailed',
  VERIFICATION_REQUIRED: 'verificationRequired',
};
const why = (e: Fail['error']) => say[e.code] ?? 'unknownError';

const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });

const root = $('[data-notes]');
if (root) init(root);

function init(root: HTMLElement) {
  const text = notesText(lang);
  const put = (node: HTMLElement, key: NotesCopyKey, values?: Record<string, string | number>) => {
    const copy = text(key, values);
    node.textContent = copy.text;
    node.lang = copy.lang;
  };
  const slug = root.dataset.slug!;
  const path = `/posts/${encodeURIComponent(slug)}`;
  const pk = `haoo:notes:${slug}`; // 本人发出、还在等审核的留言
  const dk = `haoo:draft:${slug}`;
  const viewCount = $('[data-post-views]');
  let views = -1;
  const showViews = (count: number | undefined) => {
    if (!viewCount || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || count <= views) return;
    views = count;
    viewCount.textContent = count === 1 ? '1 view' : `${count} views`;
    viewCount.hidden = false;
  };

  // ---------- 读完了：猫和爪印 ----------
  const end = $('[data-end]', root)!;
  const cat = $('[data-ecat]', root)!;
  const trail = $('[data-trail]', root)!;
  const done = $<HTMLButtonElement>('[data-done]', root)!;
  const doneL = $('[data-done-l]', root)!;
  const ask = $('[data-ask]', root)!;
  const doneN = $('[data-done-n]', root)!;
  const doneErr = $('[data-done-err]', root)!;
  let liked = false;
  let likes = 0;
  let busy = false;
  let loaded = false; // 请求回来了（成败都算）
  let known = false; // 人数是真的
  let seen = false;

  // 按下：爪印落墨，猫冲你慢眨一下眼；撤回：爪印提起，猫的眼睛回到空位
  const react = (on: boolean) => {
    if (reduce) return;
    done.classList.remove('press', 'lift');
    cat.classList.remove('blink');
    void done.offsetWidth;
    done.classList.add(on ? 'press' : 'lift');
    if (on) cat.classList.add('blink');
    setTimeout(() => { done.classList.remove('press', 'lift'); cat.classList.remove('blink'); }, 900);
  };

  // 线上放得下几个爪印：读者多过这个数，爪印走到空位前就停，人数照写
  const fit = () => {
    const s = getComputedStyle(end);
    const step = parseFloat(s.getPropertyValue('--step'));
    const x0 = parseFloat(s.getPropertyValue('--x0'));
    const roomRight = 52; // 最后留给空位
    return Math.max(4, Math.floor((end.clientWidth - x0 - roomRight) / step));
  };
  // 每个爪印的歪斜和深浅按序号固定，重画时不跳
  const jitter = (i: number) => {
    const h = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return h - Math.floor(h);
  };
  // 线上放不下的读者：最后让出一格，写上 +N，免得有人数爪印对不上人数
  const lay = () => {
    const others = Math.max(0, likes - (liked ? 1 : 0));
    const room = fit();
    const n = others > room ? room - 1 : others;
    const over = others - n;
    if (trail.querySelectorAll('.print').length !== n || (trail.querySelector('.over')?.textContent ?? '') !== (over ? `+${over}` : '')) {
      const prints: SVGSVGElement[] = [];
      for (let i = 0; i < n; i++) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 12 12');
        svg.setAttribute('class', 'print');
        const r = jitter(i);
        // 左右脚两步一组：同一组两只脚隔得近，组与组之间停一下，像真的走过去
        const d = Math.floor(i / 2) * 120 + (i % 2) * 48 + Math.round(r * 18);
        svg.style.cssText = `--i:${i};--d:${d}ms;--y:${i % 2 ? 3 : 17}px;--r:${(90 + (r - .5) * 18).toFixed(1)}deg;--o:${(.72 + r * .28).toFixed(2)}`;
        const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        use.setAttribute('href', '#paw');
        svg.append(use);
        prints.push(svg);
      }
      const tail: Element[] = [];
      if (over) {
        const o = document.createElement('span');
        o.className = 'over mono';
        o.textContent = `+${over}`;
        tail.push(o);
      }
      trail.replaceChildren(...prints, ...tail);
    }
    end.style.setProperty('--n', String(n + (over ? 1 : 0)));
    end.style.setProperty('--ov', over ? '12px' : '0px');
    end.style.setProperty('--sd', `${Math.floor(n / 2) * 120 + 520}ms`);
  };
  addEventListener('resize', () => requestAnimationFrame(lay));

  const paint = (dir = 0) => {
    done.setAttribute('aria-pressed', String(liked));
    put(doneL, liked ? 'pawRemove' : 'pawLeave');
    put(ask, liked ? 'thanksReading' : 'finishedReading');
    cat.classList.toggle('thanks', liked);
    doneN.replaceChildren();
    if (!known) return;
    if (likes === 0) { put(doneN, 'noPaws'); return; }
    if (liked && likes === 1) { put(doneN, 'firstPaw'); return; }
    const b = document.createElement('b');
    b.textContent = String(likes);
    if (dir && !reduce) b.className = dir > 0 ? 'up' : 'down';
    const copy = text(likes === 1 ? 'onePaw' : liked ? 'pawsIncludingYours' : 'pawsOnLine');
    const [before, after = ''] = copy.text.split('{count}');
    doneN.lang = copy.lang;
    doneN.append(before, b, after);
  };

  // 读到这里猫才醒：睁眼、抖耳朵，已有的爪印从它身边往右走出来。只演一次
  const wake = () => {
    if (seen || !loaded) return;
    seen = true;
    lay();
    if (!reduce) end.classList.add('walk');
    end.classList.add('seen');
    cat.classList.remove('asleep');
    if (!reduce) {
      cat.classList.add('waking');
      setTimeout(() => cat.classList.remove('waking'), 900);
      const total = Math.floor(trail.querySelectorAll('.print').length / 2) * 120 + 900;
      setTimeout(() => end.classList.remove('walk'), total);
      setTimeout(() => {
        if (liked) return;
        end.classList.add('call');
        setTimeout(() => end.classList.remove('call'), 2300);
      }, total);
    }
  };
  let visible = false;
  new IntersectionObserver((es, io) => {
    if (es.some((e) => e.isIntersecting)) { io.disconnect(); visible = true; wake(); }
  }, { threshold: .5 }).observe(end);
  // 用键盘跳到空位上时，就算没滚到也让猫醒
  done.addEventListener('focus', () => { visible = true; wake(); });

  // ---------- 留言列表 ----------
  const list = $('[data-list]', root)!;
  const listMsg = $('[data-list-msg]', root)!;
  const count = $('[data-count]', root)!;
  const more = $<HTMLButtonElement>('[data-more]', root)!;
  let cursor: string | null = null;

  const item = (c: Note, fresh = false) => {
    const li = document.createElement('li');
    li.className = c.pending ? 'note pending' : 'note';
    li.dataset.id = String(c.id);
    const meta = document.createElement('p');
    meta.className = 'note-meta';
    const name = document.createElement('b');
    name.textContent = c.displayName;
    const t = document.createElement('time');
    t.className = 'mono';
    t.dateTime = c.createdAt;
    t.textContent = day.format(new Date(c.createdAt));
    meta.append(name, t);
    if (c.pending || fresh) {
      const s = document.createElement('span');
      s.className = 'mono';
      s.textContent = c.pending ? labels.heldForReview : labels.justNow;
      meta.append(s);
    }
    const body = document.createElement('div');
    body.className = 'note-body';
    body.lang = /[\u3400-\u9fff]/.test(c.content) ? 'zh-CN' : 'en';
    c.content.split(/\n\s*\n/).forEach((para) => {
      const p = document.createElement('p');
      p.textContent = para.trim();
      body.append(p);
    });
    // 行首一个小爪印；待审核的大一号，像猫按着它
    const mark = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    mark.setAttribute('viewBox', '0 0 12 12');
    mark.setAttribute('class', 'mark');
    mark.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#paw');
    use.setAttribute('transform', 'rotate(90 6 6)');
    mark.append(use);
    li.append(mark, meta, body);
    return li;
  };

  const tally = () => {
    const n = list.querySelectorAll('.note:not(.pending)').length;
    const held = list.querySelectorAll('.note.pending').length;
    // 公开的条数，加上自己还在等审核的几条，两个数分开写，和列表对得上
    count.textContent = [!cursor && n ? String(n) : '', held ? `${held} ${labels.awaitingReview}` : ''].filter(Boolean).join(' · ');
    listMsg.replaceChildren();
    if (!list.children.length) put(listMsg, 'notesEmpty');
  };

  const failed = (retry: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = labels.retry;
    b.lang = 'en';
    b.addEventListener('click', retry);
    put(listMsg, 'notesLoadFailed');
    listMsg.append(b);
  };

  const load = async () => {
    const slow = setTimeout(() => { if (!list.children.length) put(listMsg, 'notesLoading'); }, 300);
    const r = await req<Engagement>(`${path}/engagement`);
    clearTimeout(slow);
    root.classList.add('ready');
    loaded = true;
    if (!r.success) {
      // 人数拿不到也让猫醒着、空位能按；只是不写人数
      if (visible) wake();
      return failed(() => { listMsg.replaceChildren(); ready = load(); });
    }
    showViews(r.data?.views);
    known = true;
    liked = r.data.liked;
    likes = r.data.likes;
    paint();
    if (seen) lay(); else if (visible) wake();
    cursor = r.data.nextCursor ?? null;
    more.hidden = !cursor;
    // 自己的待审留言：已经出现在公开列表里的就不用再记着
    const ids = new Set(r.data.comments.map((c) => c.id));
    const cutoff = Date.now() - 30 * 864e5;
    const mine = store.get<Note[]>(pk, []).filter((c) => !ids.has(c.id) && Date.parse(c.createdAt) > cutoff);
    store.set(pk, mine.length ? mine : null);
    list.replaceChildren(...[...mine, ...r.data.comments].map((c) => item(c)));
    tally();
  };
  void req<{ views: number }>(`${path}/view`, undefined, 'POST').then((r) => {
    if (r.success) showViews(r.data?.views);
  });
  let ready = load();

  more.addEventListener('click', async () => {
    if (!cursor || more.getAttribute('aria-busy')) return;
    more.setAttribute('aria-busy', 'true');
    const r = await req<Engagement>(`${path}/engagement?cursor=${encodeURIComponent(cursor)}`);
    more.removeAttribute('aria-busy');
    if (!r.success) { put(more, 'earlierLoadFailed'); return; }
    showViews(r.data?.views);
    more.textContent = labels.earlierNotes;
    more.lang = 'en';
    const added = r.data.comments.map((c) => item(c));
    list.append(...added);
    cursor = r.data.nextCursor ?? null;
    more.hidden = !cursor;
    tally();
    // 按钮可能刚被藏起来，焦点交给新追加的第一条
    if (added[0]) { added[0].tabIndex = -1; added[0].focus({ preventScroll: true }); }
  });

  // 失败时人已经往下滚走了：在屏幕底部说一声，给一个回去的按钮
  const toast = (key: NotesCopyKey) => {
    document.querySelector('.paw-toast')?.remove();
    const t = document.createElement('div');
    t.className = 'paw-toast';
    t.setAttribute('role', 'status');
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = labels.backToIt;
    back.lang = 'en';
    back.addEventListener('click', () => {
      t.remove();
      end.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      done.focus({ preventScroll: true });
    });
    put(t, key);
    t.append(back);
    document.body.append(t);
    let left = 8000;
    let at = Date.now();
    let timer = window.setTimeout(() => t.remove(), left);
    t.addEventListener('mouseenter', () => { clearTimeout(timer); left -= Date.now() - at; });
    t.addEventListener('mouseleave', () => { at = Date.now(); timer = window.setTimeout(() => t.remove(), Math.max(1500, left)); });
  };
  const inView = () => {
    const r = end.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight;
  };

  // 按下以后先是"墨还没干"（半透明），服务器回话了才真正落墨、猫才眨眼；失败就提起来
  done.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    done.setAttribute('aria-busy', 'true');
    done.classList.add('wet');
    doneErr.textContent = '';
    // 300ms 内回话就不提，免得一闪；再久就在人数下面写一句，空位的虚线圈慢慢转
    const slow = setTimeout(() => {
      done.classList.add('saving');
      doneErr.classList.add('quiet');
      put(doneErr, liked ? 'pawTakingBack' : 'pawSaving');
    }, 300);
    await ready;
    const r = await req<{ liked: boolean; likes: number }>(`${path}/like`, undefined, 'POST');
    clearTimeout(slow);
    busy = false;
    done.removeAttribute('aria-busy');
    done.classList.remove('wet', 'saving');
    doneErr.classList.remove('quiet');
    doneErr.textContent = '';
    if (r.success) {
      const dir = r.data.liked === liked ? 0 : r.data.liked ? 1 : -1;
      ({ liked, likes } = r.data);
      known = true;
      if (dir) react(liked);
      paint(dir);
      lay();
    } else {
      paint();
      put(doneErr, 'pawSaveFailed');
      if (!inView()) toast('pawNotSaved');
    }
  });

  // ---------- 写留言 ----------
  const write = $<HTMLButtonElement>('[data-write]', root)!;
  const wrap = $('[data-form-wrap]', root)!;
  const form = $<HTMLFormElement>('[data-form]', root)!;
  const nameIn = form.elements.namedItem('name') as HTMLInputElement;
  const emailIn = form.elements.namedItem('email') as HTMLInputElement;
  const codeIn = form.elements.namedItem('code') as HTMLInputElement;
  const bodyIn = form.elements.namedItem('content') as HTMLTextAreaElement;
  const emailF = $('[data-email-field]', form)!;
  const codeF = $('[data-code-field]', form)!;
  const codeTo = $('[data-code-to]', form)!;
  const left = $('[data-left]', form)!;
  const postB = $<HTMLButtonElement>('[data-post]', form)!;
  const msg = $('[data-msg]', form)!;
  const ts = $('[data-ts]', form)!;
  const methodsBox = $('[data-methods]', form)!;
  const methodButtons = [...form.querySelectorAll<HTMLButtonElement>('[data-method]')];
  const verificationInfo = $('[data-verification-info]', form)!;
  const methodsRetry = $<HTMLButtonElement>('[data-methods-retry]', form)!;
  const wechatPanel = $('[data-wechat]', form)!;
  const wechatCode = $('[data-wechat-code]', form)!;
  const wechatStatus = $('[data-wechat-status]', form)!;
  const copyCode = $<HTMLButtonElement>('[data-wechat-copy]', form)!;
  const renewCode = $<HTMLButtonElement>('[data-wechat-renew]', form)!;
  type Method = 'email' | 'wechat';
  type Methods = { email: boolean; wechat: boolean };
  type Draft = { displayName: string; content: string };
  type Challenge = { challengeId: string; code: string; expiresAt: number };
  let verified = !!commentSession();
  let step: 'write' | 'code' = 'write';
  let email = '';
  let sending = false;
  let token = '';
  let widget: string | undefined;
  let formOpen = false;
  let methods: Methods | null = null;
  let method: Method | null = null;
  let methodsRequest: Promise<void> | undefined;
  let methodsError: NotesCopyKey | null = null;
  let sessionCheck: Promise<void> | undefined;
  let pendingPost: Draft | null = null;
  let challenge: Challenge | null = null;
  let challengeState: 'idle' | 'starting' | 'waiting' | 'expired' | 'failed' = 'idle';
  let challengeError: NotesCopyKey = 'network';
  let startRequest: Promise<void> | undefined;
  let pollRequest = false;
  let pollTimer: number | undefined;
  let challengeTimer: number | undefined;
  let sessionTimer: number | undefined;

  nameIn.value = store.get<string>('haoo:name', '');
  bodyIn.value = store.get<string>(dk, '');

  const label = () => {
    postB.textContent = sending ? labels.posting : !verified && method === 'email' && step === 'code' ? labels.verifyAndPost : labels.postNote;
    postB.disabled = sending || !!(methods && !methods.email && !methods.wechat) || (!verified && (!methods || !method));
  };
  // 字数提示，顺带让文本框跟着内容长高
  const counter = () => {
    const n = 800 - bodyIn.value.trim().length;
    left.textContent = n < 100 ? `${n} ${labels.left}` : '';
    bodyIn.style.height = '';
    if (bodyIn.scrollHeight > bodyIn.clientHeight) bodyIn.style.height = `${bodyIn.scrollHeight + 2}px`;
  };

  const oops = (field: HTMLInputElement | HTMLTextAreaElement, key: NotesCopyKey) => {
    const f = field.closest('.f')!;
    let e = f.querySelector('.err');
    if (!e) { e = document.createElement('em'); e.className = 'err'; f.append(e); }
    put(e as HTMLElement, key);
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  };
  form.addEventListener('input', (e) => {
    const el = e.target as HTMLElement;
    el.removeAttribute('aria-invalid');
    el.closest('.f')?.querySelector('.err')?.remove();
    if ((el === bodyIn || el === nameIn) && pendingPost) { clearPending(); msg.replaceChildren(); renderWechat(); }
    if (el === bodyIn) { store.set(dk, bodyIn.value || null); counter(); }
    if (el === nameIn) store.set('haoo:name', nameIn.value.trim() || null);
  });

  const turnstile = () => {
    if (!SITE_KEY || widget !== undefined) return;
    const w = window as unknown as { turnstile?: { render: (el: Element, o: object) => string; reset: (id?: string) => void } };
    const mount = () => {
      ts.hidden = false;
      widget = w.turnstile!.render(ts, {
        sitekey: SITE_KEY,
        appearance: 'interaction-only',
        callback: (t: string) => { token = t; void postQueued(); },
        'expired-callback': () => { token = ''; },
      });
    };
    if (w.turnstile) return mount();
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = mount;
    document.head.append(s);
  };

  // 等验证码时去邮箱一趟，回来页面可能已重载：记下表单开没开、码发到了哪个邮箱（10 分钟内有效）
  type Session = { open?: boolean; to?: string; at?: number; pending?: Draft };
  const sk = `haoo:compose:${slug}`;
  const session: Session = (() => { try { return JSON.parse(sessionStorage.getItem(sk) ?? '{}'); } catch { return {}; } })();
  const remember = (patch: Session) => {
    Object.assign(session, patch);
    try { sessionStorage.setItem(sk, JSON.stringify(session)); } catch {}
  };
  const clearPending = () => { pendingPost = null; remember({ pending: undefined }); };
  const challengeKey = 'haoo:wechat-challenge';
  const saveChallenge = () => {
    try {
      if (challenge) sessionStorage.setItem(challengeKey, JSON.stringify(challenge));
      else sessionStorage.removeItem(challengeKey);
    } catch {}
  };
  try {
    const saved = JSON.parse(sessionStorage.getItem(challengeKey) ?? 'null') as Partial<Challenge> | null;
    if (saved && typeof saved.challengeId === 'string' && saved.challengeId && typeof saved.code === 'string' && /^\d{6}$/.test(saved.code) && typeof saved.expiresAt === 'number' && Number.isFinite(saved.expiresAt) && saved.expiresAt > Date.now()) {
      challenge = { challengeId: saved.challengeId, code: saved.code, expiresAt: saved.expiresAt };
      challengeState = 'waiting';
    } else sessionStorage.removeItem(challengeKey);
  } catch {}

  const show = (open: boolean, focus = true) => {
    formOpen = open;
    wrap.classList.toggle('open', open);
    write.setAttribute('aria-expanded', String(open));
    remember({ open });
    if (!open) {
      stopPolling();
      if (pendingPost) { clearPending(); msg.replaceChildren(); }
      wrap.classList.remove('settled');
      // 焦点不能留在收起的表单里
      if (wrap.contains(document.activeElement)) write.focus();
      return;
    }
    if (reduce) wrap.classList.add('settled');
    counter();
    turnstile();
    if (focus) (step === 'code' && !codeF.hidden ? codeIn : nameIn.value.trim().length >= 2 ? bodyIn : nameIn).focus({ preventScroll: true });
    void prepareForm();
  };
  wrap.addEventListener('transitionend', (e) => {
    if (e.target === wrap && wrap.classList.contains('open')) wrap.classList.add('settled');
  });
  write.addEventListener('click', () => show(write.getAttribute('aria-expanded') !== 'true'));
  $('[data-cancel]', form)!.addEventListener('click', () => { show(false); write.focus(); });
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { show(false); write.focus(); } });

  const toCode = (to: string, dev?: string, at = Date.now(), focus = true) => {
    step = 'code';
    email = to;
    emailIn.value = to;
    put(codeTo, 'codeSent', { email: to });
    if (dev) codeIn.value = dev;
    remember({ to, at });
    renderVerification();
    if (focus) codeIn.focus();
  };
  const toWrite = () => {
    step = 'write';
    codeIn.value = '';
    remember({ to: undefined, at: undefined });
    renderVerification();
    if (method === 'email' && !verified) emailIn.focus();
  };
  $('[data-change]', form)!.addEventListener('click', toWrite);
  $('[data-resend]', form)!.addEventListener('click', async () => {
    const r = await req<{ devCode?: string }>('/comments/verification/request', { email });
    if (!r.success) return oops(codeIn, why(r.error));
    put(codeTo, 'codeResent', { email });
    if (r.data.devCode) codeIn.value = r.data.devCode;
    remember({ to: email, at: Date.now() });
  });

  const busyPost = (on: boolean) => {
    sending = on;
    on ? postB.setAttribute('aria-busy', 'true') : postB.removeAttribute('aria-busy');
    label();
    methodButtons.forEach((button) => { button.disabled = on; });
  };

  function renderVerification() {
    const both = !!methods?.email && !!methods?.wechat;
    const closed = !!methods && !methods.email && !methods.wechat;
    methodsBox.hidden = verified || !both;
    methodButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.method === method)));
    emailF.hidden = verified || method !== 'email' || step !== 'write';
    codeF.hidden = verified || method !== 'email' || step !== 'code';
    wechatPanel.hidden = verified || method !== 'wechat';
    verificationInfo.hidden = !closed && !verified && !!methods;
    methodsRetry.hidden = verified || !methodsError;
    if (closed) put(verificationInfo, 'commentsClosed');
    else if (verified) put(verificationInfo, 'verificationReady');
    else if (!methods) put(verificationInfo, methodsError ?? 'methodsLoading');
    renderWechat();
    label();
  }

  function loadMethods() {
    if (methodsRequest) return methodsRequest;
    methodsError = null;
    methodsRequest = (async () => {
      const r = await req<Methods>('/comments/verification/methods');
      if (!r.success) methodsError = why(r.error);
      else {
        methods = { email: r.data.email === true, wechat: r.data.wechat === true };
        let preferred: string = lang === 'zh' ? 'wechat' : 'email';
        try {
          const saved = localStorage.getItem('haoo:verify-method');
          if (saved === 'email' || saved === 'wechat') preferred = saved;
        } catch {}
        method = (preferred === 'email' || preferred === 'wechat') && methods[preferred] ? preferred : methods.email ? 'email' : methods.wechat ? 'wechat' : null;
      }
      renderVerification();
    })();
    renderVerification();
    return methodsRequest;
  }

  async function prepareForm() {
    const saved = commentSession();
    verified = !!saved;
    renderVerification();
    const available = loadMethods();
    // 没存着会话就不用问状态接口
    if (saved) {
      sessionCheck ??= (async () => {
        const r = await req<{ verified: boolean; expiresAt?: number }>('/comments/verification/status');
        if (commentSession()?.token !== saved.token) return;
        if (r.success) {
          verified = r.data.verified && typeof r.data.expiresAt === 'number' && r.data.expiresAt > Date.now();
          store.set(SESSION_KEY, verified ? { token: saved.token, expiresAt: r.data.expiresAt } : null);
        } else put(msg, why(r.error));
      })().finally(() => { sessionCheck = undefined; });
      await sessionCheck;
    }
    await available;
    verified = verified && !!commentSession();
    renderVerification();
    watchSession();
    if (!formOpen) return;
    if (verified) void postQueued();
    else ensureChallenge();
  }

  methodsRetry.addEventListener('click', () => { methodsRequest = undefined; void prepareForm(); });
  methodButtons.forEach((button) => button.addEventListener('click', () => {
    const next = button.dataset.method;
    if (sending || (next !== 'email' && next !== 'wechat') || !methods?.[next] || method === next) return;
    stopPolling();
    clearPending();
    msg.replaceChildren();
    method = next;
    try { localStorage.setItem('haoo:verify-method', method); } catch {}
    renderVerification();
    ensureChallenge();
  }));

  function watchSession() {
    clearTimeout(sessionTimer);
    const saved = commentSession();
    if (!saved || !verified) return;
    // 会话有 90 天，超过 setTimeout 的上限，到点了再接着等
    sessionTimer = window.setTimeout(() => {
      if (commentSession()) return watchSession();
      verified = false;
      clearPending();
      put(msg, 'verificationRequired');
      renderVerification();
      ensureChallenge();
    }, Math.min(saved.expiresAt - Date.now() + 1, 2147483647));
  }

  function acceptSession(data: VerifiedSession) {
    store.set(SESSION_KEY, { token: data.sessionToken, expiresAt: data.expiresAt });
    verified = true;
    step = 'write';
    codeIn.value = '';
    remember({ to: undefined, at: undefined });
    stopPolling();
    clearTimeout(challengeTimer);
    challenge = null;
    challengeState = 'idle';
    saveChallenge();
    renderVerification();
    watchSession();
    void postQueued();
  }

  function activeWechat() { return formOpen && !verified && method === 'wechat' && !!methods?.wechat; }
  function canPoll() { return activeWechat() && document.visibilityState !== 'hidden' && challengeState === 'waiting'; }
  function stopPolling() { clearTimeout(pollTimer); pollTimer = undefined; }

  function renderWechat() {
    wechatPanel.classList.toggle('waiting', challengeState === 'waiting');
    wechatCode.textContent = challenge?.code ?? '------';
    copyCode.disabled = !challenge || challengeState !== 'waiting';
    renewCode.hidden = challengeState !== 'expired' && challengeState !== 'failed';
    if (challengeState === 'expired') put(wechatStatus, 'wechatExpired');
    else if (challengeState === 'failed') put(wechatStatus, challengeError);
    else if (challengeState === 'waiting') put(wechatStatus, pendingPost ? 'wechatQueued' : 'wechatWaiting');
    else put(wechatStatus, 'wechatStarting');
  }

  function expireChallenge() {
    if (!challenge) return;
    stopPolling();
    clearTimeout(challengeTimer);
    challengeState = 'expired';
    renderWechat();
  }

  function watchChallenge() {
    clearTimeout(challengeTimer);
    if (challenge) challengeTimer = window.setTimeout(expireChallenge, Math.max(0, challenge.expiresAt - Date.now()));
  }

  function ensureChallenge() {
    if (!activeWechat()) return;
    if (challengeState === 'idle') void startChallenge();
    else if (challengeState === 'waiting' && challenge) {
      if (challenge.expiresAt <= Date.now()) return expireChallenge();
      watchChallenge();
      void pollChallenge();
    }
  }

  function startChallenge() {
    if (startRequest) return startRequest;
    challengeState = 'starting';
    renderWechat();
    startRequest = (async () => {
      const r = await req<Challenge>('/comments/verification/wechat/start', undefined, 'POST');
      if (verified) return;
      if (!r.success) {
        challengeState = 'failed';
        challengeError = why(r.error);
        renderWechat();
        return;
      }
      challenge = r.data;
      challengeState = 'waiting';
      saveChallenge();
      watchChallenge();
      renderWechat();
      void pollChallenge();
    })().finally(() => { startRequest = undefined; });
    return startRequest;
  }

  async function pollChallenge() {
    if (!canPoll() || pollRequest || !challenge) return;
    stopPolling();
    if (challenge.expiresAt <= Date.now()) return expireChallenge();
    const id = challenge.challengeId;
    pollRequest = true;
    const r = await req<({ verified: false; expiresAt: number } | ({ verified: true } & VerifiedSession))>('/comments/verification/wechat/status', { challengeId: id });
    pollRequest = false;
    // 旧码的回应不能盖掉刚换的新码
    if (challenge?.challengeId === id) {
      if (r.success && r.data.verified) acceptSession(r.data);
      else if (!r.success) {
        if (r.error.code === 'CODE_INVALID') expireChallenge();
        else { challengeState = 'failed'; challengeError = why(r.error); renderWechat(); }
      } else if (r.data.expiresAt <= Date.now()) expireChallenge();
      else if (r.data.expiresAt !== challenge.expiresAt) {
        challenge.expiresAt = r.data.expiresAt;
        saveChallenge();
        watchChallenge();
      }
    }
    if (canPoll()) pollTimer = window.setTimeout(() => { void pollChallenge(); }, 2500);
  }

  document.addEventListener('visibilitychange', () => {
    stopPolling();
    if (document.visibilityState !== 'hidden') {
      if (verified && !commentSession()) { verified = false; renderVerification(); ensureChallenge(); }
      else void pollChallenge();
    }
  });
  renewCode.addEventListener('click', () => {
    if (!activeWechat() || startRequest) return;
    stopPolling();
    clearTimeout(challengeTimer);
    challenge = null;
    saveChallenge();
    void startChallenge();
  });
  copyCode.addEventListener('click', async () => {
    if (!challenge || copyCode.disabled) return;
    try { await navigator.clipboard.writeText(challenge.code); put(wechatStatus, 'wechatCopied'); }
    catch { put(wechatStatus, 'wechatCopyFailed'); }
  });

  function draft(): Draft | null {
    const displayName = nameIn.value.trim();
    const content = bodyIn.value.trim();
    if (displayName.length < 2 || displayName.length > 20) { oops(nameIn, 'nameLength'); return null; }
    if (content.length < 2) { oops(bodyIn, 'contentShort'); return null; }
    if (content.length > 800) { oops(bodyIn, 'contentLong'); return null; }
    return { displayName, content };
  }

  async function postQueued() {
    if (!pendingPost || !verified || sending || !formOpen || !methods || sessionCheck || (!methods.email && !methods.wechat)) return;
    if (SITE_KEY && !token) { put(msg, 'turnstileRequired'); return; }
    const queued = draft();
    clearPending();
    if (queued) await publish(queued);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending || (methods && !methods.email && !methods.wechat)) return;
    msg.textContent = '';
    const note = draft();
    if (!note) return;
    if (verified && !commentSession()) { verified = false; renderVerification(); }
    if (!verified && (!methods || !method)) return;
    if (!verified && method === 'wechat') {
      pendingPost = note;
      remember({ pending: note });
      renderWechat();
      ensureChallenge();
      return;
    }

    if (!verified && step === 'write') {
      const to = emailIn.value.trim();
      if (!to || !emailIn.checkValidity()) return oops(emailIn, 'emailRequired');
      busyPost(true);
      const r = await req<{ devCode?: string }>('/comments/verification/request', { email: to });
      busyPost(false);
      if (!r.success) {
        if (r.error.code === 'VALIDATION_ERROR') return oops(emailIn, 'emailInvalid');
        put(msg, why(r.error));
        return;
      }
      toCode(to, r.data.devCode);
      return;
    }
    if (!verified) {
      const code = codeIn.value.trim();
      if (!/^\d{6}$/.test(code)) return oops(codeIn, 'codeRequired');
      busyPost(true);
      const r = await req<VerifiedSession>('/comments/verification/verify', { email, code });
      busyPost(false);
      if (!r.success) {
        if (r.error.code === 'CODE_INVALID' || r.error.code === 'VALIDATION_ERROR') return oops(codeIn, 'latestCodeInvalid');
        put(msg, why(r.error));
        return;
      }
      acceptSession(r.data);
    }
    await publish(note);
  });

  async function publish(draft: Draft) {
    if (sending) return;
    if (!commentSession()) {
      verified = false;
      put(msg, 'verificationRequired');
      renderVerification();
      ensureChallenge();
      return;
    }
    clearPending();
    msg.replaceChildren();
    busyPost(true);
    const r = await req<{ comment: Note; pending: boolean }>(`${path}/comments`, {
      ...draft,
      ...(token ? { turnstileToken: token } : {}),
    });
    if (widget !== undefined) { token = ''; (window as any).turnstile?.reset(widget); }
    busyPost(false);
    if (!r.success) {
      if (r.error.code === 'VERIFICATION_REQUIRED') {
        verified = false;
        step = 'write';
        renderVerification();
        ensureChallenge();
      }
      put(msg, why(r.error));
      return;
    }
    const note = { ...r.data.comment, pending: r.data.pending };
    if (note.pending) store.set(pk, [note, ...store.get<Note[]>(pk, [])]);
    if (bodyIn.value.trim() === draft.content) { bodyIn.value = ''; store.set(dk, null); }
    counter();
    show(false);
    const li = item(note, true);
    li.classList.add('in');
    li.tabIndex = -1;
    list.prepend(li);
    tally();
    li.focus({ preventScroll: true });
    li.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
  }

  // 刷新回来：码没过期就回到填码这一步；表单刷新前开着才重新打开，而且不抢焦点、不把页面拉过来
  const saved = { ...session };
  if (saved.to) {
    if (Date.now() - (saved.at ?? 0) < 10 * 60e3) toCode(saved.to, undefined, saved.at, false);
    else { emailIn.value = saved.to; remember({ to: undefined, at: undefined }); }
  }
  if (saved.pending && typeof saved.pending.displayName === 'string' && typeof saved.pending.content === 'string') {
    pendingPost = saved.pending;
    nameIn.value = saved.pending.displayName;
    bodyIn.value = saved.pending.content;
  }
  renderVerification();
  if (challenge) watchChallenge();
  if (saved.open) show(true, false);
}
