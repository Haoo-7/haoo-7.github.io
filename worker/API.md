# 独立 API：前端对接约定

API 与站点不同站。下列路径都以 API 域名为 base URL，站点仍部署在 GitHub Pages。

## 通用约定

- 访客：前端首次生成 `crypto.randomUUID()`，保存在 localStorage；互动请求通过 `X-Visitor-Id: <UUID>` 发送。
- 会话：邮箱 verify 或公众号 status 成功后保存 `sessionToken`，后续用 `Authorization: Bearer <sessionToken>`。不要设置 `credentials: 'include'`，无需 cookie。
- 带 JSON body 时发送 `Content-Type: application/json`。浏览器自动设置 `Origin`，不要自行添加。
- `expiresAt` 均为 Unix 毫秒时间戳。challenge 的有效期为 10 分钟，会话为 90 天；轮询成功后的 `expiresAt` 是会话到期时间。
- 成功一般 HTTP 200，创建评论为 201；错误格式为 `{"success":false,"error":{"code":"CODE_INVALID","message":"验证码无效或已过期，请重新获取。","recoverable":true}}`。
- 公众号验证与邮箱验证共用评论会话表，前端无需区分最终 token 的来源。

下列表格中的「访客头」指 `X-Visitor-Id`，「会话头」指 `Authorization: Bearer <sessionToken>`。

## 浏览器接口

| 方法与路径 | 请求头 | 请求体 / query | 成功响应示例 |
| --- | --- | --- | --- |
| `GET /api/comments/verification/methods` | 无 | 无 | `{"success":true,"data":{"email":true,"wechat":true}}` |
| `POST /api/comments/verification/request` | JSON | `{"email":"reader@example.com"}` | `{"success":true,"data":{"expiresAt":1793491800000}}` |
| `POST /api/comments/verification/verify` | JSON | `{"email":"reader@example.com","code":"123456"}` | `{"success":true,"data":{"sessionToken":"<opaque-token>","expiresAt":1801267200000}}` |
| `GET /api/comments/verification/status` | 会话头；无效或未提供时视为未验证 | 无 | 未验证：`{"success":true,"data":{"verified":false}}`；已验证：`{"success":true,"data":{"verified":true,"expiresAt":1801267200000}}` |
| `POST /api/comments/verification/wechat/start` | 访客头 | 无 | `{"success":true,"data":{"challengeId":"<opaque-challenge>","code":"123456","expiresAt":1793491800000}}` |
| `POST /api/comments/verification/wechat/status` | JSON；不需要访客头或会话头 | `{"challengeId":"<opaque-challenge>"}` | 未验证：`{"success":true,"data":{"verified":false,"expiresAt":1793491800000}}`；已验证：`{"success":true,"data":{"verified":true,"sessionToken":"<opaque-token>","expiresAt":1801267200000}}` |
| `GET /api/posts/:slug/engagement` | 访客头可选 | 可选 `?cursor=10` 取更早的评论 | `{"success":true,"data":{"views":4,"likes":2,"liked":false,"comments":[],"nextCursor":null}}` |
| `POST /api/posts/:slug/view` | 访客头 | 无 | `{"success":true,"data":{"views":5,"counted":true}}` |
| `POST /api/posts/:slug/like` | 访客头 | 无 | `{"success":true,"data":{"likes":3,"liked":true}}` |
| `POST /api/posts/:slug/comments` | 访客头、会话头、JSON | `{"displayName":"读者","content":"这是一条评论。","turnstileToken":"<turnstile-token>"}` | HTTP 201：`{"success":true,"data":{"comment":{"id":10,"displayName":"读者","content":"这是一条评论。","contentHtml":"<p>这是一条评论。</p>","createdAt":"2026-11-01T00:00:00.000Z"},"pending":true}}` |
| `GET /api/music/playlist` | 无 | 无 | 沿用既有无 envelope 格式：`{"playlistId":"2794581085","tracks":[{"id":"99","title":"测试歌曲","artist":"测试歌手","cover":"https://cdn.example.com/cover.jpg","audioUrl":"https://cdn.example.com/song.mp3"}]}` |
| `GET /api/now` | 无 | 无 | `{"success":true,"data":{"updatedAt":null,"entries":[]}}`；有数据时见「最近在忙」 |

