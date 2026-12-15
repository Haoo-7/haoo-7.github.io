import { $, $$, lang } from './core';
import { subscription } from '../i18n/subscribe';
import { subscriptionAvailable } from './subscription-status';

const base = String(import.meta.env.PUBLIC_API_BASE ?? '')
  .trim()
  .replace(/\/$/, '');
const sitekey = String(import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? '').trim();
const t = subscription[lang];
type Action = 'confirm' | 'unsubscribe';
type Result = { success: true; data: { devToken?: string } } | { success: false; error: { code: string; recoverable: boolean } };

async function post(action: Action | 'request', body: object): Promise<Result> {
  try {
    const response = await fetch(base + '/api/subscriptions/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const result = await response.json();
    if (response.ok && result?.success === true && result.data) return result;
    if (result?.success === false && result.error?.code) return result;
  } catch {}
  return { success: false, error: { code: 'NETWORK', recoverable: true } };
}

const errors: Record<string, string> = {
  NETWORK: t.network,
  RATE_LIMITED: t.limited,
  EMAIL_UNAVAILABLE: t.unavailable,
  TURNSTILE_REQUIRED: t.verifyFailed,
  TURNSTILE_FAILED: t.verifyFailed,
  VALIDATION_ERROR: t.invalid,
};

// Email scanners can open links. Only a deliberate click changes the subscription.
function manage(action: Action, token: string) {
  const panel = $('[data-manage]')!;
  const heading = $('h1', panel)!;
  const status = $('#manage-status')!;
  const button = $<HTMLButtonElement>('#manage-action')!;
  const confirm = action === 'confirm';
  const invalid = confirm ? t.expired : t.outdated;
  $('.letter-stage')!.hidden = true;
  panel.hidden = false;
  heading.textContent = confirm ? 'Confirm subscription' : 'Unsubscribe';
  button.textContent = confirm ? 'Confirm' : 'Unsubscribe';
  status.textContent = !base ? t.unavailable : token ? t[action] : invalid;
  button.disabled = false;
  button.hidden = !base || !token;
  heading.focus({ preventScroll: true });

  // Preserve an unused link when switching languages. Do not store it between visits.
  const switches = $$<HTMLAnchorElement>('.lang-switch a:not([aria-current])');
  for (const a of switches) a.hash = new URLSearchParams({ [action]: token }).toString();
  button.onclick = async () => {
    if (button.disabled || button.hidden) return;
    button.disabled = true;
    status.textContent = t.pending;
    const result = await post(action, { token });
    if (!result.success && !['CODE_INVALID', 'VALIDATION_ERROR'].includes(result.error.code)) {
      status.textContent = errors[result.error.code] ?? t.retry;
      button.disabled = !result.error.recoverable;
      return;
    }
    for (const a of switches) a.hash = '';
    button.hidden = true;
    heading.textContent = !result.success ? 'Invalid link' : confirm ? 'Subscribed.' : 'Unsubscribed.';
    status.textContent = !result.success ? invalid : confirm ? t.confirmed : t.removed;
    heading.focus({ preventScroll: true });
  };
}

type Turnstile = {
  render: (el: HTMLElement, options: object) => string;
  remove: (id: string) => void;
};

// Mount a fresh challenge for each attempt so no used or expired token can be retried.
async function challenge() {
  const host = $('#subscription-check')!;
  const client = window as Window & { turnstile?: Turnstile };
  if (!client.turnstile) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      const timer = setTimeout(() => {
        script.remove();
        reject();
      }, 15000);
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = () => {
        clearTimeout(timer);
        resolve();
      };
      script.onerror = () => {
        clearTimeout(timer);
        script.remove();
        reject();
      };
      document.head.append(script);
    });
  }
  const widget = client.turnstile!;
  let id: string | undefined;
  let timer: number | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      timer = window.setTimeout(reject, 120000);
      id = widget.render(host, {
        sitekey,
        appearance: 'interaction-only',
        size: innerWidth < 350 ? 'compact' : 'normal',
        language: lang === 'zh' ? 'zh-cn' : 'en',
        callback: resolve,
        'before-interactive-callback': () => host.scrollIntoView({ block: 'nearest' }),
        'error-callback': () => {
          reject();
          return true;
        },
        'timeout-callback': reject,
        'expired-callback': reject,
      });
    });
  } finally {
    clearTimeout(timer);
    if (id !== undefined) widget.remove(id);
    host.replaceChildren();
  }
}

function subscribe() {
  const form = $<HTMLFormElement>('.envelope')!;
  const input = $<HTMLInputElement>('#email')!;
  const send = $<HTMLButtonElement>('.envelope .letter-send')!;
  const hint = $('#hint')!;
  const feedback = (message: string, error = false) => {
    hint.textContent = message;
    hint.classList.toggle('error', error);
  };
  let available = false;
  subscriptionAvailable().then(enabled => {
    available = enabled;
    send.disabled = input.disabled = !enabled;
    if (!enabled) feedback(t.unavailable, true);
  });
  input.oninput = () => {
    feedback(t.hint);
    input.removeAttribute('aria-invalid');
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    if (!input.validity.valid || !input.value.split('@')[1]?.includes('.')) {
      feedback(input.value ? t.invalid : t.empty, true);
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    input.blur();
    input.readOnly = send.disabled = true;
    send.setAttribute('aria-busy', 'true');
    try {
      let turnstileToken: string | undefined;
      if (sitekey) {
        feedback(t.verify);
        try {
          turnstileToken = await challenge();
        } catch {
          feedback(t.verifyFailed, true);
          return;
        }
      }
      feedback(t.working);
      const result = await post('request', { email: input.value, lang, turnstileToken });
      if (!result.success) {
        available = result.error.recoverable;
        feedback(errors[result.error.code] ?? t.retry, true);
        return;
      }

      feedback(t.hint);
      const devToken = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
        ? result.data.devToken
        : undefined;
      const local = $('#dev-confirm')!;
      local.hidden = !devToken;
      $('#inbox')!.textContent = devToken ? t.local : t.inbox;
      if (devToken) local.onclick = () => {
        if ($('[data-manage]')) manage('confirm', devToken);
        else location.href = (lang === 'zh' ? '/zh' : '') + '/subscribe/#confirm=' + encodeURIComponent(devToken);
      };
      const receipt = $('.receipt')!;
      try {
        const { fly, reset } = await import('./subscribe-flight.js');
        $('#reset')!.onclick = () => {
          reset();
          input.focus({ preventScroll: true });
          input.select();
        };
        await fly();
      } catch {
        // Keep the confirmation instructions usable if the optional canvas code fails.
        form.hidden = true;
        receipt.hidden = receipt.inert = false;
        $('h2', receipt)!.textContent = 'Off it goes.';
        $('#reset')!.onclick = () => {
          receipt.hidden = true;
          form.hidden = false;
          input.focus();
        };
      }
    } finally {
      input.readOnly = false;
      send.disabled = !available;
      send.removeAttribute('aria-busy');
    }
  };
}

function openEmailLink() {
  const params = new URLSearchParams(location.hash.slice(1));
  const action = params.has('confirm') ? 'confirm' : params.has('unsubscribe') ? 'unsubscribe' : undefined;
  if (!action) return false;
  history.replaceState(history.state, '', location.pathname + location.search);
  manage(action, params.get(action)!);
  return true;
}

const letter = $('#subscribe');
if (letter?.classList.contains('subscription-inline')) {
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    subscribe();
  }, { rootMargin: '800px' });
  observer.observe(letter);
} else if (letter) {
  if (!openEmailLink()) subscribe();
  window.addEventListener('hashchange', openEmailLink);
}
