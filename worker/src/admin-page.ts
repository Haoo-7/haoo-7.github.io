export const ADMIN_CSP = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

const styles = `
  :root { color-scheme: light dark; font: 100%/1.5 system-ui, sans-serif; }
  body { max-width: 52rem; margin: 2.5rem auto; padding: 0 1rem; }
  h1 { margin: 0 0 1rem; }
  fieldset { border: 0; margin: 0; padding: 0; min-inline-size: 0; }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
  button, select, input { font: inherit; padding: .25rem .5rem; }
  input { max-inline-size: 100%; box-sizing: border-box; }
  button { cursor: pointer; }
  button:disabled { cursor: default; }
  :focus-visible { outline: 2px solid #2670be; outline-offset: 2px; }
  #comments { padding: 0; list-style: none; }
  #comments li { border-block-start: 1px solid GrayText; margin: 0; padding: 1rem 0; }
  #comments p { margin: .5rem 0; overflow-wrap: anywhere; white-space: pre-wrap; }
  #comments header { display: flex; flex-wrap: wrap; gap: .25rem 1rem; overflow-wrap: anywhere; }
  #error { color: #b22b29; }
  @media (prefers-color-scheme: dark) { #error { color: #ffa49f; } }
`;

const reviewTemplate = `
  <template id="review-template">
    <fieldset id="review-controls" aria-label="审核操作">
      <div class="controls">
        <label for="status">状态</label>
        <select id="status">
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <button type="button" id="refresh">Refresh</button>
      </div>
      <ul id="comments" aria-label="评论"></ul>
      <button type="button" id="more" hidden>Load more</button>
    </fieldset>
  </template>`;

const script = String.raw`
  const tokenForm = document.querySelector('#token-form');
  const tokenInput = document.querySelector('#token');
  const review = document.querySelector('#review');
  const notice = document.querySelector('#notice');
  const errorMessage = document.querySelector('#error');
  const dashboard = document.querySelector('#review-template').content.cloneNode(true);
  const controls = dashboard.querySelector('#review-controls');
  const statusFilter = dashboard.querySelector('#status');
  const list = dashboard.querySelector('#comments');
  const refresh = dashboard.querySelector('#refresh');
  const more = dashboard.querySelector('#more');
  const tokenKey = 'haoo-admin-local-token';
  const apiPath = '/api/admin/comments';
  let localToken = '';
  let nextCursor = null;
  let busy = false;

  async function request(path, options = {}) {
    const headers = new Headers(options.headers);
    if (localToken) headers.set('Authorization', 'Bearer ' + localToken);
    const response = await fetch(path, {
      ...options, headers, mode: 'same-origin', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
      const error = new Error(result?.error?.message || '请求失败，请重试。');
      error.status = response.status;
      throw error;
    }
    return result.data;
  }

  function setBusy(value) {
    busy = value;
    controls.disabled = value;
    if (tokenForm) tokenForm.querySelector('fieldset').disabled = value;
  }

  async function run(operation) {
    if (busy) return;
    errorMessage.textContent = '';
    notice.textContent = '';
    setBusy(true);
    try {
      await operation();
    } catch (error) {
      if (tokenForm && error.status === 401) {
        localToken = '';
        sessionStorage.removeItem(tokenKey);
        tokenInput.value = '';
        controls.remove();
        tokenForm.hidden = false;
      }
      errorMessage.textContent = error.message || '请求失败，请重试。';
    } finally {
      setBusy(false);
    }
  }

  function textElement(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  function commentRow(comment) {
    const row = document.createElement('li');
    const details = document.createElement('header');
    const time = textElement('time', comment.createdAt);
    time.dateTime = comment.createdAt;
    details.append(textElement('strong', '#' + comment.id), textElement('span', comment.slug),
      textElement('span', comment.displayName), time);
    const actions = document.createElement('div');
    actions.className = 'controls';
    for (const [action, label, targetStatus] of [
      ['approve', 'Approve', 'approved'], ['reject', 'Reject', 'rejected'], ['delete', 'Delete', null],
    ]) {
      const button = textElement('button', label);
      button.type = 'button';
      button.disabled = comment.status === targetStatus;
      button.addEventListener('click', () => {
        if (action === 'delete' && !confirm('确定永久删除评论 #' + comment.id + '？')) return;
        void run(async () => {
          await request(apiPath + '/' + encodeURIComponent(comment.id), {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, expectedStatus: comment.status }),
          });
          row.remove();
          notice.textContent = list.children.length ? '已更新评论 #' + comment.id + '。' : '当前列表没有评论。';
        });
      });
      actions.append(button);
    }
    row.append(details, textElement('p', comment.content), actions);
    return row;
  }

  async function load(append = false) {
    const query = new URLSearchParams({ status: statusFilter.value });
    if (append) query.set('cursor', nextCursor);
    else {
      list.replaceChildren();
      nextCursor = null;
      more.hidden = true;
    }
    const { comments, nextCursor: cursor } = await request(apiPath + '?' + query);
    list.append(...comments.map(commentRow));
    nextCursor = cursor;
    more.hidden = nextCursor === null;
    if (!list.children.length) notice.textContent = '当前列表没有评论。';
  }

  function openLocalReview(token) {
    void run(async () => {
      localToken = token;
      statusFilter.value = 'pending';
      await load();
      sessionStorage.setItem(tokenKey, localToken);
      tokenInput.value = '';
      tokenForm.hidden = true;
      review.append(controls);
    }).then(() => {
      if (tokenForm.hidden) statusFilter.focus();
    });
  }

  statusFilter.addEventListener('change', () => void run(() => load()));
  refresh.addEventListener('click', () => void run(() => load()));
  more.addEventListener('click', () => void run(() => load(true)));

  if (tokenForm) {
    tokenForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const token = tokenInput.value.trim();
      if (token) openLocalReview(token);
    });
    const savedToken = sessionStorage.getItem(tokenKey);
    if (savedToken) openLocalReview(savedToken);
  } else {
    review.append(controls);
    void run(() => load());
  }
`;

export function renderAdminPage(localMode: boolean): Response {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>评论审核 · Haoo Blog</title>
  <style nonce="${nonce}">${styles}</style>
</head>
<body>
  <main>
    <h1>评论审核</h1>
    ${localMode ? `<form id="token-form">
      <fieldset class="controls">
        <label for="token">LOCAL_ADMIN_TOKEN</label>
        <input id="token" type="password" autocomplete="off" required>
        <button type="submit">进入审核</button>
      </fieldset>
    </form>` : ''}
    <p id="error" role="alert"></p>
    <p id="notice" role="status"></p>
    <div id="review"></div>
    ${reviewTemplate}
  </main>
  <script nonce="${nonce}">${script}</script>
</body>
</html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `${ADMIN_CSP}; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'`,
    },
  });
}
