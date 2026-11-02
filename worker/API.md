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

`slug` 为小写英文、数字和连字符，最长 100 字符；昵称 2–20 字符，评论 2–800 字符，不支持额外的 `website` 字段。生产环境评论要求 Turnstile，默认待审核；本地开发不要求 Turnstile 且立即通过。

互动 GET 没有有效访客头时使用一次性随机 UUID 查询，`liked` 为 false，不返回或持久化这个 UUID。写 view / like / comments 和公众号 start 时，没有有效 UUID 头则返回 HTTP 400：

```json
{"success":false,"error":{"code":"VALIDATION_ERROR","message":"缺少访客标识，请刷新页面。","recoverable":true}}
```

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

## 管理接口（既有）

管理员接口无 CORS。生产使用既有 Cloudflare Access 认证；本地用 `Authorization: Bearer <LOCAL_ADMIN_TOKEN>`。不使用读者的评论会话。

| 方法与路径 | 请求体 / query | 响应示例 |
| --- | --- | --- |
| `GET /api/admin/comments` | 无 body；可选 `status=pending|approved|rejected`、`limit=20`、`cursor=10` | `{"success":true,"data":{"comments":[],"nextCursor":null}}` |
| `PATCH /api/admin/comments/:id` | JSON：`{"action":"approve"}`、`reject` 或 `delete` | `{"success":true,"data":{"comment":{"id":10,"slug":"test-post","status":"approved","displayName":"读者","content":"评论","createdAt":"2026-11-01T00:00:00.000Z"}}}`；delete 为 `{"success":true,"data":{"deleted":true}}` |