`slug` 为小写英文、数字和连字符，最长 100 字符；昵称 2–20 字符，评论 2–800 字符，不支持额外的 `website` 字段。生产环境评论要求 Turnstile，默认待审核；本地开发不要求 Turnstile 且立即通过。

互动 GET 没有有效访客头时使用一次性随机 UUID 查询，`liked` 为 false，不返回或持久化这个 UUID。写 view / like / comments 和公众号 start 时，没有有效 UUID 头则返回 HTTP 400：

```json
{"success":false,"error":{"code":"VALIDATION_ERROR","message":"缺少访客标识，请刷新页面。","recoverable":true}}
```

## 新文章邮件订阅

订阅独立于评论验证。四个接口均无需访客头或会话头，POST 使用 JSON。

| 方法与路径 | 请求体 | 成功响应 |
| --- | --- | --- |
| `GET /api/subscriptions/status` | 无 | `{"success":true,"data":{"enabled":true}}` |
| `POST /api/subscriptions/request` | `{"email":"reader@example.com","lang":"zh","turnstileToken":"<token>"}` | `{"success":true,"data":{}}` |
| `POST /api/subscriptions/confirm` | `{"token":"<确认令牌>"}` | 同上 |
| `POST /api/subscriptions/unsubscribe` | `{"token":"<订阅 ID>.<签名>"}` | 同上 |

- 生产环境需配置 `QQ_SMTP_AUTH_CODE`、`EMAIL_HMAC_SECRET` 与 `TURNSTILE_SECRET_KEY`。发件人为 `re11.zhou@qq.com`，QQ 授权码通过 Wrangler secret 设置。status 只反映配置是否齐全。本地未配置发信器时跳过人机验证并在新申请的 data 返回 `devToken`。
- `lang` 为 `en` 或 `zh`。每个邮箱每分钟最多申请一次，滚动一小时最多五次，超出返回 `429 RATE_LIMITED`。已确认的邮箱收到相同的 API 成功响应，不重发邮件。发信失败返回 `503 EMAIL_UNAVAILABLE`。前端按 `error.recoverable` 决定能否重试。
- 邮件链接使用 `/subscribe/#confirm=...` 或 `/subscribe/#unsubscribe=...`，中文路径加 `/zh` 前缀。打开链接后需点击按钮才会提交。确认令牌仅保存摘要，24 小时内限用一次，重新申请会替换。失效链接返回 `400 CODE_INVALID`。退订删除对应邮箱及其队列，旧签名不影响重新订阅。
- 每日清除过期未确认记录。每小时第 7、22、37、52 分钟读取线上 `/subscription-feed.json`，按首次发现的构建时间选取已确认的收件人。每轮最多投递 8 封，失败后退避，最多尝试 5 次。按文章 slug 和订阅 ID 去重。上线前的两篇文章已在迁移中标记，改文不补发。

## 验证流程与错误

邮箱验证行为不变：码有效期 10 分钟，发送间隔至少 60 秒，错误最多 5 次；仅本地未配置发信器时 request 额外返回 `devCode`。`methods.email` 表示 Resend 发信器与身份密钥已配置；`methods.wechat` 表示公众号 Token 与身份密钥已配置。

公众号流程：start 后在网页显示六位码（必须按字符串保留前导零），用户把码发送至公众号。前端用 challengeId 定期调用 status；pending 继续轮询，verified 立即保存 token 并停止轮询。轮询不是验证码校验接口，不能用六位 code 领取会话。

- `429 RATE_LIMITED`：同访客滚动 10 分钟超过 5 次 start；领取挑战后计数仍保留。`recoverable: true`。
- `503 WECHAT_UNAVAILABLE`：未配置 `WECHAT_TOKEN` 或 `EMAIL_HMAC_SECRET`，`recoverable: false`；随机码连续碰撞 20 次则同错误码但 `recoverable: true`。
- `400 CODE_INVALID`：邮箱验证码无效，或公众号挑战不存在、已过期、已被领取。公众号需重新 start。
- `401 VERIFICATION_REQUIRED`：评论缺少有效会话；重新验证。`TURNSTILE_REQUIRED` / `TURNSTILE_FAILED` 沿用原行为。
- 公众号挑战消费与会话签发分两步；若消费后数据库写入失败或成功响应丢失，不再补发 token，重新 start。

