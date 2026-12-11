# Worker — Cloudflare Workers 后端

## OVERVIEW

独立部署的 Cloudflare Workers + D1 API，为 GitHub Pages 博客提供留言、点赞、阅读量、邮箱/公众号身份验证和 About 页近况。不托管静态资源，不使用 cookie。完整请求与响应见 `API.md`。

## STRUCTURE

```
worker/
├── src/                    # 核心源码
│   ├── index.ts            # 入口 + 路由分发 + 默认导出
│   ├── cors.ts             # 浏览器 API 的来源白名单与预检
│   ├── d1-repository.ts    # D1 数据库操作实现
│   ├── comment-handler.ts  # 评论创建 handler
│   ├── like-handler.ts     # 点赞切换 handler
│   ├── engagement-handler.ts # 阅读量记录 handler
│   ├── reader-handler.ts   # 数据读取 handler
│   ├── verification-handler.ts # 邮箱验证码与共用的 90 天会话
│   ├── wechat-verification-handler.ts # 公众号挑战、限流与会话领取
│   ├── wechat-handler.ts   # 微信签名、限长 XML 解析与被动回复
│   ├── admin-handler.ts    # 评论审核
│   ├── admin-route.ts      # 管理员鉴权后分发评论审核和近况管理请求
│   ├── now-handler.ts      # 近况公开读取与管理操作
│   ├── testing/fixtures.ts # 单元测试内存仓储
│   ├── *.test.ts           # Vitest 单元测试
│   ├── d1-repository.test.mjs # Node 内置 SQLite 集成测试
│   └── contracts/          # Zod schema + TypeScript type
│       ├── engagement.ts   # 互动、身份验证与通用错误契约
│       └── now.ts          # 近况输入、列表筛选与输出实体
├── migrations/             # D1 SQL 迁移
│   ├── 0001_engagement.sql # 互动表与索引
│   ├── 0002_comment_verification.sql # 邮箱验证码与评论会话
│   ├── 0003_moderation_audit.sql # 审核日志
│   ├── 0004_wechat_verification.sql # 公众号挑战与索引
│   └── 0005_now_entries.sql # 近况条目与公开列表排序索引
├── wrangler.jsonc          # 独立 API、D1 绑定与每日清理
├── API.md                  # 前端请求、响应与错误约定
├── tsconfig.json           # 独立 tsconfig（不继承根 tsconfig）
└── package.json            # 独立依赖与命令
```

## WHERE TO LOOK

| Concern | Location |
|---------|----------|
| 路由入口 | `src/index.ts` |
| 评论处理 | `src/comment-handler.ts` |
| 点赞处理 | `src/like-handler.ts` |
| 阅读量处理 | `src/engagement-handler.ts` |
| 数据读取 | `src/reader-handler.ts` |
| 数据库层 | `src/d1-repository.ts` |
| 类型契约 | `src/contracts/engagement.ts`、`src/contracts/now.ts` |
| 近况读写与排序 | `src/now-handler.ts`、`src/d1-repository.ts` |
| 管理员路由与鉴权 | `src/admin-route.ts`、`src/admin-auth.ts` |
| 邮箱与会话 | `src/verification-handler.ts` |
| 公众号挑战 | `src/wechat-verification-handler.ts` |
| 微信回调 | `src/wechat-handler.ts` |
| 数据库 schema | `migrations/000*.sql` |
| 前端接口 | `API.md` |

## CONVENTIONS

- **Handler-per-file**：每个 API 操作独立 handler 文件（comment / like / engagement / reader），职责单一
- **Contracts separation**：所有输入输出类型通过 Zod schema 定义在 `contracts/`，handler 和 repository 均依赖这些契约
- **Repository pattern**：`D1EngagementRepository` 实现 `ApiRepository` 接口，handler 通过接口调用，便于测试
- **Error contract**：统一 `{ success, data/error }` 响应结构，错误码枚举在 `EngagementErrorCodeSchema`
- **Testing**：Vitest 单元测试，每个 handler 有对应 `.test.ts`

## ANTI-PATTERNS

- 不要在 handler 中直接写 SQL——数据库查询应封装在 repository 层
- 不要绕过 Zod schema 校验——所有入参必须经过 `safeParse` / `parse`
- 浏览器 API 始终返回 `{ success, data/error }`；微信回调按平台协议返回 XML、`echostr` 或纯文本 `success`，预检为无 body 的 204
- 不要在 `index.ts` 中添加业务逻辑——路由分发只负责匹配路径和方法
- 不要忽略 `recoverable` 字段——前端根据此字段决定是否允许用户重试

