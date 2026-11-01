import { $, reduce } from './core';

// 文末的「读完了」和留言。接口在 worker/，读完了复用点赞接口
type Note = { id: number; displayName: string; content: string; createdAt: string; pending?: boolean };
type Fail = { success: false; error: { code: string; message: string; recoverable: boolean } };
type Res<T> = { success: true; data: T } | Fail;
type Engagement = { likes: number; liked: boolean; comments: Note[]; nextCursor?: string | null };

const API = String(import.meta.env.PUBLIC_API_BASE ?? '').replace(/\/$/, '') + '/api';
const SITE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY as string | undefined;

const req = async <T>(path: string, body?: unknown): Promise<Res<T>> => {
  try {
    const r = await fetch(API + path, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await r.json();
    if (typeof j?.success === 'boolean') return j;
  } catch {}
  return { success: false, error: { code: 'NETWORK', message: '', recoverable: true } };
};

const say: Record<string, string> = {
  NETWORK: 'Couldn’t reach the server. Try again.',
  RATE_LIMITED: 'Too many tries. Wait a minute, then try again.',
  CODE_INVALID: 'That code doesn’t match. Check the email and try again.',
  EMAIL_UNAVAILABLE: 'Email codes aren’t available right now. Try again later.',
  TURNSTILE_REQUIRED: 'Finish the check above first.',
  TURNSTILE_FAILED: 'The check didn’t pass. Try it again.',
  VERIFICATION_REQUIRED: 'Your email check expired. Enter your email again.',
};
const why = (e: Fail['error']) => say[e.code] ?? 'Something went wrong. Try again.';

const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
const store = {
  get: <T>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return d; } },
  set: (k: string, v: unknown) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const root = $('[data-notes]');
if (root) init(root);