## CORS 与其他路径

默认来源白名单：`https://haoo-7.github.io,http://localhost:4321,http://127.0.0.1:4321`，可通过 `ALLOWED_ORIGINS` 覆盖。合法来源的浏览器 API 响应包含 `Access-Control-Allow-Origin: <origin>` 和 `Vary: Origin`，错误响应同样适用；其他来源不附加任何 CORS 头。

`OPTIONS /api/*`（不含 `/api/wechat` 和 `/api/admin/*`）无请求体，返回无 body 的 HTTP 204。仅合法来源收到 `Access-Control-Allow-Methods: GET, POST, OPTIONS`、`Access-Control-Allow-Headers: Content-Type, Authorization, X-Visitor-Id`、`Access-Control-Max-Age: 86400`。不设置 `Access-Control-Allow-Credentials`。

非 `/api/` 路径及未匹配接口返回 HTTP 404：`{"success":false,"error":{"code":"NOT_FOUND","message":"接口不存在。","recoverable":false}}`。

## 微信平台回调

不面向浏览器、不提供 CORS。URL 为 `https://<API 域名>/api/wechat`，配置明文模式。

| 方法与路径 | 请求头 / body | query | 响应 |
| --- | --- | --- | --- |
| `GET /api/wechat` | 无 body、无认证头 | `signature`、`timestamp`、`nonce`、`echostr` | 校验通过 HTTP 200 `text/plain` 原样返回 echostr；错签名 403，未配置 Token 503 |
| `POST /api/wechat` | `Content-Type: application/xml`；微信 XML 消息，见下例 | `signature`、`timestamp`、`nonce` | HTTP 200 `application/xml` 被动回复，或 `text/plain` 的 `success`；错签名 403，消息大于 16KiB 返回 413 |

签名为 `[WECHAT_TOKEN, timestamp, nonce]` 按字典序排序、拼接后求 SHA-1，用常量时间比较。示例消息：

```xml
<xml><ToUserName><![CDATA[gh_haoo]]></ToUserName><FromUserName><![CDATA[reader-openid]]></FromUserName><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[123456]]></Content></xml>
```

成功被动回复（`CreateTime` 是实际秒级时间戳）：

```xml
<xml><ToUserName><![CDATA[reader-openid]]></ToUserName><FromUserName><![CDATA[gh_haoo]]></FromUserName><CreateTime>1793491200</CreateTime><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[验证成功，回到网页就可以留言了。]]></Content></xml>
```

同一身份重发仍成功；错码、过期码、被其他身份占用均回复「验证码不对或已过期，请在网页上重新获取。」。关注事件回复 `WECHAT_WELCOME_TEXT` 或默认欢迎语；其他消息回复 `WECHAT_DEFAULT_REPLY`，未配置则返回纯文本 `success`。

## 评论审核

`GET /admin` 提供同源审核页。默认显示 Pending，可切换到 Approved 或 Rejected。每条显示 ID、文章 slug、昵称、发布时间和评论正文。Refresh 重新读取当前筛选的第一页，Load more 使用 `nextCursor` 追加后续评论。Approve 和 Reject 更新状态，Delete 经二次确认后永久删除。页面会提示空列表和请求错误，昵称与正文按纯文本显示。

审核页与 `/api/admin/*` 均禁用 CORS 和跨域预检，响应设置 `Cache-Control: no-store`、`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY` 和 CSP。页面和 API 均验证 Access JWT。浏览器直接访问页面时，Cloudflare Access 通过 `Cf-Access-Jwt-Assertion` 将 JWT 传给 Worker。同源请求使用同一个 Access 登录会话。

### Cloudflare Access 最小配置

