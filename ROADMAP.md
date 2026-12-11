# Roadmap — Haoo Blog

2026-10-29 定。约束：零预算（不买域名、不备案）；读者国内为主、海外也有；写稿在 Obsidian。

## Phase 0：上线（2026-10-29 完成）

托管选 GitHub Pages，地址 `https://haoo-7.github.io/`。理由：免费、不用域名、不用备案，国内能打开（偏慢）。Cloudflare 的 `pages.dev` / `workers.dev` 在国内部分地区被墙，没有自己的域名时不可用；EdgeOne 想要国内加速必须有备案域名。

- [x] 合入阅读页 Aa 面板（0a44044）
- [x] 修手机端横向溢出（页脚尾巴按钮）
- [x] favicon、404 页、RSS、sitemap、robots.txt
- [x] 删掉没人引用的字体和旧素材（含 11MB 思源宋体）
- [x] `astro check` 排除 `worker/`；GitHub Actions：check 和 build 通过才部署
- [x] 建公开仓库 `Haoo-7/haoo-7.github.io`，推 main，开 Pages（首次部署 run 40832080276 成功）

暂缓：分享图（微信不读 og:image，收益低）；访问统计（要你自己注册账号）。

## Phase 1：写作管线（2026-10-29 暂缓）

- ~~Obsidian 导入脚本~~：不写。发文由 AI 转格式，以后做成一个发文 skill。skill 里要带上检查，因为 2026-10-29 实测：封面缺失、正文图片 404、`![[...]]` 残留，构建都照样通过。
- 轻量内容 Notes（短想法、链接、摘句），首页 Lately 改为从 Notes 读。
- 历史类文章的文末书目格式。

## Phase 2：互动（2026-11-30 上线，API 在 `api.haoo.dpdns.org`）

- [x] 先解决 API 在国内的可达性：`workers.dev` 国内不通。已注册 DigitalPlat 免费域名（`dpdns.org`，已在 Public Suffix List，能作为 Cloudflare zone），只给 API 用，站点仍留在 github.io。
- [x] 自定义域与 CORS：worker 改成只提供 API，去掉 `ASSETS` 依赖，加上允许 `https://haoo-7.github.io` 的 CORS 和预检。
- [x] 访客与会话改造：访客 ID 和评论会话原来都放在 `SameSite=Lax` 的 cookie 里，站点和 API 不同站时浏览器不会带上（Safari 还会直接拦第三方 cookie），已改成：访客 ID 存浏览器 localStorage、用 `X-Visitor-Id` 请求头发送，评论会话用 `Authorization: Bearer` 发送。（2026-10-29 这里曾误写成「不靠 cookie、跨域没问题」，2026-11-01 读代码后更正。）
- [x] 部署 worker：D1 + 4 个 migration（`0001_engagement`、`0002_comment_verification`、`0003_moderation_audit`、`0004_wechat_verification`）。
- [x] 评论先做方向 A「读完了 + 留言列表」；文章页显示阅读量。点赞和阅读量不需要发信，先上，评论后上。
- [x] 文末「黑猫守在文末」（爪印 = 读完 + 留言）：黑猫爪印与留言已接上接口并合入 main（分支 `claude/ecstatic-borg-54cecd`，0a897cc）。
- [x] 中文文案：文末与验证提示共 49 句，集中在 `src/i18n/copy-zh.ts`。
- [x] 审核界面：评论默认待审，已做成同源 `/admin` 纸墨校样台，Cloudflare Access 边缘门禁加 Worker 内 JWT 验签双重保护（本地令牌仅用于回环开发模式）。
- 评论登录两种，验证一次都管 90 天：
  - [x] 公众号验证（2026-11-01 定）：页面给一个 6 位码，读者关注公众号后把码发过去，worker 收到后网页自动变成已验证。公众号服务器配置（明文模式）与回调验证已上线，开了以后公众号自带的自动回复和菜单失效，关注回复改由 worker 发。
  - [ ] 邮箱验证码（海外读者也能用，需要 Resend）：暂缓。零预算下 `dpdns.org` 被 Resend 拒绝，没有能验证的发信域名，发不出验证码。
- [ ] Turnstile：暂缓。脚本来自 Cloudflare，国内可达性考虑暂不上，先靠公众号验证加限流。
- [ ] 新评论通知：暂缓。同样卡在 Resend 发信域名被 `dpdns.org` 拒绝。
- 真正的微信扫码登录要营业执照、300 元/年认证和备案，个人做不了，所以不走这条路。

## Phase 3：长期、可选

- Library：KOReader 划线生成书架页。
- /now：最近在做、在听（worker 已有歌单接口）。
- Work 构建时拉 GitHub star 和最近提交。
- 精选文章英文版（schema 已有 `titleEn` / `dekEn`）。
- 文章超过十几篇后加 Pagefind 搜索。
- 暗色主题（待定）。

## 贯穿全程

Playwright 截图对比（首页、文章页）、Lighthouse 预算、死链检查；过一遍 `DESIGN-v2-draft.md` 里的「Agent 推断」条目。
