// 本地验收：开独立 Chrome，按脚本执行页面里的 JS 并截图
// 用法：node probe.mjs <url> <out.png|-> <w>x<h> '<js 表达式，可 await>' ...
import { writeFileSync } from 'node:fs';
import { createChrome } from '/Users/haoo/.claude/skills/oil-ui-pro/scripts/chrome.mjs';

const [url, out, size = '1280x900', ...exprs] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const c = createChrome({ prefix: 'notes-probe-' });
const wsUrl = await c.launch();
const browser = new WebSocket(wsUrl);
await new Promise((r) => (browser.onopen = r));
let id = 0;
const pending = new Map();
const send = (ws, method, params = {}, sessionId) => new Promise((ok, no) => {
  const i = ++id;
  pending.set(i, { ok, no });
  ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
});
browser.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.no(new Error(d.error.message)) : p.ok(d.result); }
};
const { targetId } = await send(browser, 'Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send(browser, 'Target.attachToTarget', { targetId, flatten: true });
const s = (m, p) => send(browser, m, p, sessionId);
await s('Page.enable');
await s('Runtime.enable');
await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
await s('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 1500));
await s('Runtime.evaluate', { expression: "sessionStorage.setItem('haoo-seen','1')" });
await s('Page.navigate', { url });
await new Promise((r) => setTimeout(r, 1500));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const e of exprs) {
  if (/^wait \d+$/.test(e)) { await sleep(Number(e.slice(5))); continue; }
  if (/^key /.test(e)) { const key = e.slice(4); await s('Input.dispatchKeyEvent', { type: 'keyDown', key }); await s('Input.dispatchKeyEvent', { type: 'keyUp', key }); continue; }
  if (/^shot /.test(e)) { const r = await s('Page.captureScreenshot', { format: 'png' }); writeFileSync(e.slice(5), Buffer.from(r.data, 'base64')); console.log('shot', e.slice(5)); continue; }
  const r = await s('Runtime.evaluate', { expression: `(async () => { ${e} })()`, awaitPromise: true, returnByValue: true });
  console.log('>', r.exceptionDetails ? 'ERR ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text) : JSON.stringify(r.result.value));
}
if (out && out !== '-') {
  const r = await s('Page.captureScreenshot', { format: 'png' });
  writeFileSync(out, Buffer.from(r.data, 'base64'));
}
await c.stop(browser);
process.exit(0);
