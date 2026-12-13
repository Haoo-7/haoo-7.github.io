import type { NowEntry } from './contracts/now';

export const ADMIN_CSP = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

const styles = `
  :root {
    color-scheme: light;
    --paper: #efeeea;
    --ink: #121212;
    --muted: #5e5e5a;
    --placeholder: #555550;
    --rule: #c9c8c3;
    --surface: #e7e6e0;
    --hover: #e0dfda;
    --focus: #2670be;
    --danger: #842e2b;
    --serif: Georgia, "Songti SC", "Noto Serif CJK SC", serif;
    --mono: ui-monospace, "SF Mono", Consolas, monospace;
    font: 15px/1.7 system-ui, sans-serif;
  }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden] { display: none !important; }
  body { margin: 0; background: var(--paper); color: var(--ink); }
  h1, h2, p { margin: 0; }
  :focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  .mono, .index, .slug { color: var(--muted); font: 13px/1.5 var(--mono); overflow-wrap: anywhere; }
  .mast-label { letter-spacing: 0; }
  .mast-time { margin-left: auto; margin-right: 14px; }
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
  .views { display: flex; align-items: center; justify-content: flex-start; gap: 0; border-bottom: 1px solid var(--rule); }
  .view {
    min-height: 44px; padding: 8px 22px; border: 0; border-bottom: 1px solid transparent;
    background: transparent; color: var(--muted); font: 13px/1.5 var(--mono);
    letter-spacing: 0; cursor: pointer;
  }
  .view[aria-pressed="true"] { color: var(--ink); border-bottom-color: var(--ink); font-weight: 700; }
  .hero { padding: 20px 0 16px; }
  .hero h1 { font: 400 clamp(40px, 4vw, 56px)/1.15 var(--serif); }
  .work { border-top: 1px solid var(--ink); }
  .workspace, fieldset { min-width: 0; }
  fieldset { border: 0; margin: 0; padding: 0; }
  button, input, select, textarea { color: inherit; font: inherit; border-radius: 0; }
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
  .filter { border-bottom: 1px solid transparent; padding-inline: 18px; font-family: var(--mono); color: var(--muted); }
  .filter[aria-pressed="true"] { border-bottom-color: var(--ink); color: var(--ink); font-weight: 700; }
  #comments, #now-entries { margin: 0; padding: 0; list-style: none; }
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
  .confirmation { flex: 0 0 100%; max-width: 680px; margin-top: 12px; padding: 12px; background: var(--surface); border-left: 1px solid var(--danger); }
  .confirmation p { margin-bottom: 8px; font-size: 14px; }
  .feedback { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; overflow-wrap: anywhere; }
  .feedback:has(p:not(:empty)) { padding: 8px 0; }
  #notice:not(:empty), #error:not(:empty) { flex: 1; padding: 10px 12px; background: var(--surface); border-left: 1px solid #767670; }
  #error:not(:empty) { color: var(--danger); border-color: var(--danger); }
  .empty { padding-top: 18px; font: 400 18px/1.6 var(--serif); color: var(--muted); }
  .pager { min-height: 64px; justify-content: flex-end; }
  .login { max-width: 420px; padding: 25px 0; }
  .login h2 { font: 400 26px/1.2 var(--serif); margin-bottom: 8px; }
  .login p { color: var(--muted); margin-bottom: 14px; }
  .login label { display: block; margin-bottom: 6px; }
  .login input {
    display: block; width: 100%; min-height: 46px; margin-bottom: 12px; padding: 8px 12px;
    background: var(--paper); border: 1px solid #767670; font-size: 16px;
  }
  /* Now 编辑台：零卡片、零圆角、零阴影，只靠 1px 线分层 */
  #now-status:not(:empty) { margin-top: 8px; color: var(--ink); }
  .desk { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(390px, .9fr); gap: 40px; align-items: start; }
  #now-entries .entry { grid-template-columns: 96px minmax(0, 1fr); padding: 14px 0 12px; }
  #now-entries .entry.on { background: var(--hover); }
  #now-entries .message { max-width: 560px; margin: 6px 0 8px; }
  .cat { display: block; font: 13px/1.7 var(--mono); letter-spacing: 0; color: var(--muted); overflow-wrap: anywhere; }
  .cat b { color: var(--ink); font-weight: 700; }
  .editor { margin-top: 18px; border-left: 1px solid var(--rule); padding-left: 32px; min-width: 0; }
  .editor header { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 14px; }
  .editor h2 { font: 400 26px/1.2 var(--serif); }
  .field { margin-top: 12px; }
  .row2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 12px; align-items: end; }
  .field label { display: block; margin-bottom: 4px; font: 14px/1.5 system-ui, sans-serif; color: var(--muted); }
  .field input, .field select, .field textarea {
    display: block; width: 100%; min-height: 44px; padding: 8px 12px;
    background: var(--paper); border: 1px solid #767670; font-size: 16px;
  }
  .field input::placeholder { color: var(--placeholder); opacity: 1; }
  .field textarea { min-height: 72px; resize: vertical; font-family: var(--serif); line-height: 1.6; }
  .field .hint { text-align: right; margin-top: 4px; font: 13px/1.5 system-ui, sans-serif; color: var(--muted); }
  .field .check {
    display: flex; align-items: center; gap: 10px; min-height: 44px; margin-bottom: 0;
    font: 15px/1.5 system-ui, sans-serif; letter-spacing: 0; text-transform: none; color: var(--ink);
  }
  .field .check input { width: 18px; height: 18px; min-height: 0; padding: 0; accent-color: var(--ink); }
  .editor .actions { margin-top: 8px; }
  @media (min-width: 501px) {
    .actions [data-act="pin"] { min-width: calc(4em + 26px); }
  }
  @media (max-width: 1100px) {
    .desk { grid-template-columns: minmax(0, 1fr); gap: 0; }
    .editor { border-left: 0; padding-left: 0; border-top: 1px solid var(--rule); padding-top: 18px; }
  }
  @media (max-width: 800px) {
    .shell { padding-inline: 20px; }
    .mast { min-height: 55px; }
    .row2 { grid-template-columns: minmax(0, 1fr); }
  }
  @media (max-width: 500px) {
    .mast-time { display: none; }
    #refresh span { display: none; }
    #refresh { min-width: 44px; padding-inline: 8px; }
    .filters { flex: 1; }
    .filter { flex: 1; padding-inline: 5px; font-size: 13px; }
    .entry { display: block; padding: 15px 0 13px; }
    .index { display: flex; align-items: baseline; flex-wrap: wrap; gap: 5px 10px; margin-bottom: 5px; }
    .index time { margin-top: 0; }
    .message { font-size: 16px; margin: 8px 0 11px; }
    .actions button { padding-inline: 9px; }
    #now-entries .entry > .actions { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .confirmation { grid-column: 1 / -1; }
    .actions .danger { margin-inline-start: 0; }
    .view { flex: 1; padding-inline: 8px; }
  }
`;

