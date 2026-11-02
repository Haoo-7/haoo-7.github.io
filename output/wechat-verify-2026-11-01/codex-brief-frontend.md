# Task: 文末黑猫评论接上新接口，加公众号验证

## Context
- Repo（git worktree）：`/Users/haoo/Documents/Haoo-blog/.claude/worktrees/wechat-verify`，分支 `feat/wechat-verify`。只在这个目录里工作。
- 站点是 Astro 静态站，部署在 `https://haoo-7.github.io`（英文在 `/`，中文在 `/zh/`）。评论接口是 `worker/` 里的 Cloudflare Worker，以后部署在另一个域名，和站点**不同站**，所以接口已经不用 cookie：访客 ID 走 `X-Visitor-Id` 请求头，评论会话走 `Authorization: Bearer`。
- 接口约定（方法、路径、请求头、请求体、响应）全部在 `worker/API.md`，以它为准，先读它。
- 文末的「黑猫守在文末」前端已经合进本分支，但还是旧写法（`credentials: 'include'`），而且没有挂到页面上：`src/components/Notes.astro`、`src/scripts/notes.ts`、`src/styles/notes.css`。文章页正文现在在 `src/views/Article.astro`（中英两版共用，`lang` 属性区分）。
- 文案：`src/i18n/ui.ts` 是界面文字（英文 + 中文），`src/i18n/copy-zh.ts` 是中文版网页上的句子，**由站长本人写**，文件开头有写法说明。中文版规则：标题、等宽小字、导航、按钮、标签留英文；要读的完整句子才写中文。`src/scripts/core.ts` 导出 `lang` 和 `$`、`reduce`。
- 依赖已装好。基线：`npx astro check` 0 errors，`npm run build` 成功。沙箱无网络，不要 `npm install`。浏览器验证由主会话做。

## Task

### 1. 挂到文章页
- 在 `src/views/Article.astro` 的 `<footer class="post-foot">` 里、「Also published on」之前放 `<Notes slug={post.slug} lang={lang} />`。
- 只有 `import.meta.env.PUBLIC_API_BASE` 是非空字符串时才渲染（接口没部署前线上不出现）。
- `.github/workflows/deploy.yml` 的 `npm run build` 那一步加 `env:`，`PUBLIC_API_BASE: ${{ vars.PUBLIC_API_BASE }}` 和 `PUBLIC_TURNSTILE_SITE_KEY: ${{ vars.PUBLIC_TURNSTILE_SITE_KEY }}`。没配时是空字符串，评论区不渲染。

### 2. 请求改成请求头
- 访客 ID：localStorage `haoo:visitor`，没有或不是 UUID 就用 `crypto.randomUUID()` 生成并存下；每个请求都带 `X-Visitor-Id`。
- 评论会话：localStorage `haoo:comment-session` 存 `{ token, expiresAt }`。有且没过期就带 `Authorization: Bearer <token>`。邮箱 verify 成功、公众号 status 返回 verified 时存下；评论返回 `VERIFICATION_REQUIRED`、或过期时清掉。
- 删掉 `credentials: 'include'`。`req` 要能发不带 body 的 POST（点赞、`wechat/start`）。
- 打开表单时：没有存着的会话就直接当未验证，不发请求；有会话才调 `GET /comments/verification/status` 确认。

### 3. 选择验证方式
- 第一次打开表单时调一次 `GET /comments/verification/methods`。
- 只有邮箱：保持现在的邮箱流程。只有公众号：用公众号面板代替邮箱那一栏。两个都有：在邮箱那一栏上方放一个二选一切换（Email / WeChat，等宽小字，`role="radiogroup"` 或两个 `aria-pressed` 按钮），中文页默认 WeChat，英文页默认 Email，记住上次的选择（localStorage `haoo:verify-method`）。都没有：表单里写一句评论暂时关闭，发布按钮不可用。
- 已经验证过（有有效会话）就不显示任何验证方式。

