# worker 独立 API + 公众号验证 — 记录

2026-11-01。brief 见同目录 `codex-brief.md`。

## 委派

- Codex `gpt-6.1-sol` / `xhigh`（已在 `~/.codex/sessions` 核对），thread `01a19519-1993-78a0-a22c-32c3be7a6e70`。
- 用量：input 4,013,201（cached 3,449,423），output 49,922（reasoning 9,441）。
- Codex 自报：96 个测试过、tsc 0 错；`wrangler d1 migrations apply --local` 在它的沙箱里因不能监听本地端口失败，改用 Node 内置 SQLite 跑了四个迁移。

## 主会话复验

- `npx vitest run`：13 个文件 96 个测试全过；`tsc` 0 错。
- `wrangler d1 migrations apply haoo-blog --local`：0001–0004 全部成功。
- 非测试源码里 `Set-Cookie` / `haoo_visitor` / `haoo_comment_session` / `ASSETS` 0 处。
- 本地 `wrangler dev` 端到端 23 项全过：预检 204 与允许的请求头、不在名单的 origin 不给 CORS 头、`GET /api/wechat` 验签回 echostr / 错签 403、拿码 → 模拟微信推送 → 回复成功 XML、同一人重发仍成功、别人抢码失败、错码失败、轮询只给一次会话、Bearer 会话发评论 201、缺访客头的点赞 400、关注回欢迎语、取关和其他消息回 `success`、全程没有 `Set-Cookie`。
- 第一次跑 12 项失败：临时 `.dev.vars` 只设了 `WECHAT_TOKEN`。入口故意要求 `EMAIL_HMAC_SECRET` 也配了才开公众号验证（不用本地调试密钥），补上后全过。

## 主会话改动

- 配了 `WECHAT_DEFAULT_REPLY` 时，原来取关、菜单点击、上报位置这些事件也会收到默认回复；改成只回读者主动发的消息。
- 核对验证码时 D1 出错原来返回 500，读者在微信里会看到「该公众号暂时无法提供服务」；改成回复「验证暂时失败，请稍后再试。」。
- 两处各补了测试（先确认失败再修），共 100 个测试。

## 已知、未处理

- 同一个微信号乱发 6 位码没有单独限流；有效码只有几个，撞中的概率很低，撞中也只是把别人的挑战记到自己名下，拿不到别人的会话。
- 没有校验 `timestamp` 新鲜度（微信不强制）。
- 前端还没改：`claude/ecstatic-borg-54cecd` 的 `notes.ts` 仍是 `credentials: 'include'`，要按 `worker/API.md` 改成请求头。
- 真实 Cloudflare 部署、公众号联调、国内 5 秒内能否回复都没测。

---

# 前端：黑猫留言接新接口 + 公众号面板（2026-11-01 第二轮）

brief 见 `codex-brief-frontend.md`。

## 委派

- Codex `gpt-6.1-sol` / `xhigh`（已核对），thread `01a19653-37fa-7dd3-8a40-44952aa4a9be`。
- 用量：input 3,105,796（cached 2,723,829），output 55,383（reasoning 28,597）。
- 交回：挂到 `Article.astro`（中英共用，只有 `PUBLIC_API_BASE` 非空才渲染）、请求头和 Bearer 会话、邮箱/公众号二选一、公众号拿码 + 轮询 + 按了发布再验证后自动发出、文案集中到 `src/i18n/notes.ts`，`copy-zh.ts` 加 49 个空占位。

## 主会话改动

- `copy-zh.ts` 新一节的注释从英文改成「位置：「英文原句」」，补了 `{count}`/`{email}` 和留空回退英文的说明；值仍全部为空，没写任何中文句子。
- 其余英文注释改中文；`Notes.astro` 验证块缩进。
- worker：开发环境没配 Resend 时 `methods.email` 也报可用（验证码走 devCode），补测试，共 101 个。
- 面板视觉（自己改，没交外部模型）：二维码按邮票背面做法去色 + `multiply`；6 位码 30px 等宽加细灰线；「等回信」深一档，前面 6px 墨点 `steps(1)` 闪，减少动态时不闪；桌面上面板占右栏两行、昵称和留言叠左栏（`:has()`，`grid-template-rows: auto 1fr`），原来昵称下面空一大块。

## 浏览器实测（astro dev :4330 + wrangler dev :8787）

- 英文页默认 Email、中文页默认 WeChat；记住上次选择。
- 公众号：填好留言按发布 → 状态变「收到后会自动发出」→ 用签名脚本模拟读者把码发给公众号 → worker 回「验证成功」→ 页面轮询拿到会话、留言自动发出，表单收起、新留言排第一。再打开表单只显示已验证，不再显示验证方式。
- 邮箱：填邮箱按发布 → devCode 自动填入、按钮变 Verify and post → 发出。
- 中文页未翻译的句子退回英文且标 `lang="en"`；二维码 alt 用中文。
- 375 宽单栏，`scrollWidth === 375`。截图在 `shots/`。
- `astro check` 0 错；不设 `PUBLIC_API_BASE` 构建时页面里没有评论区，设了时中英文章页都有。

## 未处理

- Turnstile、真实公众号、真实 Resend 都没联调（等域名接上 Cloudflare）。
- 中文句子等站长在 `copy-zh.ts` 里写。
- 审核界面还没有。