1. 在 Cloudflare Zero Trust 下创建一个 Self-hosted Access 应用。在同一个应用添加 `api.haoo.dpdns.org/admin` 与 `api.haoo.dpdns.org/api/admin/*` 两个公开路径。域名与 `wrangler.jsonc` 的 Worker 自定义域一致。路径通配符只覆盖子路径。若也要让 Access 在边缘拦截 `api.haoo.dpdns.org/api/admin` 本身，将该父路径单独加入同一应用。已有审核数据接口都在 `/api/admin/*` 下。
2. 在该应用添加 Allow 策略，只纳入获授权的审核人员邮箱或身份提供方组。避免对这些路径配置 Bypass。保持 **Cookie Path Attribute** 关闭，以便页面和 API 共用登录会话。
3. 在 Worker 设置 `ACCESS_TEAM_DOMAIN` 为该 Access 团队的域名（例如 `<team>.cloudflareaccess.com`），并设置 `ACCESS_AUDIENCE` 为同一个应用的 Application Audience (AUD) Tag。已有部署也可继续使用 `CF_ACCESS_TEAM_DOMAIN` 与 `CF_ACCESS_AUD` 这一对变量。设置任一 `ACCESS_*` 变量后需补齐另一项。缺少完整配置或 JWT 验证失败时，Worker 返回 HTTP 401。

### 本地调试

在 `worker/` 的 `.dev.vars` 设置 `LOCAL_ADMIN_ENABLED=true` 和自选的 `LOCAL_ADMIN_TOKEN`。首次运行或新增迁移后，先在 `worker/` 执行 `npm run db:migrate:local`，再运行 `npm run dev -- --local`。用 `http://127.0.0.1:8787/admin` 或 `http://localhost:8787/admin` 打开本地表单。页面先用填写的 token 读取待审列表，再把校验通过的 token 保存在当前标签页的 `sessionStorage`。本地 API 每次都校验 `Authorization: Bearer <LOCAL_ADMIN_TOKEN>`，收到 401 时页面清除已保存的 token。只在本地设置这两个变量。配置了任一 Access 变量时，审核路由要求完整的 Access 配置和有效 JWT。

### API

| 方法与路径 | 请求体 / query | 响应示例 |
| --- | --- | --- |
| `GET /api/admin/comments` | 无 body；可选 `status=pending|approved|rejected`、`limit=20`、`cursor=10` | `{"success":true,"data":{"comments":[],"nextCursor":null}}` |
| `PATCH /api/admin/comments/:id` | JSON：`{"action":"approve","expectedStatus":"pending"}`。`action` 可为 `approve`、`reject` 或 `delete`。`expectedStatus` 可省略，可用值为 `pending`、`approved`、`rejected`。 | `{"success":true,"data":{"comment":{"id":10,"slug":"test-post","status":"approved","displayName":"读者","content":"评论","createdAt":"2026-11-01T00:00:00.000Z"}}}`。delete 返回 `{"success":true,"data":{"deleted":true}}`。 |

审核页提交列表中读到的 `expectedStatus`。评论状态已变化或评论已删除时返回 HTTP 409，错误码 `MODERATION_CONFLICT`，`recoverable: true`。页面提示点击 Refresh 重新读取当前筛选，冲突请求不写入审计。比较针对操作时的当前状态，无法识别状态改动后又恢复到原值或值未发生变化的操作。

仅传 `action` 的现有调用仍可操作当前状态，评论不存在时返回 HTTP 404。每次执行的变更与审计在同一个 D1 batch 中提交或回滚。审计记录操作前的真实状态，删除时新状态为 `null`。

## 最近在忙

`GET /api/now` 不需要 `X-Visitor-Id`、会话或管理员权限。`/about/` 与 `/zh/about/` 读取同一份原文，不传语言参数。接口允许白名单 CORS，所有响应均为 `Cache-Control: no-store`。公开列表只返回 `live` 条目，最多 50 条；`updatedAt` 取**全部** `live` 条目的最大 `updatedAt`，不是列表第一条的日期。无已发布条目时返回 `{ "updatedAt": null, "entries": [] }`（在 `data` 内）。

列表按 `pinned` 为 `true` 优先，再按 `sortOrder` 升序、`id` 降序。保留服务端排序；不要在前端按日期重排。HTTP 200 示例：