### 4. 公众号面板
- 内容：公众号二维码（`/images/stamps/wechat-qr.png`，alt 用 `ui[lang].alt.qr`）；6 位码（等宽大字，按字符串显示，保留前导零）和一个 Copy 按钮；一句说明「关注公众号，把这 6 位数发过去」；一句手机提示「在微信里长按二维码，或保存后从相册扫」；一行状态（`aria-live="polite"`）；一个「换一个码」按钮。
- 选中公众号方式且表单打开、未验证时：`POST /comments/verification/wechat/start` 拿码。把 `{ challengeId, code, expiresAt }` 记在 sessionStorage（读者去微信发完码再回来，页面可能重载，要能接着等）；没过期就复用，不重新拿。
- 轮询 `POST /comments/verification/wechat/status`：页面可见且表单打开时每 2.5 秒一次；`visibilitychange` 变回可见时立刻查一次（从微信切回来）；页面隐藏时停。到 `expiresAt` 停，状态写已过期，露出「换一个码」。
- 返回 verified：存会话、`verified = true`、面板收起只留一句已验证；如果读者之前已经按过发布（见下一条），自动把留言发出去。
- 选公众号方式、还没验证时按发布：照常检查昵称和内容；通过后不调评论接口，记下「等验证后发」，状态写「把码发给公众号，收到后会自动发出这条留言」。
- `RATE_LIMITED`、`WECHAT_UNAVAILABLE`、网络失败都要有对应提示。

### 5. 文案集中，中文留空
- 新建 `src/i18n/notes.ts`：英文全集 + 中文覆盖，导出按 `lang` 取文字的函数；中文那项为空字符串时退回英文。
- 范围：`Notes.astro` 和 `notes.ts` 里所有**要读的句子**和**读屏文字**（包括新加的公众号面板、错误提示）。等宽标签和按钮（Notes、Name、Email、Code、Note、Leave a note、Post note、Cancel、Resend、Change email、Earlier notes、Email/WeChat、Copy、Just now、Held for review…）留英文，不进中文覆盖。
- 在 `copy-zh.ts` 的 `meta` 那一节**之前**加一节 `// ── 文章页文末（黑猫和留言）──`，每个键的值都是空反引号 ``` `` ```，上方注释写这句英文原文和它出现在哪。**不要写任何中文句子**，不要改动已有的行。
- `lang` 属性要对：显示的是中文就标 `zh-CN`，退回英文的就标 `en`。

## Constraints
- 只允许修改或新建：`src/views/Article.astro`、`src/components/Notes.astro`、`src/scripts/notes.ts`、`src/styles/notes.css`、`src/i18n/notes.ts`、`src/i18n/copy-zh.ts`（只追加新的一节）、`.github/workflows/deploy.yml`（只加 env）。
- 不改猫的 SVG、爪印和猫的动画、已有样式。新面板只加最少的样式，用现有的变量和字体（墨色、细灰线、纸色、等宽字），不加新颜色，不用卡片、圆角、阴影，不加黑闪动画。主会话之后会自己调面板的视觉。
- 禁止：联网、`npm install`、新增依赖；`git commit` / 切换或新建分支；改 `worker/`。

## Acceptance
- `npx astro check` 0 errors。
- `npm run build` 成功，且 `grep -c data-notes dist/writing/kindle-paperwhite-3/index.html` 为 0。
- `PUBLIC_API_BASE=http://127.0.0.1:8787 npm run build` 成功，且 `dist/writing/kindle-paperwhite-3/index.html`、`dist/zh/writing/kindle-paperwhite-3/index.html` 都含 `data-notes`。
- `grep -n "credentials" src/scripts/notes.ts` 没有结果。
- `cd worker && npx vitest run` 仍然全过。
- `git status --short` 只有上面允许的文件。

## Report
- 改动和新建的文件清单。
- 每条验收命令的实际结果。
- 公众号面板的状态流转（拿码 → 等待 → 已验证 / 过期 / 失败）和「按了发布再验证」的处理。
- 新增文案键的清单。
- 没完成或没验证的项。
