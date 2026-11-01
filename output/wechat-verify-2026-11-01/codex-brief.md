# Task: worker 改成独立 API，并加公众号验证

## Context
- Repo（git worktree）：`/Users/haoo/Documents/Haoo-blog/.claude/worktrees/wechat-verify`，分支 `feat/wechat-verify`。只在这个目录里工作。
- 站点是 Astro 静态站，在 GitHub Pages（`https://haoo-7.github.io`）。`worker/` 是 Cloudflare Workers + D1 后端，以后部署在另一个域名（如 `api.xxx.dpdns.org`），和站点**不同站**。先读 `worker/AGENTS.md` 和 `ROADMAP.md` 的 Phase 2。
- `worker/` 已是独立 npm 包，依赖已装好（wrangler、vitest、zod 4、workers-types、typescript）。基线：`npx vitest run` 11 个文件 21 个测试全过，`npx tsc --noEmit -p tsconfig.json` 0 错。沙箱无网络，不要 `npm install`。
- Target files（已确认存在）：`worker/src/index.ts`、`worker/src/index.test.ts`、`worker/src/verification-handler.ts`、`worker/src/verification.ts`、`worker/src/d1-repository.ts`、`worker/src/contracts/engagement.ts`、`worker/migrations/000{1,2,3}_*.sql`、`worker/AGENTS.md`、`worker/package.json`。

## Task

### 1. 只提供 API，跨域可用
- 去掉 `ASSETS` 绑定和 `env.ASSETS.fetch` 回退；非 `/api/` 路径返回现有格式的 JSON 404。
- CORS：环境变量 `ALLOWED_ORIGINS`（逗号分隔），默认 `https://haoo-7.github.io,http://localhost:4321,http://127.0.0.1:4321`。请求 `Origin` 在名单内时回 `Access-Control-Allow-Origin: <该 origin>` 和 `Vary: Origin`，不在名单内不加任何 CORS 头。
- `OPTIONS` 预检（`/api/*`，除 `/api/wechat` 和 `/api/admin/*`）：204，`Allow-Methods: GET, POST, OPTIONS`，`Allow-Headers: Content-Type, Authorization, X-Visitor-Id`，`Max-Age: 86400`。不设 `Allow-Credentials`。
- `/api/wechat` 和 `/api/admin/*` 不加 CORS 头（不是浏览器调用）。

### 2. 不再用 cookie
跨站请求带不上 `SameSite=Lax` cookie，Safari 还会拦第三方 cookie。删掉 worker 里所有 `Set-Cookie` 和读 cookie 的代码（`haoo_visitor`、`haoo_comment_session`、`withCookie`、`withVisitorCookie`、`readCookie`）。
- **访客 ID**：从请求头 `X-Visitor-Id` 读（UUID，前端存 localStorage）。`GET /api/posts/:slug/engagement` 没有或无效时，用一次性随机 UUID 查（等于 `liked: false`），不报错。`POST` 的 view / like / comments 和下面的 `wechat/start` 没有或无效时，返回 400 `VALIDATION_ERROR`，`recoverable: true`，message `缺少访客标识，请刷新页面。`。
- **评论会话**：`POST /api/comments/verification/verify` 成功时 sessionToken 照旧放在响应 JSON 里，但不再设 cookie。`GET /api/comments/verification/status` 和 `POST /api/posts/:slug/comments` 从 `Authorization: Bearer <token>` 读会话。

### 3. 公众号验证
读者在网页拿到一个 6 位码，关注公众号后把码发过去，worker 收到后网页自动变成已验证。公众号是个人订阅号，只能「收消息 + 被动回复」，用**明文模式**。