const statuses = ['pending', 'approved', 'rejected'] as const;
const reviewTemplate = `
  <template id="review-template">
    <fieldset id="review-controls" aria-label="评论审核">
      <div class="toolbar">
        <div class="filters" id="filters" role="group" aria-label="评论状态">
          ${statuses.map((status) => `<button type="button" class="filter" data-status="${status}" aria-pressed="${status === 'pending'}">${({ pending: '待审核', approved: '已通过', rejected: '已拒绝' })[status]}</button>`).join('')}
        </div>
        <button type="button" class="outline icon-button" id="refresh" aria-label="刷新">
          <svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 7v5h-5M4 17v-5h5M19 9a7.5 7.5 0 0 0-13-2M5 15a7.5 7.5 0 0 0 13 2"/>
          </svg><span>刷新</span>
        </button>
      </div>
      <ul id="comments" aria-label="评论列表"></ul>
      <p class="empty" id="empty-title" hidden></p>
      <footer class="pager" id="pager" hidden>
        <button type="button" class="outline icon-button" id="more" hidden>加载更多
          <svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 5v13m-5-5 5 5 5-5"/>
          </svg>
        </button>
      </footer>
    </fieldset>
  </template>
`;

const nowCategoryLabels = {
  Making: '制作',
  Reading: '阅读',
  History: '历史',
  Game: '游戏',
  Life: '生活',
} satisfies Record<NowEntry['category'], string>;
const nowTemplate = `
  <template id="now-template">
    <fieldset id="now-controls" aria-label="近况条目">
      <div class="toolbar">
        <div class="filters" id="now-filters" role="group" aria-label="条目状态">
          <button type="button" class="filter" data-status="live" aria-pressed="true">展示中</button>
          <button type="button" class="filter" data-status="archived" aria-pressed="false">已归档</button>
        </div>
        <button type="button" class="outline" id="now-new">新建近况</button>
      </div>
      <p class="mono" id="now-status" role="status"></p>
      <div class="desk">
        <div>
          <p class="empty" id="now-empty" hidden></p>
          <ul id="now-entries" aria-label="近况列表"></ul>
        </div>
        <form class="editor" id="now-editor" aria-label="近况编辑器">
          <header>
            <h2 id="now-editor-title">新建近况</h2>
            <p class="mono" id="now-editor-sub" hidden></p>
          </header>
          <div class="row2">
            <div class="field">
              <label for="now-cat">分类</label>
              <select id="now-cat">
                ${Object.entries(nowCategoryLabels).map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="now-tags">标签</label>
              <input id="now-tags" type="text" autocomplete="off" placeholder="逗号分隔">
            </div>
          </div>
          <div class="field">
            <label for="now-text">正文</label>
            <textarea id="now-text" rows="3"></textarea>
            <p class="hint"><span id="now-count">0 / 200</span></p>
          </div>
          <div class="field">
            <label for="now-link">链接</label>
            <input id="now-link" type="text" inputmode="url" autocomplete="off" placeholder="https:// 或 /path">
          </div>
          <div class="field">
            <label for="now-label">链接文字</label>
            <input id="now-label" type="text" autocomplete="off">
          </div>
          <div class="field">
            <label class="check" for="now-pin"><input id="now-pin" type="checkbox"><span>置顶</span></label>
          </div>
          <div class="actions">
            <button type="submit" class="primary" id="now-save">保存</button>
            <button type="button" class="outline" id="now-cancel">取消</button>
          </div>
        </form>
      </div>
    </fieldset>
  </template>
`;

