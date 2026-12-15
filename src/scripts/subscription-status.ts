const api = String(import.meta.env.PUBLIC_API_BASE ?? '').trim().replace(/\/$/, '');
let request: Promise<boolean> | undefined;

export function subscriptionAvailable(): Promise<boolean> {
  if (!api) return Promise.resolve(false);
  return request ??= fetch(api + '/api/subscriptions/status', { signal: AbortSignal.timeout(8000) })
    .then(async response => {
      if (!response.ok) return false;
      const result = await response.json();
      return result.success === true && result.data?.enabled === true;
    })
    .catch(() => false);
}
