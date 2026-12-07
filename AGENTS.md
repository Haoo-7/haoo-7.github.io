# Haoo Blog — Agent 指令

## 回复语言

- 回复我必须用中文。代码、命令、文件路径和专有名词保持原文。

## 项目

Astro 5 纯静态个人站，英文为默认地址，中文在 `/zh/`，部署到 GitHub Pages（`https://haoo-7.github.io`，站点在根路径，无 base）。无 UI 框架、无客户端路由库，动效用原生 JS + GSAP/Lenis。

## 命令

- `npm run dev` — 本地开发，默认 4321 端口（`src/i18n/copy-zh.ts` 注释里的 4322 已过时）。
- `npx astro check` — 类型检查，CI 的第一道门；**不是** npm script，别找 `npm run check`。
- `npm run build` — 输出 `dist/`；`npm run preview` 预览。
- 前端包没有 lint、formatter 或测试脚本。Worker 的测试命令见下文。
- 修改前端后运行 `npx astro check && npm run build`。GitHub Pages CI 使用 Node 24 和 `npm ci` 运行这两项检查。

## 路由与双语

- `src/pages/` 下的文件都是薄壳，真正页面在 `src/views/`。新增页面必须同时加英文壳和 `src/pages/zh/` 中文壳，否则双语切换和 hreflang 会指向 404。
- 中文版只翻译"要读的句子"，且全部集中在 `src/i18n/copy-zh.ts`，由用户自己写；导航、按钮、`Fig.` 编号、招牌句保留英文。改中文文案时不要顺手改英文 `src/i18n/ui.ts`。
- 旧地址 `/posts/*` → `/writing/*` 的重定向在 `astro.config.mjs` 里按 `src/content/posts/` 文件名在配置加载时生成。重命名文章 slug 等于让外部链接失效，历史文章不要改文件名。

## 内容

- 文章：`src/content/posts/*.md`，schema 在 `src/content.config.ts`。`title`、`description`、`tldr`、`pubDate`、`tags`、`cover` 必填，缺了直接构建失败。
- `draft: true` 的文章既不进列表也不生成路由。
- 构建**不校验**图片是否存在：封面缺失、正文 `<img src>` 404、`![[...]]` 残留都能构建成功。发布前手动检查 `public/images/posts/<slug>/` 和 frontmatter 的 `cover`。
- 中文字体分片由 `scripts/build-zh-font.py` 生成（需 fontTools，源字体在 `output/zh-site-2026-10-30/fonts/noto`）。只改文案不需要重跑；新增大量汉字后才考虑。

## 设计约束

- `DESIGN-v2-draft.md` 是设计真相；标【用户确认】的条目已被用户拍板，不要推翻，标【Agent 推断】的可以提议修改。
- 蓝色只用于链接和焦点环；禁卡片、圆角、阴影（邮票版张是唯一例外）；文章页零入场动画；动效必须尊重 `prefers-reduced-motion`。
- `output/` 是已提交的设计/验收证据（截图 + `report.json`，约 400MB）。不要清理；新证据沿用 `output/<主题>-YYYY-MM-DD/` 命名。未跟踪的新目录留给用户决定是否提交。

## Worker 后端

- `worker/` 是独立的 Cloudflare Workers + D1 后端包。`worker/package.json` 定义开发命令，`worker/wrangler.jsonc` 定义部署配置。生产地址为 `https://api.haoo.dpdns.org`。
- 文章页通过 `PUBLIC_API_BASE` 调用阅读量、点赞和评论验证等接口。修改接口或 Access 配置时查阅 `worker/API.md`，修改后端代码时遵循 `worker/AGENTS.md`。
- 修改后端后在 `worker/` 下运行 `npx vitest run && npx tsc --noEmit -p tsconfig.json`。根目录 `tsconfig` 与 `astro check` 排除 `worker/`，静态站 `npm run build` 只构建前端。

## 其他

- `.claude/worktrees/` 是旧 Claude 工作树的完整副本，别在里面改代码；只在仓库根工作。
- 提交信息用英文短句（看 `git log`）。
