import { writeFileSync } from 'node:fs';

const css = `
  @font-face { font-family: "Lit"; src: url("assets/literata.woff2") format("woff2"); font-weight: 300 800; font-display: block; }
  @font-face { font-family: "Lit"; src: url("assets/literata-italic.woff2") format("woff2"); font-style: italic; font-weight: 300 800; font-display: block; }
  @font-face { font-family: "Sans"; src: url("assets/instrument-sans.woff2") format("woff2"); font-weight: 400 700; font-display: swap; }
  @font-face { font-family: "Mono"; src: url("assets/plex-mono-400.woff2") format("woff2"); font-weight: 400; font-display: swap; }
  @font-face { font-family: "Mono"; src: url("assets/plex-mono-500.woff2") format("woff2"); font-weight: 500; font-display: swap; }
  :root { --paper:#EFEEEA; --ink:#121212; --ink-2:#5E5E5A; --rule:#C9C8C3; --blue:#2E6FA8; --surface:#DCDBD6; --page:min(100vw,1440px); --x:clamp(20px,5.56vw,80px); --serif:"Lit","Songti SC","Noto Serif CJK SC",Georgia,serif; --serif-read:"Lit","Songti SC","Noto Serif CJK SC",Georgia,serif; --sans:"Sans","PingFang SC",system-ui,sans-serif; --mono:"Mono",ui-monospace,monospace; --ease:cubic-bezier(.16,1,.3,1); }
  * { box-sizing:border-box; margin:0; padding:0; }
  html { background:var(--paper); }
  body { background:var(--paper); color:var(--ink); font-family:var(--serif); -webkit-font-smoothing:antialiased; overflow-x:clip; }
  a { color:inherit; text-decoration:none; }
  button { font:inherit; color:inherit; background:none; border:0; cursor:pointer; }
  :focus-visible { outline:2px solid var(--blue); outline-offset:4px; }
  img { display:block; max-width:100%; }
  .mono { font-family:var(--mono); font-size:13px; letter-spacing:.04em; text-transform:uppercase; }

  .bar { position:fixed; z-index:20; inset:0 0 auto; background:rgba(239,238,234,.9); backdrop-filter:blur(10px); -webkit-backdrop-filter:blur(10px); box-shadow:0 1px 0 var(--rule); }
  .bar-in { width:var(--page); margin:0 auto; height:96px; padding:0 var(--x); display:grid; grid-template-columns:1fr auto 1fr; align-items:center; }
  .brand { font-family:var(--serif); font-size:22px; font-weight:600; letter-spacing:-.01em; text-transform:none; justify-self:start; }
  .nav { display:flex; gap:34px; }
  .nav a { padding-bottom:2px; border-bottom:1px solid transparent; transition:border-color .2s; }
  .nav a:hover, .nav a[aria-current] { border-bottom-color:var(--ink); }
  .bar-r { justify-self:end; display:flex; align-items:center; gap:22px; }
  .lang-switch { display:flex; align-items:baseline; gap:6px; white-space:nowrap; }
  .lang-switch a { border-bottom:1px solid transparent; padding-bottom:2px; }
  .lang-switch a:hover, .lang-switch a[aria-current] { border-bottom-color:var(--ink); }
  .clock { color:var(--ink-2); display:flex; gap:10px; align-items:center; white-space:nowrap; }
  .clock b { color:var(--ink); font-weight:500; font-variant-numeric:tabular-nums; }
  .dot { width:7px; height:7px; border-radius:50%; background:var(--ink); animation:blink 2s steps(1) infinite; }
  @keyframes blink { 50% { opacity:.15; } }

  /* 00 current key */
  .sponsor-key { display:inline-flex; align-items:center; gap:7px; padding:7px 9px 6px; border:1px solid var(--ink); font-size:11px; letter-spacing:.07em; line-height:1; transition:background-color .18s steps(2), color .18s steps(2); }
  .sponsor-key .mark { font-family:var(--serif); font-size:13px; line-height:1; letter-spacing:0; }
  .sponsor-key:hover, .sponsor-key[aria-current] { background:var(--ink); color:var(--paper); }

  /* 01 top text link, at the far right after the clock */
  .sponsor-text { display:inline-flex; align-items:baseline; gap:6px; color:var(--ink-2); font-size:11px; letter-spacing:.07em; line-height:1; border-bottom:1px solid transparent; padding-bottom:2px; }
  .sponsor-text .mark { display:none; font-family:var(--serif); font-size:13px; line-height:1; letter-spacing:0; }
  .sponsor-text:hover, .sponsor-text:focus-visible { color:var(--ink); border-bottom-color:var(--ink); }

  /* 02 right edge bookmark */
  .edge-tab { position:fixed; z-index:15; right:0; top:50%; transform:translateY(-50%); width:26px; height:104px; display:flex; align-items:center; justify-content:center; writing-mode:vertical-rl; text-orientation:mixed; background:var(--paper); border:1px solid var(--rule); border-right:0; font-family:var(--mono); font-size:10px; letter-spacing:.14em; text-transform:uppercase; color:var(--ink-2); transition:transform .2s var(--ease), background-color .2s, color .2s, border-color .2s; }
  .edge-tab:hover, .edge-tab:focus-visible { transform:translateY(-50%) translateX(-4px); background:var(--ink); color:var(--paper); border-color:var(--ink); }

  /* 03 bottom right corner */
  .corner-tab { position:fixed; z-index:15; right:24px; bottom:132px; width:30px; height:30px; display:grid; place-items:center; background:var(--paper); border:1px solid var(--rule); font-family:var(--serif); font-size:15px; line-height:1; color:var(--ink-2); transition:background-color .18s steps(2), color .18s steps(2), border-color .18s; }
  .corner-tab:hover, .corner-tab:focus-visible { background:var(--ink); color:var(--paper); border-color:var(--ink); }

  /* 04 footer link */
  .foot-sponsor { color:var(--ink-2); border-bottom:1px solid transparent; padding-bottom:2px; }
  .foot-sponsor:hover, .foot-sponsor:focus-visible { color:var(--ink); border-bottom-color:var(--ink); }

  .post { display:grid; grid-template-columns:240px minmax(0,720px) minmax(0,1fr); column-gap:80px; padding:140px var(--x) 0; }
  .back { grid-column:1; grid-row:1; align-self:start; padding-top:6px; color:var(--ink-2); justify-self:start; border-bottom:1px solid transparent; }
  .back:hover { color:var(--ink); border-bottom-color:var(--ink); }
  .post-head { grid-column:2 / 4; grid-row:1; max-width:960px; }
  .post-head .kick { display:flex; flex-wrap:wrap; gap:8px 22px; color:var(--ink-2); }
  .post-head .kick b { color:var(--ink); font-weight:500; }
  .post-title { margin-top:28px; font-family:var(--serif); font-weight:500; font-size:clamp(34px,3.47vw,50px); line-height:1.32; letter-spacing:0; text-wrap:balance; line-break:strict; }
  .post-en { margin-top:16px; font-style:italic; font-weight:300; font-size:clamp(20px,1.67vw,24px); line-height:1.35; color:var(--ink-2); letter-spacing:-.01em; }
  .tldr { max-width:720px; margin-top:32px; padding-top:18px; border-top:1px solid var(--rule); font-family:var(--serif-read); font-size:17px; line-height:1.75; color:var(--ink-2); }
  .tldr .mono { display:block; margin-bottom:8px; color:var(--ink); }
  .side { grid-column:1; grid-row:2; padding-top:72px; }
  .toc { position:sticky; top:110px; }
  .toc summary { list-style:none; color:var(--ink-2); padding-bottom:14px; pointer-events:none; }
  .toc summary::-webkit-details-marker { display:none; }
  .toc summary span { display:none; }
  .toc ol { list-style:none; border-top:1px solid var(--rule); }
  .toc a { display:grid; grid-template-columns:28px 1fr; gap:6px; padding:10px 0; font-family:var(--serif); font-size:15px; line-height:1.5; color:var(--ink-2); }
  .toc a .mono { font-size:11px; padding-top:3px; color:var(--ink-2); }
  .toc a:hover, .toc a[aria-current] { color:var(--ink); }
  .toc a[aria-current] .mono { color:var(--ink); }
  .toc a[aria-current] > :last-child { text-decoration:underline; text-decoration-thickness:1px; text-underline-offset:5px; }
  .prose { grid-column:2; grid-row:2; min-width:0; padding-top:72px; font-family:var(--serif-read); font-size:19px; line-height:1.95; line-break:strict; overflow-wrap:anywhere; }
  .prose p { margin:0 0 1.25em; }
  .prose p:last-child { margin-bottom:0; }

  .end { width:var(--page); margin:64px auto 0; padding:0 var(--x); }
  .end-in { border-top:1px solid var(--rule); }
  .end-line { height:120px; display:flex; justify-content:space-between; align-items:center; gap:24px; color:var(--ink-2); }
  .end-line .brand { color:var(--ink); }
  .end-line .tag { font-size:11px; letter-spacing:.02em; }
  .end-line .actions { display:flex; align-items:center; gap:24px; white-space:nowrap; }
  .end-line .actions a { font-size:11px; }
  .end-line .actions a:hover { color:var(--ink); }

  @media (max-width:900px) {
    .bar-in { height:64px; grid-template-columns:auto 1fr auto; column-gap:8px; }
    .nav { gap:14px; justify-self:end; }
    .bar-r { gap:8px; margin-left:6px; }
    .clock { display:none; }
    .post { grid-template-columns:1fr; padding-top:104px; row-gap:0; }
    .back, .post-head, .side, .prose { grid-column:1; grid-row:auto; }
    .post-head { max-width:none; }
    .post-title { font-size:30px; line-height:1.45; }
    .post-en { font-size:18px; }
    .tldr { margin-top:24px; }
    .side { padding-top:32px; }
    .toc { position:static; }
    .toc summary { display:flex; justify-content:space-between; padding:16px 0; border-block:1px solid var(--rule); color:var(--ink); pointer-events:auto; }
    .toc summary span { display:inline; }
    .prose { padding-top:36px; font-size:17px; line-height:1.9; }
    .end { margin-top:48px; }
    .end-line { height:auto; padding:28px 0 32px; flex-wrap:wrap; }
    .end-line .tag { order:3; width:100%; font-size:10px; }
    .end-line .actions { gap:16px; }
    .edge-tab, .corner-tab { display:none; }
  }
  @media (prefers-reduced-motion: reduce) { .dot { animation:none; } .edge-tab { transition:none; } }
`;