- **身份**：沿用 `EMAIL_HMAC_SECRET` 作身份 HMAC 密钥。微信身份 = `hmacSha256(secret, 'wechat:' + openid)`，存进现有的 `email_hmac` 列（会话表和评论表都不改名，在 repository / 类型旁加一行注释说明这一列现在存邮箱或微信的身份摘要）。openid 原文不落库。
- **迁移** `worker/migrations/0004_wechat_verification.sql`：新表 `wechat_verification_challenges`：`challenge_digest TEXT PRIMARY KEY`、`code TEXT NOT NULL`、`visitor_id TEXT NOT NULL`、`identity_hmac TEXT`（验证后填）、`expires_at INTEGER NOT NULL`、`created_at INTEGER NOT NULL`；索引 `(code, expires_at)`、`(visitor_id, created_at)`、`(expires_at)`。
- **`POST /api/comments/verification/wechat/start`**：要 `X-Visitor-Id`。同一访客 10 分钟内最多开 5 个，超了 429 `RATE_LIMITED`。生成随机 challengeId（库里只存 sha256 摘要）和 6 位数字码，code 和其他**未过期**挑战不能重复（重试生成）。10 分钟有效。返回 `{ success: true, data: { challengeId, code, expiresAt } }`。没配 `WECHAT_TOKEN` 或身份密钥时 503，新错误码 `WECHAT_UNAVAILABLE`，`recoverable: false`。
- **`POST /api/comments/verification/wechat/status`**，body `{ challengeId }`：不存在或过期 → `{ success: false, error: { code: 'CODE_INVALID', ... } }`；未验证 → `{ success: true, data: { verified: false, expiresAt } }`；已验证 → 建一个 90 天会话（复用 `createSession`，和邮箱会话同一张表、同一个 TTL），删掉这个挑战，返回 `{ success: true, data: { verified: true, sessionToken, expiresAt } }`。会话 token 只返回这一次。
- **`GET /api/wechat`**（服务器地址校验）：`signature = sha1(按字典序排序后拼接的 [WECHAT_TOKEN, timestamp, nonce])`，用 `crypto.subtle`，常量时间比较。通过就以 `text/plain` 原样返回 `echostr`，否则 403。没配 `WECHAT_TOKEN` 返回 503。
- **`POST /api/wechat`**（消息推送）：同样校验 query 里的签名，失败 403。body 超过 16KB 拒绝。用正则取 `ToUserName`、`FromUserName`、`MsgType`、`Content`、`Event`（兼容 CDATA 和非 CDATA）。
  - `MsgType=text` 且内容 trim 后是 6 位数字：找 code 相同且未过期的挑战。
    - 找到且 `identity_hmac` 为空：写入身份，回复 `验证成功，回到网页就可以留言了。`
    - 找到且 `identity_hmac` 等于这个人的身份：同样回复成功（微信 5 秒内没收到回复会用同一条消息重试，要幂等）。
    - 找不到，或已被别的身份占用：回复 `验证码不对或已过期，请在网页上重新获取。`
  - `MsgType=event` 且 `Event=subscribe`：回复环境变量 `WECHAT_WELCOME_TEXT`，没配时用 `谢谢关注。想在 Haoo 的网站留言，请把网页上的 6 位验证码发到这里。`
  - 其他消息：回复环境变量 `WECHAT_DEFAULT_REPLY`；没配时返回纯文本 `success`（微信不重试、不回复用户）。开了服务器配置后公众号自带的自动回复会失效，所以这两段文案必须可配。
  - 被动回复格式：`<xml><ToUserName><![CDATA[发信人 openid]]></ToUserName><FromUserName><![CDATA[公众号原始 ID]]></FromUserName><CreateTime>秒级时间戳</CreateTime><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[...]]></Content></xml>`，`Content-Type: application/xml`。CDATA 里的 `]]>` 要拆开转义。
  - 整个处理要快（微信 5 秒超时）：只做一两次 D1 查询，不调外部服务。
- **`GET /api/comments/verification/methods`**：`{ success: true, data: { email: boolean, wechat: boolean } }`，分别表示 Resend 和 `WECHAT_TOKEN` + 身份密钥是否配好。前端用它决定显示哪种验证。
- `scheduled` 清理时顺带删过期的公众号挑战。

### 4. wrangler 配置
新建 `worker/wrangler.jsonc`：`name: "haoo-blog-api"`，`main: "src/index.ts"`，`compatibility_date: "2026-10-01"`，D1 绑定 `DB` / `database_name: "haoo-blog"` / `database_id` 先填全零占位（主会话部署时替换）/ `migrations_dir: "migrations"`，`triggers.crons: ["17 3 * * *"]`，`vars.ALLOWED_ORIGINS` 填上面的默认值。不写自定义域名路由。顶部注释列出要用 `wrangler secret put` 设的：`EMAIL_HMAC_SECRET`、`WECHAT_TOKEN`、`TURNSTILE_SECRET_KEY`、`RESEND_API_KEY`、`RESEND_FROM_EMAIL`、`ADMIN_NOTIFICATION_EMAIL`。

### 5. 测试和文档
- 现有依赖 cookie 的测试改成请求头 / Bearer。
- 新测试至少覆盖：CORS 允许 / 不允许的 origin、预检 204、所有响应都没有 `Set-Cookie`、缺 `X-Visitor-Id` 的 POST 返回 400、Bearer 会话能发评论；签名校验（GET 通过回 echostr、错签名 403）；文本验证码命中 → 回复成功 XML 且挑战被标记、同一人重发仍成功、错码回复失败、别人的码不能抢；关注事件回复欢迎语；其他消息回 `success`；status 轮询 未验证 → 已验证且只给一次 token；methods 接口；start 的限流。
- 更新 `worker/AGENTS.md`：结构、新接口、请求头约定、公众号后台怎么填（URL `https://<API 域名>/api/wechat`、Token 与 `WECHAT_TOKEN` 一致、EncodingAESKey 随机、选明文模式）。

## Constraints
- 只允许修改或新建 `worker/` 下的文件。
- 禁止：联网、`npm install` 或新增依赖；`git commit` / 切换或新建分支；改 `src/`、根目录配置、`.github/`、`output/`。
- 不用 XML 库，正则解析；哈希都用 `crypto.subtle`。错误响应沿用 `{ success, data/error }` 和 `recoverable`；中文提示、简短中文注释，和现有代码一致。
- 邮箱验证除了「cookie 改 Bearer」以外行为不变。

## Acceptance
- `cd worker && npx vitest run` 全过，测试数比 21 多。
- `cd worker && npx tsc --noEmit -p tsconfig.json` 0 错。
- `cd worker && npx wrangler d1 migrations apply haoo-blog --local` 四个迁移都成功（要网络才能跑就在报告里写明，不要硬装）。
- `grep -rnE "Set-Cookie|haoo_visitor|haoo_comment_session|ASSETS" worker/src --include='*.ts'` 在非测试文件里没有结果。
- `git status --short` 只有 `worker/` 下的改动。

## Report
- 改动和新建的文件清单。
- 每条验收命令的实际结果。
- 给前端的接口约定：每个接口的方法、路径、请求头、请求体和响应示例（主会话照着改文章页的评论前端）。
- 设计取舍：验证码冲突怎么处理、限流、幂等、安全上的考虑。
- 没完成或没验证的项。
