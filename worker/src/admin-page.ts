export const ADMIN_CSP = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

const styles = `
  :root {
    color-scheme: light;
    --paper: #efeeea;
    --ink: #121212;
    --muted: #5e5e5a;
    --rule: #c9c8c3;
    --surface: #e7e6e0;
    --hover: #e0dfda;
    --focus: #2670be;
    --danger: #842e2b;
    --serif: Georgia, "Songti SC", "Noto Serif CJK SC", serif;
    --mono: ui-monospace, "SF Mono", Consolas, monospace;
    font: 15px/1.55 system-ui, sans-serif;
  }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden] { display: none !important; }
  body { margin: 0; background: var(--paper); color: var(--ink); }
  h1, h2, p { margin: 0; }
  :focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  .mono, .index, .slug { color: var(--muted); font: 13px/1.5 var(--mono); overflow-wrap: anywhere; }
  .mast-label { text-transform: uppercase; letter-spacing: .085em; }
  .shell { max-width: 1312px; margin: auto; padding: 0 52px 28px; }
  .mast, .toolbar, .pager {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .mast { min-height: 65px; border-bottom: 1px solid var(--ink); }
  .brand { display: flex; align-items: center; gap: 10px; font: 20px/1.2 var(--serif); }
  .mark {
    display: grid; place-items: center; width: 27px; height: 27px;
    background: var(--ink); color: var(--paper); font-size: 16px;
  }
  .hero { padding: 31px 0 25px; }
  .hero h1 { font: 400 clamp(48px, 5.25vw, 76px)/1.05 var(--serif); letter-spacing: -.055em; }
  .hero p { color: var(--muted); margin-top: 8px; }
  .work {
    display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 32px;
    border-top: 1px solid var(--ink);
  }
  .folio { padding: 25px 22px 0 0; border-right: 1px solid var(--rule); }
  .folio h2 { margin: 7px 0 12px; font: 400 26px/1.1 var(--serif); }
  .workspace, fieldset { min-width: 0; }
  fieldset { border: 0; margin: 0; padding: 0; }
  button, input { color: inherit; font: inherit; border-radius: 0; }
  button {
    min-height: 44px; padding: 8px 12px; background: transparent;
    border: 1px solid transparent; font-size: 14px; font-weight: 600; cursor: pointer;
  }
  button:hover:not(:disabled) { background: var(--hover); }
  button:disabled { color: var(--muted); cursor: default; }
  .outline { border-color: #767670; }
  .primary, .primary:hover:not(:disabled) { background: var(--ink); color: var(--paper); }
  .primary:hover:not(:disabled) { background: #333; }
  .primary:disabled { background: var(--surface); }
  .danger { color: var(--danger); }
  .confirm, .confirm:hover:not(:disabled) { background: var(--danger); color: #fff; }
  .confirm:hover:not(:disabled) { background: #6d211f; }
  .confirm:disabled { color: #fff; opacity: .8; }
  .icon-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; }
  .icon { width: 16px; height: 16px; flex: none; }
  .toolbar { padding: 5px 0; border-bottom: 1px solid var(--rule); }
  .filters { display: flex; gap: 3px; }
  .filter { border-bottom: 2px solid transparent; padding-inline: 15px; font-family: var(--mono); color: var(--muted); }
  .filter[aria-pressed="true"] { border-bottom-color: var(--ink); color: var(--ink); font-weight: 700; }
  #comments { margin: 0; padding: 0; list-style: none; }
  .entry {
    display: grid; grid-template-columns: 102px minmax(0, 1fr); gap: 18px;
    row-gap: 0; padding: 16px 0 13px; border-bottom: 1px solid var(--rule);
  }
  .index { grid-row: span 2; }
  .index strong { display: block; color: var(--ink); font-size: 14px; font-weight: 400; }
  .index time { display: block; margin-top: 3px; }
  .person { display: block; font: 600 19px/1.45 var(--serif); overflow-wrap: anywhere; }
  .slug { display: block; }
  .message { margin: 7px 0 9px; max-width: 680px; font: 17px/1.65 var(--serif); white-space: pre-wrap; overflow-wrap: anywhere; }
  .actions { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
  .entry > .actions { grid-column: 2; }
  .actions .danger { margin-inline-start: 5px; }
  .confirmation { flex: 0 0 100%; max-width: 680px; margin-top: 12px; padding: 12px; background: var(--surface); border-left: 2px solid var(--danger); }
  .confirmation p { margin-bottom: 8px; font-size: 14px; }
  .feedback { margin: 10px 0 14px; overflow-wrap: anywhere; }
  .feedback:has(#notice:empty):has(#error:empty) { margin: 0; }
  #notice:not(:empty), #error:not(:empty) { padding: 10px 12px; background: var(--surface); border-left: 2px solid #767670; }
  #error:not(:empty) { color: var(--danger); border-color: var(--danger); }
  #retry { margin-top: 8px; }
  #notice.queue-empty { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); padding: 0; border: 0; }
  .empty { padding: 26px 0; }
  .empty h2 { font: 400 26px/1.25 var(--serif); margin-bottom: 5px; }
  .empty p, .login p { color: var(--muted); }
  .pager { min-height: 64px; }
  .login { max-width: 420px; padding: 25px 0; }
  .login h2 { font: 400 26px/1.2 var(--serif); margin-bottom: 8px; }
  .login p { margin-bottom: 14px; }
  .login label { display: block; margin-bottom: 6px; }
  .login input {
    display: block; width: 100%; min-height: 46px; margin-bottom: 12px; padding: 8px 12px;
    background: var(--paper); border: 1px solid #767670; font-size: 16px;
  }
  @media (max-width: 800px) {
    .shell { padding-inline: 20px; }
    .mast { min-height: 55px; }
    .hero { padding: 26px 0 20px; }
    .hero h1 { font-size: 53px; }
    .work { grid-template-columns: minmax(0, 1fr); gap: 0; }
    .folio { display: none; }
  }
  @media (max-width: 500px) {
    .hero h1 { font-size: 44px; }
    .hero p { font-size: 14px; }
    #refresh span { display: none; }
    #refresh { min-width: 44px; padding-inline: 8px; }
    .filters { flex: 1; }
    .filter { flex: 1; padding-inline: 5px; font-size: 13px; }
    .entry { display: block; padding: 15px 0 13px; }
    .index { display: flex; align-items: baseline; flex-wrap: wrap; gap: 5px 10px; margin-bottom: 5px; }
    .index time { margin-top: 0; }
    .message { font-size: 16px; margin: 8px 0 11px; }
    .actions button { padding-inline: 9px; }
    .entry > .actions { grid-column: 2; }
  .actions .danger { margin-inline-start: auto; }
  }
`;