function init(root: HTMLElement) {
  const slug = root.dataset.slug!;
  const path = `/posts/${encodeURIComponent(slug)}`;
  const pk = `haoo:notes:${slug}`; // 本人发出、还在等审核的留言
  const dk = `haoo:draft:${slug}`;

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
    doneL.textContent = liked ? 'Your paw print is on the line. Press again to take it back.' : 'Leave a paw print: I finished this';
    ask.textContent = liked ? 'Thanks for reading.' : 'Finished reading?';
    cat.classList.toggle('thanks', liked);
    doneN.replaceChildren();
    if (!known) return;
    if (likes === 0) { doneN.textContent = 'No paws yet. Tap the empty one.'; return; }
    if (liked && likes === 1) { doneN.textContent = 'Yours is the first paw on the line.'; return; }
    const b = document.createElement('b');
    b.textContent = String(likes);
    if (dir && !reduce) b.className = dir > 0 ? 'up' : 'down';
    doneN.append(b, likes === 1 ? ' paw on the line. Tap the empty one.' : liked ? ' paws on the line, yours included.' : ' paws on the line. Tap the empty one.');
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
      s.textContent = c.pending ? 'Held for review · only you see it' : 'Just now';
      meta.append(s);
    }
    const body = document.createElement('div');
    body.className = 'note-body';
    body.lang = 'zh-CN';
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
    count.textContent = [!cursor && n ? String(n) : '', held ? `${held} awaiting review` : ''].filter(Boolean).join(' · ');
    listMsg.replaceChildren();
    if (!list.children.length) listMsg.textContent = 'No notes yet.';
  };

  const failed = (retry: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Retry';
    b.addEventListener('click', retry);
    listMsg.replaceChildren('Couldn’t load notes.', b);
  };

  const load = async () => {
    const slow = setTimeout(() => { if (!list.children.length) listMsg.textContent = 'Loading notes…'; }, 300);
    const r = await req<Engagement>(`${path}/engagement`);
    clearTimeout(slow);
    root.classList.add('ready');
    loaded = true;
    if (!r.success) {
      // 人数拿不到也让猫醒着、空位能按；只是不写人数
      if (visible) wake();
      return failed(() => { listMsg.replaceChildren(); ready = load(); });
    }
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
  let ready = load();

  more.addEventListener('click', async () => {
    if (!cursor || more.getAttribute('aria-busy')) return;
    more.setAttribute('aria-busy', 'true');
    const r = await req<Engagement>(`${path}/engagement?cursor=${encodeURIComponent(cursor)}`);
    more.removeAttribute('aria-busy');
    if (!r.success) { more.textContent = 'Couldn’t load. Try again'; return; }
    more.textContent = 'Earlier notes';
    const added = r.data.comments.map((c) => item(c));
    list.append(...added);
    cursor = r.data.nextCursor ?? null;
    more.hidden = !cursor;
    tally();
    // 按钮可能刚被藏起来，焦点交给新追加的第一条
    if (added[0]) { added[0].tabIndex = -1; added[0].focus({ preventScroll: true }); }
  });

  // 失败时人已经往下滚走了：在屏幕底部说一声，给一个回去的按钮
  const toast = (text: string) => {
    document.querySelector('.paw-toast')?.remove();
    const t = document.createElement('div');
    t.className = 'paw-toast';
    t.setAttribute('role', 'status');
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = 'Back to it';
    back.addEventListener('click', () => {
      t.remove();
      end.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      done.focus({ preventScroll: true });
    });
    t.append(text, back);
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
      doneErr.textContent = liked ? 'Taking it back…' : 'Saving your paw print…';
    }, 300);
    await ready;
    const r = await req<{ liked: boolean; likes: number }>(`${path}/like`, {});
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
      doneErr.textContent = 'Couldn’t save your paw print. Try again.';
      if (!inView()) toast('Your paw print didn’t save.');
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
  let verified: boolean | null = null;
  let step: 'write' | 'code' = 'write';
  let email = '';
  let sending = false;
  let token = '';
  let widget: string | undefined;

  nameIn.value = store.get<string>('haoo:name', '');
  bodyIn.value = store.get<string>(dk, '');

  const label = () => {
    postB.textContent = step === 'code' ? 'Verify and post' : 'Post note';
  };
  // 字数提示，顺带让文本框跟着内容长高
  const counter = () => {
    const n = 800 - bodyIn.value.trim().length;
    left.textContent = n < 100 ? `${n} left` : '';
    bodyIn.style.height = '';
    if (bodyIn.scrollHeight > bodyIn.clientHeight) bodyIn.style.height = `${bodyIn.scrollHeight + 2}px`;
  };

  const oops = (field: HTMLInputElement | HTMLTextAreaElement, text: string) => {
    const f = field.closest('.f')!;
    let e = f.querySelector('.err');
    if (!e) { e = document.createElement('em'); e.className = 'err'; f.append(e); }
    e.textContent = text;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  };
  form.addEventListener('input', (e) => {
    const el = e.target as HTMLElement;
    el.removeAttribute('aria-invalid');
    el.closest('.f')?.querySelector('.err')?.remove();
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
        callback: (t: string) => { token = t; },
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
  type Session = { open?: boolean; to?: string; at?: number };
  const sk = `haoo:compose:${slug}`;
  const session: Session = (() => { try { return JSON.parse(sessionStorage.getItem(sk) ?? '{}'); } catch { return {}; } })();
  const remember = (patch: Session) => {
    Object.assign(session, patch);
    try { sessionStorage.setItem(sk, JSON.stringify(session)); } catch {}
  };

  const show = (open: boolean, focus = true) => {
    wrap.classList.toggle('open', open);
    write.setAttribute('aria-expanded', String(open));
    remember({ open });
    if (!open) {
      wrap.classList.remove('settled');
      // 焦点不能留在收起的表单里
      if (wrap.contains(document.activeElement)) write.focus();
      return;
    }
    if (reduce) wrap.classList.add('settled');
    counter();
    turnstile();
    if (focus) (step === 'code' ? codeIn : nameIn.value.trim().length >= 2 ? bodyIn : nameIn).focus({ preventScroll: true });
    if (verified === null) {
      req<{ verified: boolean }>('/comments/verification/status').then((r) => {
        verified = r.success && r.data.verified;
        if (step === 'write') emailF.hidden = verified;
      });
    }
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
    emailF.hidden = true;
    codeF.hidden = false;
    codeTo.textContent = `Sent to ${to}`;
    if (dev) codeIn.value = dev;
    remember({ to, at });
    label();
    if (focus) codeIn.focus();
  };
  const toWrite = () => {
    step = 'write';
    codeF.hidden = true;
    codeIn.value = '';
    emailF.hidden = false;
    remember({ to: undefined, at: undefined });
    label();
    emailIn.focus();
  };
  $('[data-change]', form)!.addEventListener('click', toWrite);
  $('[data-resend]', form)!.addEventListener('click', async () => {
    const r = await req<{ devCode?: string }>('/comments/verification/request', { email });
    if (!r.success) return oops(codeIn, why(r.error));
    codeTo.textContent = `New code sent to ${email}`;
    if (r.data.devCode) codeIn.value = r.data.devCode;
    remember({ to: email, at: Date.now() });
  });

  const busyPost = (on: boolean) => {
    sending = on;
    on ? postB.setAttribute('aria-busy', 'true') : postB.removeAttribute('aria-busy');
    if (on) postB.textContent = 'Posting…';
    else label();
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    msg.textContent = '';
    const name = nameIn.value.trim();
    const content = bodyIn.value.trim();
    if (name.length < 2) return oops(nameIn, 'Use 2 to 20 characters.');
    if (content.length < 2) return oops(bodyIn, 'Write at least 2 characters.');
    if (content.length > 800) return oops(bodyIn, 'Keep it under 800 characters.');
    busyPost(true);

    if (!verified && step === 'write') {
      const to = emailIn.value.trim();
      busyPost(false);
      if (!to || !emailIn.checkValidity()) return oops(emailIn, 'Enter an email so we can send a code.');
      busyPost(true);
      const r = await req<{ devCode?: string }>('/comments/verification/request', { email: to });
      busyPost(false);
      if (!r.success) {
        if (r.error.code === 'VALIDATION_ERROR') return oops(emailIn, 'That email doesn’t look right.');
        msg.textContent = why(r.error);
        return;
      }
      toCode(to, r.data.devCode);
      return;
    }
    if (!verified) {
      const code = codeIn.value.trim();
      if (!/^\d{6}$/.test(code)) { busyPost(false); return oops(codeIn, 'Enter the 6-digit code.'); }
      const r = await req('/comments/verification/verify', { email, code });
      if (!r.success) {
        busyPost(false);
        if (r.error.code === 'CODE_INVALID' || r.error.code === 'VALIDATION_ERROR') return oops(codeIn, 'That code doesn’t match. Check the latest email.');
        msg.textContent = why(r.error);
        return;
      }
      verified = true;
      step = 'write';
      codeF.hidden = true;
      remember({ to: undefined, at: undefined });
    }

    const r = await req<{ comment: Note; pending: boolean }>(`${path}/comments`, {
      displayName: name,
      content,
      ...(token ? { turnstileToken: token } : {}),
    });
    if (widget !== undefined) { token = ''; (window as any).turnstile?.reset(widget); }
    busyPost(false);
    if (!r.success) {
      if (r.error.code === 'VERIFICATION_REQUIRED') { verified = false; toWrite(); }
      msg.textContent = why(r.error);
      return;
    }
    const note = { ...r.data.comment, pending: r.data.pending };
    if (note.pending) store.set(pk, [note, ...store.get<Note[]>(pk, [])]);
    bodyIn.value = '';
    store.set(dk, null);
    counter();
    show(false);
    const li = item(note, true);
    li.classList.add('in');
    li.tabIndex = -1;
    list.prepend(li);
    tally();
    li.focus({ preventScroll: true });
    li.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
  });

  // 刷新回来：码没过期就回到填码这一步；表单刷新前开着才重新打开，而且不抢焦点、不把页面拉过来
  const saved = { ...session };
  if (saved.to) {
    if (Date.now() - (saved.at ?? 0) < 10 * 60e3) toCode(saved.to, undefined, saved.at, false);
    else { emailIn.value = saved.to; remember({ to: undefined, at: undefined }); }
  }
  if (saved.open) show(true, false);
}