```json
{
  "success": true,
  "data": {
    "updatedAt": "2026-12-11T12:30:00.000Z",
    "entries": [
      {
        "id": 12,
        "category": "Reading",
        "tags": ["history", "notes"],
        "text": "Reading a new book.",
        "linkUrl": "/writing/reading-notes",
        "linkLabel": "Reading notes",
        "pinned": true,
        "status": "live",
        "sortOrder": -1,
        "createdAt": "2026-12-11T12:00:00.000Z",
        "updatedAt": "2026-12-11T12:30:00.000Z"
      }
    ]
  }
}
```

`id` 为正整数；`sortOrder` 为整数，可以为负；`createdAt`、`updatedAt` 为 ISO UTC 字符串。`text`、`tags` 和 `linkLabel` 均按纯文本渲染。无链接或标签时，对应字段仍返回 `null`。根相对 `linkUrl` 以**博客站点**为基准，不以 Worker API 域名为基准。

### 管理接口

沿用上文 Cloudflare Access 配置：生产校验 `Cf-Access-Jwt-Assertion` 中的 RS256 JWT；仅显式启用本地模式、使用回环主机且未配置 Access 时才接受本地 Bearer token。管理接口需同源调用，不支持 CORS 或预检，并带 `no-store` 和管理员安全响应头。

| 方法与路径 | 请求体 / query | 成功响应 |
| --- | --- | --- |
| `GET /api/admin/now` | 可选 `?status=live\|archived\|all`，默认 `live` | 200 `{"success":true,"data":{"updatedAt":null,"entries":[]}}`；同公开列表排序，不限 50 条，`updatedAt` 取该筛选范围内最大值 |
| `POST /api/admin/now` | `{"category":"Reading","text":"Reading a new book.","tags":["history"],"pinned":true}` | 201 `success: true`，`data: { entry: NowEntry }`；新条目为 `live`，`sortOrder` 为当前最小值减一（空表为 `-1`） |
| `PATCH /api/admin/now/:id` | `{"status":"archived","linkUrl":null}`；只改有传入的字段 | 200 `success: true`，`data: { entry: NowEntry }`；归档与恢复都保留其他未传字段，并刷新 `updatedAt` |
| `POST /api/admin/now/reorder` | `{"status":"live","ids":[12,8,5]}`；`status` 可省略，默认 `live` | 200 `success: true`，`data: { entries: NowEntry[] }`；仅返回提交的条目，顺序与 `ids` 一致 |
| `DELETE /api/admin/now/:id` | 无 body；永久删除 | 200 `{"success":true,"data":{"deleted":true}}` |

- 创建时 `text` 必填，去除首尾空白后为 1–200 字符；`category` 为 `Making`、`Reading`、`History`、`Game`、`Life` 之一，默认 `Life`；`tags` 默认 `[]`，最多传 5 项字符串，去除首尾空白后丢弃空项、按首次出现顺序去重，每项最长 24 字符；`pinned` 必须是布尔值，默认 `false`。
- `linkUrl` 和 `linkLabel` 可省略、设为 `null` 或留空。两者去除首尾空白后分别不超过 500、40 字符；`linkUrl` 只接受有效 `http://`、`https://` 或单 `/` 开头的站内路径，拒绝协议相对路径、反斜杠及控制字符。
- PATCH 至少传一个字段，只接受创建字段和 `status`（`live` 或 `archived`）。省略保留旧值；链接字段传 `null` 或空字符串会清空。JSON 请求不接受未知字段。
- 排序只接受 `live` 或 `archived`，传 1–100 个唯一正整数 ID。提交的 ID 必须全部存在并属于该状态，否则整批不写入。成功将这些条目的 `sortOrder` 设为 `0, 1, 2...` 并刷新 `updatedAt`；未提交条目保持不变。要重排整个筛选列表，应提交该状态下列表的完整顺序；不同置顶组之间仍由 `pinned` 决定优先级。
- `400 VALIDATION_ERROR`：JSON、字段、筛选状态或排序 ID 无效；排序涉及不存在或已变更状态的条目时先刷新列表。示例：`{"success":false,"error":{"code":"VALIDATION_ERROR","message":"排序请求格式无效。","recoverable":true}}`。
- `401 ADMIN_UNAUTHORIZED`：未通过管理员鉴权。`404 NOT_FOUND`：接口不存在，或要修改、删除的条目不存在。`500 DATABASE_ERROR`：后端暂时不可用，可重试。
