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

## Phase 2：互动

- 先解决 API 在国内的可达性：`workers.dev` 国内不通。建议注册 DigitalPlat 免费域名（`dpdns.org` / `qzz.io`，已在 Public Suffix List，能作为 Cloudflare zone），只给 API 和发信用，站点仍留在 github.io。Resend 也必须有自己验证过的域名才能给读者发验证码。
- 部署 worker：D1 + 三个 migration、Turnstile、Resend、Access。worker 原本按「静态资源和 API 同源」写，现在要改成只提供 API：去掉 `ASSETS` 依赖，加上允许 `https://haoo-7.github.io` 的 CORS 和预检。访客 ID 和评论会话原来都放在 `SameSite=Lax` 的 cookie 里，站点和 API 不同站时浏览器不会带上（Safari 还会直接拦第三方 cookie），所以要改成：访客 ID 存浏览器 localStorage、用 `X-Visitor-Id` 请求头发送，评论会话用 `Authorization: Bearer` 发送。（2026-10-29 这里曾误写成「不靠 cookie、跨域没问题」，2026-11-01 读代码后更正。）
- Turnstile 的脚本来自 Cloudflare，国内可能加载不了，部署后要实测；不行就靠邮箱验证码加限流。
- 可以分两步：先上点赞和阅读量（不需要发信），再上评论。
- 文末「黑猫守在文末」（爪印 = 读完 + 留言）已在分支 `claude/ecstatic-borg-54cecd` 做好（0a897cc），没合入 main，等接口上线后合。
- 评论登录两种，验证一次都管 90 天：
  - 邮箱验证码（海外读者也能用，需要 Resend）。
  - 公众号验证（2026-11-01 定）：页面给一个 6 位码，读者关注公众号后把码发过去，worker 收到后网页自动变成已验证。要开公众号的服务器配置（明文模式），开了以后公众号自带的自动回复和菜单失效，关注回复改由 worker 发。真正的微信扫码登录要营业执照、300 元/年认证和备案，个人做不了。
- 还缺一个审核界面：评论默认待审，现在只能调 `/api/admin/` 接口或直接查 D1。
- 评论先做方向 A「读完了 + 留言列表」；文章页显示阅读量。

## Phase 3：长期、可选

- Library：KOReader 划线生成书架页。
- /now：最近在做、在听（worker 已有歌单接口）。
- Work 构建时拉 GitHub star 和最近提交。
- 精选文章英文版（schema 已有 `titleEn` / `dekEn`）。
- 文章超过十几篇后加 Pagefind 搜索。
- 暗色主题（待定）。

## 贯穿全程

Playwright 截图对比（首页、文章页）、Lighthouse 预算、死链检查；过一遍 `DESIGN-v2-draft.md` 里的「Agent 推断」条目。