const statuses = ['pending', 'approved', 'rejected'] as const;
const reviewTemplate = `
  <template id="review-template">
    <fieldset id="review-controls" aria-label="Comment review">
      <div class="toolbar">
        <div class="filters" id="filters" role="group" aria-label="Comment status">
          ${statuses.map((status) => `<button type="button" class="filter" data-status="${status}" aria-pressed="${status === 'pending'}">${status[0].toUpperCase()}${status.slice(1)}</button>`).join('')}
        </div>
        <button type="button" class="outline icon-button" id="refresh" aria-label="Refresh">
          <svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 7v5h-5M4 17v-5h5M19 9a7.5 7.5 0 0 0-13-2M5 15a7.5 7.5 0 0 0 13 2"/>
          </svg><span>Refresh</span>
        </button>
      </div>
      <ul id="comments" aria-label="Comments"></ul>
      <section class="empty" id="empty" hidden><h2 id="empty-title"></h2><p id="empty-copy"></p></section>
      <footer class="pager" id="pager" hidden>
        <span class="mono" id="shown"></span>
        <button type="button" class="outline icon-button" id="more" hidden>Load more
          <svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 5v13m-5-5 5 5 5-5"/>
          </svg>
        </button>
      </footer>
    </fieldset>
  </template>
`;