const article = `
  <main class="post" id="main">
    <a class="back mono" href="#">← All writing</a>
    <header class="post-head">
      <p class="kick mono"><b>Essay</b><time datetime="2026-10-30">2026-10-30</time><span>8 min read</span><span>In Chinese</span></p>
      <h1 class="post-title">脚注为什么值得写</h1>
      <p class="post-en">What a footnote is for</p>
      <p class="tldr"><span class="mono">TL;DR</span>一条脚注把一句话接回它的来处。</p>
    </header>

    <aside class="side">
      <details class="toc" open>
        <summary class="mono">Contents <span aria-hidden="true">+</span></summary>
        <nav aria-label="Contents">
          <ol>
            <li><a href="#a" aria-current="true"><span class="mono">01</span><span>来处</span></a></li>
            <li><a href="#b"><span class="mono">02</span><span>一条注</span></a></li>
            <li><a href="#c"><span class="mono">03</span><span>读者</span></a></li>
          </ol>
        </nav>
      </details>
    </aside>

    <div class="prose" id="prose">
      <p>写历史的人，习惯把每一句话接回它的来处。页下注不是装饰，它让读者知道这句话是谁说的、在哪一页、凭什么。</p>
      <p>做这个网站也是一样。项目、评测、随笔，能交代来源的地方都交代。</p>
      <p>所以这一页把赞助写成一条来源：不是向你收费，而是问你要不要成为它的一部分。</p>
    </div>
  </main>

  <footer class="end">
    <div class="end-in">
      <div class="end-line mono">
        <a class="brand" href="#">Haoo</a>
        <span class="tag">Life, Tech &amp; History · Built by hand in Guangzhou · 2026</span>
        <span class="actions">__FOOTER__<a href="#top">Back to top ↑</a></span>
      </div>
    </div>
  </footer>
`;