## NOTES

- 独立的 `tsconfig.json`，仅扩展 `ES2022` lib 和 `@cloudflare/workers-types`
- D1 迁移需在部署前执行 `wrangler d1 migrations apply`
- 生产环境评论状态默认为 `pending`，本地开发自动 `approved`
- Turnstile 人机验证仅在 production 环境下启用，需配置 `TURNSTILE_SECRET_KEY` 绑定到 `WorkerEnv`
- SQLite 集成测试使用 Node 内置 `node:sqlite`（Node 22.13+，当前环境 Node 24），无需新增依赖，不改变 Worker 的类型环境

## REQUEST HEADERS

- 前端生成 UUID 并保存到 localStorage，每次互动请求用 `X-Visitor-Id` 发送。view / like / comments 的 POST 和公众号 start 缺失或格式无效时返回 400 `VALIDATION_ERROR`。互动 GET 则使用一次性 UUID 查询。
- 邮箱 verify 和公众号 status 成功时，JSON 返回 90 天 `sessionToken`；前端自行保存。查询会话状态和发评论使用 `Authorization: Bearer <sessionToken>`，不发送 cookie，不启用跨域 credentials。
- `ALLOWED_ORIGINS` 以逗号分隔，默认允许 `https://haoo-7.github.io`、`http://localhost:4321`、`http://127.0.0.1:4321`。精确匹配来源；不匹配时无 CORS 头。
- `/api/*` 浏览器预检返回 204；`/api/wechat` 和 `/api/admin/*` 不开放 CORS 或浏览器预检。其他路径返回 JSON 404。
- `GET /api/now` 不需要访客标识；`/api/admin/now*` 复用评论审核的管理员鉴权和响应头。

## WECHAT VERIFICATION

- 新接口：`GET /api/comments/verification/methods`、`POST /api/comments/verification/wechat/start`、`POST /api/comments/verification/wechat/status`；后台回调为 `GET/POST /api/wechat`。
- 挑战有效期 10 分钟，每访客滚动 10 分钟最多签发 5 次。共用限流表以 `wechat:` 前缀区分，领取或删除挑战不重置计数。
- code 在所有未过期挑战中唯一，以原子 SQL 查重插入，碰撞最多重试 20 次；回调以一条 SQL 原子认领，支持同身份重发，拒绝其他身份覆盖。
- challengeId 与会话 token 仅保存 SHA-256 摘要；openid 只在内存参与 `HMAC-SHA256(EMAIL_HMAC_SECRET, 'wechat:' + openid)`，不存原文。现有会话表和评论表的 `email_hmac` 列兼容邮箱或微信身份摘要。
- 网页 status 原子消费已验证挑战，再复用 `createSession` 签发会话；只有一次返回 token。若消费后写会话失败或响应丢失，需重新 start，不重复发 token。
- 微信 POST 先验签，再按流读取最多 16KiB，不使用 XML 库、不调用外部服务。验证码消息只进行一次 D1 更新。每日 cron `17 3 * * *`（UTC）顺带清理过期挑战。

## WECHAT CONSOLE

公众号后台「开发 / 基本配置 / 服务器配置」填写：

- URL：`https://<API 域名>/api/wechat`。
- Token：与 `wrangler secret put WECHAT_TOKEN` 设置的值完全一致。
- EncodingAESKey：后台随机生成；消息加解密方式选择「明文模式」，此 API 不使用 AESKey。
- 先配置 `EMAIL_HMAC_SECRET` 和 `WECHAT_TOKEN`，再启用服务器配置。公众号是个人订阅号，只使用消息接收与被动回复。
- 启用后公众号自带自动回复不可用；欢迎语由 `WECHAT_WELCOME_TEXT` 控制，未设置时使用默认欢迎语；其他消息由 `WECHAT_DEFAULT_REPLY` 控制，未设置时只返回 `success`。两者为可选 Worker 环境变量。

## DEPLOYMENT

`wrangler.jsonc` 的 D1 ID 是全零占位，正式部署前替换。不配置自定义域名路由。密钥清单见配置文件顶部；所有命令在 `worker/` 执行。

```sh
npx vitest run
npx tsc --noEmit -p tsconfig.json
npx wrangler d1 migrations apply haoo-blog --local
```