const script = String.raw`
  const tokenForm = document.querySelector('#token-form');
  const tokenInput = document.querySelector('#token');
  const tokenFields = tokenForm?.querySelector('fieldset');
  const review = document.querySelector('#review');
  const notice = document.querySelector('#notice');
  const errorMessage = document.querySelector('#error');
  const retry = document.querySelector('#retry');
  const dashboard = document.querySelector('#review-template').content.cloneNode(true);
  const controls = dashboard.querySelector('#review-controls');
  const filters = Array.from(dashboard.querySelector('#filters')?.children || []);
  const list = dashboard.querySelector('#comments');
  const refresh = dashboard.querySelector('#refresh');
  const more = dashboard.querySelector('#more');
  const empty = dashboard.querySelector('#empty');
  const emptyTitle = dashboard.querySelector('#empty-title');
  const emptyCopy = dashboard.querySelector('#empty-copy');
  const pager = dashboard.querySelector('#pager');
  const shown = dashboard.querySelector('#shown');
  const tokenKey = 'haoo-admin-local-token';
  const apiPath = '/api/admin/comments';
  const displayTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  let localToken = '';
  let status = 'pending';
  let nextCursor = null;
  let busy = false;
  let closeConfirmation;

  function readLocalToken() {
    try { return sessionStorage.getItem(tokenKey) || ''; } catch { return ''; }
  }

  function saveLocalToken(token) {
    try { sessionStorage.setItem(tokenKey, token); } catch {}
  }

  function clearLocalToken() {
    try { sessionStorage.removeItem(tokenKey); } catch {}
  }

  function requestError(message, status, code, recoverable) {
    return Object.assign(new Error(message), { status, code, recoverable });
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers);
    if (localToken) headers.set('Authorization', 'Bearer ' + localToken);
    const controller = typeof AbortController === 'function'
      ? new AbortController()
      : { signal: undefined, abort() {} };
    let timedOut = false;
    const timer = typeof setTimeout === 'function' ? setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15_000) : null;
    try {
      const response = await fetch(path, {
        ...options, headers, signal: controller.signal,
        mode: 'same-origin', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        const problem = result?.error;
        throw requestError(problem?.message || 'The request failed.', response.status, problem?.code,
          problem?.recoverable ?? (response.status >= 500));
      }
      return result.data;
    } catch (error) {
      if (timedOut || error?.name === 'AbortError') {
        throw requestError('The review service timed out. Try again.', 0, null, true);
      }
      if (error?.status !== undefined) throw error;
      throw requestError('Could not reach the review service. Check your connection and try again.', 0, null, true);
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  function setBusy(value) {
    busy = value;
    controls.disabled = value;
    review.ariaBusy = String(value);
    if (retry) retry.disabled = value;
    if (tokenFields) tokenFields.disabled = value;
  }

  function showError(text, recovery) {
    errorMessage.textContent = text;
    if (!retry) return;
    retry.hidden = !recovery;
    retry.textContent = recovery?.label || 'Retry';
    retry.onclick = recovery?.run || null;
  }

  async function run(operation, onError) {
    if (busy) return false;
    const trigger = document.activeElement;
    notice.textContent = '';
    notice.className = '';
    notice.lang = '';
    showError('');
    errorMessage.lang = '';
    setBusy(true);
    let success = false;
    let needsToken = false;
    try {
      await operation();
      success = true;
    } catch (error) {
      if (tokenForm && error.status === 401) {
        localToken = '';
        clearLocalToken();
        tokenInput.value = '';
        closeConfirmation?.();
        controls.remove();
        tokenForm.hidden = false;
        needsToken = true;
        showError('Token not accepted. Check the value and try again.');
      } else {
        showError(error.message || 'The request failed.');
        onError?.(error);
      }
    } finally {
      setBusy(false);
    }
    if (needsToken) tokenInput.focus();
    else if (retry && !retry.hidden) retry.focus();
    else if (document.activeElement === document.body && trigger?.isConnected && !trigger.hidden) trigger.focus();
    return success;
  }

  function textElement(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  function actionButton(label, className) {
    const button = textElement('button', label);
    button.type = 'button';
    button.className = className;
    return button;
  }

  function focusAfterRemoval(next, previous) {
    const target = next?.querySelector('.actions button:not(:disabled)')
      || previous?.querySelector('.actions button:not(:disabled)')
      || (!more.hidden ? more : filters.find((filter) => filter.dataset.status === status));
    target?.focus({ preventScroll: true });
  }

  async function moderate(comment, row, actions, action) {
    const next = row.nextElementSibling;
    const previous = row.previousElementSibling;
    const changed = await run(async () => {
      await request(apiPath + '/' + encodeURIComponent(comment.id), {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, expectedStatus: comment.status }),
      });
      closeConfirmation?.();
      row.remove();
      renderListState();
      const verb = { approve: 'Approved', reject: 'Rejected', delete: 'Deleted' }[action];
      notice.textContent = verb + ' #' + comment.id + '.';
    }, (error) => {
      if (error.status === 409 || error.code === 'MODERATION_CONFLICT') {
        closeConfirmation?.();
        actions.disabled = true;
        errorMessage.lang = 'zh-CN';
        showError(error.message, {
          label: 'Refresh queue', run: () => load(status, { announce: true }),
        });
      } else if (error.recoverable) {
        showError(error.message, { label: 'Refresh queue', run: () => load(status, { announce: true }) });
      }
    });
    if (changed) focusAfterRemoval(next, previous);
  }

  function confirmDelete(comment, row, actions, opener) {
    closeConfirmation?.();
    const panel = document.createElement('div');
    panel.className = 'confirmation';
    const prompt = textElement('p', 'Permanently delete comment #' + comment.id + '? This can’t be undone.');
    prompt.id = 'delete-prompt';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-labelledby', prompt.id);
    const choices = document.createElement('div');
    choices.className = 'actions';
    const cancel = actionButton('Cancel', 'outline');
    const confirmButton = actionButton('Delete permanently', 'confirm');
    choices.append(cancel, confirmButton);
    panel.append(prompt, choices);
    actions.append(panel);
    opener.setAttribute('aria-expanded', 'true');
    closeConfirmation = () => {
      panel.remove();
      opener.setAttribute('aria-expanded', 'false');
      closeConfirmation = undefined;
    };
    const dismiss = () => { closeConfirmation?.(); opener.focus(); };
    cancel.addEventListener('click', dismiss);
    panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') dismiss(); });
    confirmButton.addEventListener('click', () => void moderate(comment, row, actions, 'delete'));
    cancel.focus();
  }

  function commentRow(comment) {
    const row = document.createElement('li');
    row.className = 'entry';
    const index = document.createElement('div');
    index.className = 'index';
    const created = new Date(comment.createdAt);
    const time = textElement('time', Number.isNaN(created.getTime()) ? comment.createdAt : displayTime.format(created));
    time.dateTime = comment.createdAt;
    time.title = comment.createdAt;
    if (!Number.isNaN(created.getTime())) {
      time.ariaLabel = time.textContent + ' (UTC+8), ' + comment.createdAt;
    }
    index.append(textElement('strong', '#' + comment.id), time);
    const content = document.createElement('div');
    const name = textElement('span', comment.displayName);
    name.className = 'person';
    const slug = textElement('span', comment.slug);
    slug.className = 'slug';
    const message = textElement('p', comment.content);
    message.className = 'message';
    const actionGroup = document.createElement('fieldset');
    actionGroup.ariaLabel = 'Review actions for comment #' + comment.id;
    actionGroup.className = 'actions';
    for (const [action, label, targetStatus, className] of [
      ['approve', 'Approve', 'approved', 'primary'],
      ['reject', 'Reject', 'rejected', ''],
      ['delete', 'Delete', null, 'danger'],
    ]) {
      const button = actionButton(label, className);
      button.disabled = comment.status === targetStatus;
      if (action === 'delete') {
        button.ariaExpanded = 'false';
        button.addEventListener('click', () => confirmDelete(comment, row, actionGroup, button));
      } else {
        button.addEventListener('click', () => void moderate(comment, row, actionGroup, action));
      }
      actionGroup.append(button);
    }
    content.append(name, slug, message);
    row.append(index, content, actionGroup);
    return row;
  }

  function renderListState() {
    const count = list.children.length;
    const isEmpty = count === 0 && nextCursor === null;
    if (empty) empty.hidden = !isEmpty;
    if (emptyTitle) emptyTitle.textContent = status === 'pending' ? 'You’re all caught up.' : 'No ' + status + ' comments.';
    if (emptyCopy) emptyCopy.textContent = status === 'pending' ? 'New comments will appear here when they need review.' : 'Comments will appear here after moderation.';
    if (pager) pager.hidden = isEmpty;
    if (shown) shown.textContent = count + (count === 1 ? ' comment shown' : ' comments shown');
    more.hidden = nextCursor === null;
  }

  async function fetchPage(nextStatus, append) {
    const query = new URLSearchParams({ status: nextStatus });
    if (append) query.set('cursor', nextCursor);
    const { comments, nextCursor: cursor } = await request(apiPath + '?' + query);
    const rows = comments.map(commentRow);
    closeConfirmation?.();
    if (!append) list.replaceChildren();
    list.append(...rows);
    status = nextStatus;
    nextCursor = cursor;
    filters.forEach((filter) => filter.ariaPressed = String(filter.dataset.status === status));
    renderListState();
    if (!list.children.length && nextCursor === null) {
      notice.className = 'queue-empty';
      notice.lang = 'zh-CN';
      notice.textContent = '当前列表没有评论。';
    }
    return rows;
  }

  async function load(nextStatus = status, { append = false, announce = false } = {}) {
    let rows = [];
    const changed = await run(async () => {
      rows = await fetchPage(nextStatus, append);
      if (!notice.textContent && announce) notice.textContent = 'Queue refreshed.';
      if (!notice.textContent && append && shown) notice.textContent = shown.textContent + '.';
    }, (error) => {
      if (error.recoverable) showError(error.message, { label: 'Retry', run: () => load(nextStatus, { append, announce }) });
    });
    if (!changed) return;
    if (append) focusAfterRemoval(rows[0]);
    else if (document.activeElement === document.body) filters.find((filter) => filter.dataset.status === status)?.focus({ preventScroll: true });
  }

  async function openLocalReview(token) {
    const changed = await run(async () => {
      localToken = token;
      await fetchPage('pending', false);
      saveLocalToken(localToken);
      tokenInput.value = '';
      tokenForm.hidden = true;
      review.append(controls);
    }, (error) => {
      if (error.recoverable) showError(error.message, { label: 'Retry', run: () => openLocalReview(token) });
    });
    if (changed) filters[0]?.focus();
  }

  filters.forEach((filter) => filter.addEventListener('click', () => {
    if (filter.dataset.status !== status) void load(filter.dataset.status);
  }));
  refresh.addEventListener('click', () => void load(status, { announce: true }));
  more.addEventListener('click', () => void load(status, { append: true }));

  if (tokenForm) {
    tokenForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const token = tokenInput.value.trim();
      if (token) void openLocalReview(token);
    });
    const savedToken = readLocalToken();
    if (savedToken) void openLocalReview(savedToken);
  } else {
    review.append(controls);
    void run(() => fetchPage(status, false), (error) => {
      if (error.recoverable) showError(error.message, { label: 'Retry', run: () => load() });
    });
  }
`;