const clock = `
  <script>
    (function () {
      var f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false });
      function tick() { document.querySelectorAll('[data-time]').forEach(function (el) { el.textContent = f.format(new Date()); }); }
      tick();
      setInterval(tick, 30000);
    })();
  </script>
`;

const bar = (before, after) => `
  <header class="bar mono">
    <div class="bar-in">
      <a class="brand" href="#" aria-label="Haoo, home">Haoo</a>
      <nav class="nav" aria-label="Main">
        <a href="#">Work</a><a href="#">Writing</a><a href="#" aria-current="page">About</a>
      </nav>
      <div class="bar-r">
        ${before}
        <div class="lang-switch" lang="en"><a href="#">EN</a><span aria-hidden="true">/</span><a href="#">中</a></div>
        <div class="clock" aria-label="Local time in Guangzhou"><i class="dot" aria-hidden="true"></i>Guangzhou <b data-time>09:26</b> UTC+8</div>
        ${after}
      </div>
    </div>
  </header>
`;

const key = `<a class="sponsor-key" href="#" aria-label="Sponsor this blog"><span class="mark" aria-hidden="true">¥</span><span>Sponsor</span></a>`;
const text = `<a class="sponsor-text" href="#" aria-label="Sponsor this blog"><span class="mark" aria-hidden="true">¥</span><span>Sponsor</span></a>`;
const edge = `<a class="edge-tab" href="#" aria-label="Sponsor this blog"><span>Sponsor</span></a>`;
const corner = `<a class="corner-tab" href="#" aria-label="Sponsor this blog"><span aria-hidden="true">¥</span></a>`;
const foot = `<a class="foot-sponsor" href="#">Sponsor</a>`;

const variants = [
  { file: '00-current.html', title: 'Current key — Article', before: key, after: '', fixed: '', footer: '', heading: '00 current' },
  { file: '01-top-text.html', title: 'Top text link — Article', before: '', after: text, fixed: '', footer: '', heading: '01 top text' },
  { file: '02-edge-tab.html', title: 'Edge tab — Article', before: '', after: '', fixed: edge, footer: '', heading: '02 edge tab' },
  { file: '03-corner-tab.html', title: 'Corner tab — Article', before: '', after: '', fixed: corner, footer: '', heading: '03 corner tab' },
  { file: '04-footer-link.html', title: 'Footer link — Article', before: '', after: '', fixed: '', footer: foot, heading: '04 footer link' },
];

for (const v of variants) {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${v.title}</title>
<style>${css}</style>
</head>
<body id="top">
  ${bar(v.before, v.after)}
  ${article.replace('__FOOTER__', v.footer)}
  ${v.fixed}
  ${clock}
</body>
</html>`;
  writeFileSync(new URL('./' + v.file, import.meta.url), html);
  console.log('wrote', v.file);
}