const script = String.raw`
  const tokenForm = document.querySelector('#token-form');
  const tokenInput = document.querySelector('#token');
  const tokenFields = tokenForm?.querySelector('fieldset');
  const review = document.querySelector('#review');
  const nowRoot = document.querySelector('#now');
  const viewsNav = document.querySelector('#views');
  const viewButtons = Array.from(viewsNav?.querySelectorAll('.view') || []);
  const heroTitle = document.querySelector('.hero h1');
  const notice = document.querySelector('#notice');
  const errorMessage = document.querySelector('#error');
  const retry = document.querySelector('#retry');
  const dashboard = document.querySelector('#review-template').content.cloneNode(true);
  const controls = dashboard.querySelector('#review-controls');
  const filters = Array.from(dashboard.querySelector('#filters')?.children || []);
  const list = dashboard.querySelector('#comments');
  const refresh = dashboard.querySelector('#refresh');
  const more = dashboard.querySelector('#more');
  const emptyTitle = dashboard.querySelector('#empty-title');
  const pager = dashboard.querySelector('#pager');
  const nowDashboard = document.querySelector('#now-template').content.cloneNode(true);
  const nowControls = nowDashboard.querySelector('#now-controls');
  const nowFilters = Array.from(nowDashboard.querySelector('#now-filters')?.children || []);
  const nowList = nowDashboard.querySelector('#now-entries');
  const nowEmpty = nowDashboard.querySelector('#now-empty');
  const nowStatusText = nowDashboard.querySelector('#now-status');
  const nowNew = nowDashboard.querySelector('#now-new');
  const nowForm = nowDashboard.querySelector('#now-editor');
  const nowEditorTitle = nowDashboard.querySelector('#now-editor-title');
  const nowEditorSub = nowDashboard.querySelector('#now-editor-sub');
  const nowCat = nowDashboard.querySelector('#now-cat');
  const categoryLabels = ${JSON.stringify(nowCategoryLabels)};
  const nowTags = nowDashboard.querySelector('#now-tags');
  const nowText = nowDashboard.querySelector('#now-text');
  const nowCount = nowDashboard.querySelector('#now-count');
  const nowLink = nowDashboard.querySelector('#now-link');
  const nowLabel = nowDashboard.querySelector('#now-label');
  const nowPin = nowDashboard.querySelector('#now-pin');
  const nowCancel = nowDashboard.querySelector('#now-cancel');
  const tokenKey = 'haoo-admin-local-token';
  const apiPath = '/api/admin/comments';
  const nowApi = '/api/admin/now';
  const displayTime = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  let localToken = '';
  let status = 'pending';
  let nextCursor = null;
  let busy = false;
  let closeConfirmation;
  let nowView = 'comments';
  let nowStatus = 'live';
  let nowLoaded = false;
  let nowDraftError = false;
  let nowEntries = [];
  let nowEditing = null;
  let nowConfirmClose;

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
        const knownErrors = { ADMIN_UNAUTHORIZED: '管理令牌无效，请重新登录。', VALIDATION_ERROR: '提交内容不符合要求，请检查后重试。', NOT_FOUND: '条目不存在，可能已被删除。', MODERATION_CONFLICT: '评论状态已变化，请刷新列表后重试。', NOW_CONFLICT: '近况已被其他操作修改，请刷新列表后重试。' };
        throw requestError(knownErrors[problem?.code] || problem?.message || '请求失败，请重试。', response.status, problem?.code,
          problem?.recoverable ?? (response.status >= 500));
      }
      return result.data;
    } catch (error) {
      if (timedOut || error?.name === 'AbortError') {
        throw requestError('请求超时，请重试。', 0, null, true);
      }
      if (error?.status !== undefined) throw error;
      throw requestError('无法连接管理服务，请检查网络后重试。', 0, null, true);
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  // Now 面板与评论审核共用同一套鉴权、超时和错误处理
  const adminFetch = request;

  function setBusy(value) {
    busy = value;
    controls.disabled = value;
    nowControls.disabled = value;
    review.ariaBusy = String(value);
    if (retry) retry.disabled = value;
    if (tokenFields) tokenFields.disabled = value;
  }

  function showError(text, recovery) {
    nowDraftError = false;
    errorMessage.textContent = text;
    if (!retry) return;
    retry.hidden = !recovery;
    retry.textContent = recovery?.label || '重试';
    retry.onclick = recovery?.run || null;
  }

  function applyView(next) {
    nowView = next;
    nowSetStatus('');
    notice.textContent = '';
    showError('');
    const isNow = next === 'now';
    viewButtons.forEach((button) => button.ariaPressed = String(button.dataset.view === next));
    heroTitle.textContent = isNow ? '最近在忙' : '评论审核';
    review.hidden = isNow;
    nowRoot.hidden = !isNow;
    closeConfirmation?.();
    nowConfirmClose?.();
  }

  function openWorkspace() {
    if (!nowRoot.contains(nowControls)) nowRoot.append(nowControls);
    viewsNav.hidden = false;
  }

  async function run(operation, onError) {
    if (busy) return false;
    const trigger = document.activeElement;
    notice.textContent = '';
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
        nowConfirmClose?.();
        controls.remove();
        nowControls.remove();
        viewsNav.hidden = true;
        applyView('comments');
        tokenForm.hidden = false;
        needsToken = true;
        showError('令牌无效，请检查后重试。');
      } else {
        showError(error.message || '请求失败，请重试。');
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
      const verb = { approve: '已通过', reject: '已拒绝', delete: '已删除' }[action];
      notice.textContent = verb + ' #' + comment.id + '.';
    }, (error) => {
      if (error.status === 409 || error.code === 'MODERATION_CONFLICT') {
        closeConfirmation?.();
        actions.disabled = true;
        errorMessage.lang = 'zh-CN';
        showError(error.message, {
          label: '刷新列表', run: () => load(status, { announce: true }),
        });
      } else if (error.recoverable) {
        showError(error.message, { label: '刷新列表', run: () => load(status, { announce: true }) });
      }
    });
    if (changed) focusAfterRemoval(next, previous);
  }

  function confirmDelete(comment, row, actions, opener) {
    closeConfirmation?.();
    const panel = document.createElement('div');
    panel.className = 'confirmation';
    const prompt = textElement('p', '确定永久删除评论 #' + comment.id + ' 吗？此操作无法撤销。');
    prompt.id = 'delete-prompt';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-labelledby', prompt.id);
    const choices = document.createElement('div');
    choices.className = 'actions';
    const cancel = actionButton('取消', 'outline');
    const confirmButton = actionButton('永久删除', 'confirm');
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
    actionGroup.ariaLabel = '评论 #' + comment.id + ' 的审核操作';
    actionGroup.className = 'actions';
    for (const [action, label, targetStatus, className] of [
      ['approve', '通过', 'approved', 'primary'],
      ['reject', '拒绝', 'rejected', ''],
      ['delete', '删除', null, 'danger'],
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
    emptyTitle.hidden = !isEmpty;
    emptyTitle.textContent = '暂无' + filters.find((filter) => filter.dataset.status === status).textContent + '评论';
    pager.hidden = nextCursor === null;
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
    return rows;
  }

  async function load(nextStatus = status, { append = false, announce = false } = {}) {
    let rows = [];
    const changed = await run(async () => {
      rows = await fetchPage(nextStatus, append);
      if (!notice.textContent && announce && (append || rows.length > 0)) notice.textContent = '列表已刷新。';
    }, (error) => {
      if (error.recoverable) showError(error.message, { label: '重试', run: () => load(nextStatus, { append, announce }) });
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
      openWorkspace();
    }, (error) => {
      if (error.recoverable) showError(error.message, { label: '重试', run: () => openLocalReview(token) });
    });
    if (changed) filters[0]?.focus();
  }

  filters.forEach((filter) => filter.addEventListener('click', () => {
    if (filter.dataset.status !== status) void load(filter.dataset.status);
  }));
  refresh.addEventListener('click', () => void load(status, { announce: true }));
  more.addEventListener('click', () => void load(status, { append: true }));

  // ── Now 编辑台 ────────────────────────────────────────────────

  function nowSetStatus(text) {
    if (nowStatusText) nowStatusText.textContent = text;
  }

  function nowTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value ?? '') : displayTime.format(date);
  }

  function nowSubtitle(entry) {
    return '#' + entry.id + ' · ' + nowTime(entry.updatedAt);
  }

  // 与后端合约同一条规则：只认 http(s) 和站内单斜杠路径
  function nowSafeLink(value) {
    if (typeof value !== 'string') return false;
    const url = value.trim();
    if (!url || url.length > 500) return false;
    if (/[\u0000-\u001f\u007f\\]/.test(url)) return false;
    if (url.startsWith('//')) return false;
    if (url.startsWith('/')) return true;
    if (!/^https?:\/\/[^/?#\s]/i.test(url)) return false;
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function nowParseTags(raw) {
    const seen = new Set();
    const tags = [];
    for (const part of String(raw).split(/[,，]/)) {
      const tag = part.trim();
      if (!tag || seen.has(tag)) continue;
      seen.add(tag);
      tags.push(tag);
    }
    return tags;
  }

  function nowRow(entry) {
    const row = document.createElement('li');
    row.className = entry.id === nowEditing ? 'entry on' : 'entry';
    row.dataset.id = String(entry.id);
    const index = document.createElement('div');
    index.className = 'index';
    const time = textElement('time', nowTime(entry.updatedAt));
    time.dateTime = entry.updatedAt;
    index.append(textElement('strong', '#' + entry.id), time);
    const content = document.createElement('div');
    const cat = document.createElement('span');
    cat.className = 'cat';
    cat.append(textElement('b', categoryLabels[entry.category]));
    cat.append(entry.pinned ? ' · 已置顶' : '');
    if (entry.tags.length) cat.append(' · 标签：' + entry.tags.join(' · '));
    const message = textElement('p', entry.text);
    message.className = 'message';
    if (/[\u3400-\u9fff]/.test(entry.text)) message.lang = 'zh-CN';
    content.append(cat, message);
    const actions = document.createElement('fieldset');
    actions.className = 'actions';
    actions.ariaLabel = '近况 #' + entry.id + ' 的操作';
    // 排序只在同一置顶组里换位，所以首尾直接禁用，保证每次点击都真的换位置
    const group = nowEntries.filter((item) => item.pinned === entry.pinned);
    const at = group.findIndex((item) => item.id === entry.id);
    for (const [act, label, className, disabled] of [
      ['edit', '编辑', '', false],
      ['pin', entry.pinned ? '取消置顶' : '置顶', '', false],
      ['up', '上移', '', at <= 0],
      ['down', '下移', '', at === -1 || at >= group.length - 1],
      ['archive', entry.status === 'live' ? '归档' : '恢复展示', '', false],
      ['delete', '删除', 'danger', false],
    ]) {
      const button = actionButton(label, className);
      button.disabled = !nowLoaded || disabled;
      button.dataset.act = act;
      if (act === 'delete') button.ariaExpanded = 'false';
      button.addEventListener('click', () => {
        if (busy || button.disabled) return;
        if (act === 'delete') nowConfirmDelete(entry, actions, button);
        else void nowAct(entry, act);
      });
      actions.append(button);
    }
    row.append(index, content, actions);
    return row;
  }

  function nowRender() {
    nowConfirmClose?.();
    nowList.replaceChildren(...nowEntries.map(nowRow));
    if (nowEmpty) nowEmpty.hidden = !nowLoaded || nowEntries.length > 0;
    if (nowEmpty) nowEmpty.textContent = nowStatus === 'archived' ? '暂无已归档近况' : '暂无近况';
  }

  // 列表重画以后，把焦点还给同一条的同一个动作
  function nowFocus(entryId, act) {
    const row = nowList.querySelector('[data-id="' + entryId + '"]');
    const button = row?.querySelector('button[data-act="' + act + '"]');
    (button && !button.disabled ? button : nowNew)?.focus({ preventScroll: true });
  }

  function nowDraftChanged() {
    if (nowDraftError) showError('');
    nowCount.textContent = nowText.value.trim().length + ' / 200';
    for (const field of [nowCat, nowTags, nowText, nowLink, nowLabel, nowPin]) field.removeAttribute('aria-invalid');
  }

  function nowFill(entry) {
    nowEditing = entry ? entry.id : null;
    nowEditorTitle.textContent = entry ? '编辑近况' : '新建近况';
    nowEditorSub.hidden = !entry;
    nowEditorSub.textContent = entry ? nowSubtitle(entry) : '';
    nowCat.value = entry ? entry.category : 'Making';
    nowTags.value = entry ? entry.tags.join(', ') : '';
    nowText.value = entry ? entry.text : '';
    nowLink.value = entry?.linkUrl ?? '';
    nowLabel.value = entry?.linkLabel ?? '';
    nowPin.checked = !!entry?.pinned;
    nowDraftChanged();
    nowRender();
  }

  async function nowFetch(nextStatus) {
    nowLoaded = false;
    if (nowEmpty) nowEmpty.hidden = true;
    if (nextStatus !== nowStatus) {
      nowStatus = nextStatus;
      nowFilters.forEach((filter) => filter.ariaPressed = String(filter.dataset.status === nowStatus));
      nowEntries = [];
      nowRender();
    } else {
      for (const button of nowList.querySelectorAll('button')) button.disabled = true;
    }
    const data = await adminFetch(nowApi + '?' + new URLSearchParams({ status: nextStatus }));
    nowEntries = Array.isArray(data?.entries) ? data.entries : [];
    nowLoaded = true;
    nowRender();
  }

  function nowReload(nextStatus, label = '重试') {
    return { label, run: () => void loadNow(nextStatus) };
  }

  function loadNow(nextStatus = nowStatus) {
    return run(() => {
      if (nextStatus !== nowStatus) nowSetStatus('');
      return nowFetch(nextStatus);
    }, (error) => {
      if (error.recoverable) showError(error.message, nowReload(nextStatus));
    });
  }

  function nowWrite(write, onSaved, { refreshStatus = nowStatus, retryWrite, fromEditor = false } = {}) {
    let saved = false;
    return run(async () => {
      nowSetStatus('');
      const data = await write();
      saved = true;
      onSaved(data);
      await nowFetch(refreshStatus);
    }, (error) => {
      if (error.recoverable) {
        if (saved) showError(error.message, nowReload(refreshStatus));
        else if (retryWrite) showError(error.message, { label: '重试', run: retryWrite });
        else showError(error.message, nowReload(refreshStatus, '刷新列表'));
      }
      nowDraftError = fromEditor && !saved;
    });
  }

  async function nowPatch(entry, body, message, act) {
    const changed = await nowWrite(() => adminFetch(nowApi + '/' + entry.id, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), (data) => {
      nowSetStatus(message);
      // 列表里的 Pin/Unpin 命中正在编辑的同一条时，只同步置顶勾选和副标题时间，
      // 绝不用 nowFill 覆盖表单里尚未保存的正文、标签、分类和链接。
      if (nowEditing === entry.id && act === 'pin') {
        nowPin.checked = typeof data?.entry?.pinned === 'boolean' ? data.entry.pinned : Boolean(body.pinned);
        if (data?.entry?.updatedAt) {
          nowEditorSub.textContent = nowSubtitle(data.entry);
        }
      }
    }, { retryWrite: () => void nowPatch(entry, body, message, act) });
    if (changed) nowFocus(entry.id, act);
  }

  async function nowMove(entry, act) {
    const group = nowEntries.filter((item) => item.pinned === entry.pinned);
    const at = group.findIndex((item) => item.id === entry.id);
    const neighbour = group[act === 'up' ? at - 1 : at + 1];
    if (at === -1 || !neighbour) return;
    const order = nowEntries.map((item) => item.id);
    const from = order.indexOf(entry.id);
    const target = order.indexOf(neighbour.id);
    order[from] = neighbour.id;
    order[target] = entry.id;
    const changed = await nowWrite(() => adminFetch(nowApi + '/reorder', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nowStatus, ids: order }),
    }), () => {
      nowSetStatus(act === 'up' ? '已上移并保存。' : '已下移并保存。');
    });
    if (changed) nowFocus(entry.id, act);
  }

  async function nowAct(entry, act) {
    if (act === 'edit') {
      nowFill(entry);
      nowSetStatus('');
      nowText.focus();
      return;
    }
    if (act === 'pin') {
      await nowPatch(entry, { pinned: !entry.pinned }, entry.pinned ? '已取消置顶并保存。' : '已置顶并保存。', 'pin');
      return;
    }
    if (act === 'archive') {
      const next = entry.status === 'live' ? 'archived' : 'live';
      await nowPatch(entry, { status: next }, next === 'live' ? '已恢复展示并保存。' : '已归档并保存。', 'archive');
      return;
    }
    await nowMove(entry, act);
  }

  function nowConfirmDelete(entry, actions, opener) {
    nowConfirmClose?.();
    const panel = document.createElement('div');
    panel.className = 'confirmation';
    const prompt = textElement('p', '确定永久删除近况 #' + entry.id + ' 吗？此操作无法撤销。');
    prompt.id = 'now-delete-prompt';
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-labelledby', prompt.id);
    const choices = document.createElement('div');
    choices.className = 'actions';
    const cancel = actionButton('取消', 'outline');
    const confirmButton = actionButton('永久删除', 'confirm');
    choices.append(cancel, confirmButton);
    panel.append(prompt, choices);
    actions.append(panel);
    opener.setAttribute('aria-expanded', 'true');
    nowConfirmClose = () => {
      panel.remove();
      opener.setAttribute('aria-expanded', 'false');
      nowConfirmClose = undefined;
    };
    const dismiss = () => { nowConfirmClose?.(); opener.focus(); };
    cancel.addEventListener('click', dismiss);
    panel.addEventListener('keydown', (event) => { if (event.key === 'Escape') dismiss(); });
    confirmButton.addEventListener('click', () => void nowDelete(entry));
    cancel.focus();
  }

  async function nowDelete(entry) {
    const changed = await nowWrite(() => adminFetch(nowApi + '/' + entry.id, { method: 'DELETE' }), () => {
      nowSetStatus('已删除 #' + entry.id + ' · 已保存。');
      nowConfirmClose?.();
      if (nowEditing === entry.id) nowFill(null);
    });
    if (changed) nowNew.focus({ preventScroll: true });
  }

  function nowFail(message, field) {
    nowSetStatus('');
    showError(message);
    nowDraftError = true;
    if (!field) return;
    field.setAttribute('aria-invalid', 'true');
    field.focus();
  }

  async function nowSave() {
    if (busy) return;
    const text = nowText.value.trim();
    if (!text) return nowFail('请先填写近况正文。', nowText);
    if (text.length > 200) return nowFail('近况正文不能超过 200 个字符。', nowText);
    const tags = nowParseTags(nowTags.value);
    if (tags.length > 5) return nowFail('标签最多填写 5 个。', nowTags);
    if (tags.some((tag) => tag.length > 24)) return nowFail('每个标签不能超过 24 个字符。', nowTags);
    const linkUrl = nowLink.value.trim();
    if (linkUrl && !nowSafeLink(linkUrl)) {
      return nowFail('链接须为 http(s) 地址或以单个斜杠开头的站内路径。', nowLink);
    }
    const linkLabel = nowLabel.value.trim();
    if (linkLabel.length > 40) return nowFail('链接文字不能超过 40 个字符。', nowLabel);
    const body = {
      category: nowCat.value,
      tags,
      text,
      pinned: nowPin.checked,
      linkUrl: linkUrl || null,
      linkLabel: linkLabel || null,
    };
    const editing = nowEditing;
    const retrySave = () => {
      if (retry?.onclick === retrySave) void nowSave();
    };
    await nowWrite(() => adminFetch(editing === null ? nowApi : nowApi + '/' + editing, {
      method: editing === null ? 'POST' : 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }), (data) => {
      if (editing === null) {
        nowSetStatus('已保存 #' + (data?.entry?.id ?? '新条目') + '。');
        nowFill(null);
      } else {
        nowSetStatus('已保存 #' + editing + '。');
        nowEditorSub.textContent = nowSubtitle(data.entry);
      }
    }, { refreshStatus: editing === null ? 'live' : nowStatus, retryWrite: retrySave, fromEditor: true });
  }

  nowForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void nowSave();
  });
  nowForm.addEventListener('input', nowDraftChanged);
  nowForm.addEventListener('change', nowDraftChanged);
  nowNew.addEventListener('click', () => {
    nowFill(null);
    nowSetStatus('');
    nowText.focus();
  });
  nowCancel.addEventListener('click', () => {
    nowFill(null);
    nowSetStatus('已取消编辑。');
    nowNew.focus();
  });
  nowFilters.forEach((filter) => filter.addEventListener('click', () => {
    if (!nowLoaded || filter.dataset.status !== nowStatus) void loadNow(filter.dataset.status);
  }));
  viewButtons.forEach((button) => button.addEventListener('click', () => {
    const next = button.dataset.view;
    if (busy || next === nowView) return;
    applyView(next);
    if (next === 'now') void loadNow(nowStatus);
    else if (!list.children.length) void load(status);
  }));

  nowFill(null);
  nowRoot.append(nowControls);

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
    openWorkspace();
    void run(() => fetchPage(status, false), (error) => {
      if (error.recoverable) showError(error.message, { label: '重试', run: () => load() });
    });
  }
`;