export function renderAdminPage(localMode: boolean): Response {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Comment review · Haoo Blog</title>
  <style nonce="${nonce}">${styles}</style>
</head>
<body>
  <main class="shell">
    <header class="mast">
      <span class="brand"><span class="mark" aria-hidden="true">H</span>Haoo Blog</span>
      <span class="mono mast-label">Editorial desk</span>
    </header>
    <header class="hero"><h1>Comment review</h1><p>Read incoming comments before they go live.</p></header>
    <div class="work">
      <aside class="folio"><h2>Dates &amp; times</h2><p class="mono">Asia/Shanghai · UTC+8</p></aside>
      <section class="workspace" aria-label="Moderation workspace">
        <div class="feedback">
          <p id="error" role="alert"></p>
          <p id="notice" role="status"></p>
          <button type="button" class="outline" id="retry" hidden>Retry</button>
        </div>
        ${localMode ? `<form id="token-form">
          <fieldset class="login">
            <h2>Local admin sign-in</h2><p>Enter the local Worker token to open the review queue.</p>
            <label class="mono" for="token">LOCAL_ADMIN_TOKEN</label>
            <input id="token" type="password" autocomplete="off" required>
            <button type="submit" class="primary">Open review</button>
          </fieldset>
        </form>` : ''}
        <div id="review"></div>
      </section>
    </div>
  </main>
  ${reviewTemplate}
  <script nonce="${nonce}">${script}</script>
</body>
</html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `${ADMIN_CSP}; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'`,
    },
  });
}