export function renderAdminPage(localMode: boolean): Response {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>管理后台 · Haoo Blog</title>
  <style nonce="${nonce}">${styles}</style>
</head>
<body>
  <main class="shell">
    <header class="mast">
      <span class="brand"><span class="mark" aria-hidden="true">H</span>Haoo Blog</span>
      <span class="mono mast-time">Asia/Shanghai · UTC+8</span>
      <span class="mono mast-label">管理后台</span>
    </header>
    <nav class="views" id="views" aria-label="管理视图" hidden>
      <button type="button" class="view" data-view="comments" aria-pressed="true">评论审核</button>
      <button type="button" class="view" data-view="now" aria-pressed="false">最近在忙</button>
    </nav>
    <header class="hero"><h1>评论审核</h1></header>
    <div class="work">
      <section class="workspace" aria-label="管理工作区">
        <div class="feedback">
          <p id="error" role="alert"></p>
          <p id="notice" role="status"></p>
          <button type="button" class="outline" id="retry" hidden>重试</button>
        </div>
        ${localMode ? `<form id="token-form">
          <fieldset class="login">
            <h2>本地管理员登录</h2><p>输入本地 Worker 管理令牌以进入后台。</p>
            <label for="token">管理令牌（LOCAL_ADMIN_TOKEN）</label>
            <input id="token" type="password" autocomplete="off" required>
            <button type="submit" class="primary">登录后台</button>
          </fieldset>
        </form>` : ''}
        <div id="review"></div>
        <div id="now" hidden></div>
      </section>
    </div>
  </main>
  ${reviewTemplate}
  ${nowTemplate}
  <script nonce="${nonce}">${script}</script>
</body>
</html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `${ADMIN_CSP}; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'`,
    },
  });
}
