# AGENTS.md

面向在本仓库工作的 AI 编码代理（与人工协作者通用）。内容与仓库现状同步维护，发现过期请顺手更新。

## 项目是什么

`theme-switch-animation`：基于浏览器 View Transitions API 的主题切换动画库——15 种 mask 揭示动画
+ `reverse`（`boolean | 'auto'`，接入 11 类：CIRCLE / FAN / RIPPLE / CLOCK_SWEEP / CURTAIN /
SQUARE / RECTANGLE / CIRCLE_BLUR / DIAMOND / TRIANGLE / HEXAGON，逐类观感见 README「🎬 动画类型」表）。

- **发布包就是仓库根**的 `package.json`（exports `.` / `./react` / `./vue` / `./svelte` / `./nuxt` 五个子路径，ESM-only）。
- `packages/{core,react,vue,svelte,nuxt}` 是**私有内部包**（`@theme-switch-animation/*`）：core 框架无关实现
  （types / masks / styles / orchestrate），react / vue / svelte 薄适配，nuxt 模块壳。
- `apps/docs` 文档站（Next.js 静态导出；main 提交命中 `apps/docs/**` / `packages/**` / 根构建配置时，
  由 `deploy-docs.yml` 强推 `docs-release`，触发腾讯云 EdgeOne 构建发布到
  theme-switch-animation.baiwumm.com）。
- `playgrounds/{react,vue,svelte,next,nuxt}` 五个框架的实机试验场。
- 环境：pnpm（`packageManager` 字段为准）。**本地开发要 Node ≥22.13**（开发工具链的硬要求，
  CI 跑 22 / 24 双矩阵）；`engines.node >= 18` 描述的是发布产物消费者的环境，不是开发环境。

## 两条硬技术约束（改 core 前先知道）

1. 转场 = 对 `::view-transition-new(root)` 做 **mask 动画**。WebKit 忽略转场伪元素上的 clip-path
   与 WAAPI，所以只能走 mask；`linear()` 缓动要双 `animation:` 声明降级。
2. **末帧必须完全覆盖**（整平面实心、四角无残留）。观感判据用像素取证
   （`scripts/jitter-lab/`、`scripts/verify-engine.mjs` 的极值线/折点分离口径），不靠肉眼截图下结论。

动画类型**已冻结**（需求方 2026-09-24 决定）：不要提议新增类型；重启门槛与"为什么不再加"见
`docs/animation-roadmap.md` §1 / §4。

## 常用命令

| 用途 | 命令 |
|---|---|
| 门禁四件套 | `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build`（lint 覆盖 `packages/`、`scripts/`、`playgrounds/`；tsc 覆盖 `packages/*/src` 与 `tsconfig.node.json` 工程配置） |
| 文档站 / 试验场 typecheck | `pnpm -C apps/docs typecheck`、各 `playgrounds/*` 的 `pnpm -C <dir> typecheck`（CI 已逐步兜底，见 ci.yml「Typecheck docs & playgrounds」） |
| 单文件测试 / lint | `pnpm vitest run packages/core/src/masks.test.ts`（测试与源码同目录，共 25 个文件，含 `scripts/**/*.test.mjs` 与包级 `index.test.ts`）；`pnpm eslint <file>` |
| 产物校验 | `pnpm verify:package`（build 之后跑；**必须用 `pnpm build`**——postbuild 要拷 nuxt runtime，`npx tsup` 会绕过它） |
| 实机验收 | `pnpm test:acceptance`（一键构建并启动 Next / Vue / Svelte / Nuxt，动态端口 + 本轮构建 marker 后跑 8 个 CDP 脚本；需本机 Chrome，可用 `ACCEPTANCE_CHROME_PATH` 指定）+ CI `browser-evidence`（Playwright Chromium 跑 CIRCLE_BLUR / reverse 首尾帧覆盖、跨标签同步与受控属性暗→亮） |
| CIRCLE_BLUR 末帧像素取证 | `PW_DIR=<pw> pnpm verify:blur-coverage -- --engine=chromium`（末帧 seek 截图取四角/整屏 min alpha，证据落 gitignored 的 `scripts/.blur-coverage-out/`；与 verify-engine / verify-firefox-video 串行不并行） |
| reverse 首尾帧像素取证 | `PW_DIR=<pw> pnpm verify:reverse-terminal -- --engine=chromium [--channel=chrome\|msedge]`（11 类 reverse + 11 类正向对照，CIRCLE / DIAMOND 补大视口与偏心触发点；t=0 整屏 `minAlpha === 0`、t=1 与结算后整屏 `minAlpha === 1`，证据落 gitignored 的 `scripts/.verify-evidence/`；CI `browser-evidence` 已跑） |
| 跨标签页同步验收 | `PW_DIR=<pw> pnpm verify:cross-tab -- --engine=chromium`（同一浏览器上下文两个独立 Page，证据落 `scripts/.verify-evidence/`；判定层单测随 `pnpm test` 跑） |
| 受控模式纯 data-theme 暗→亮验收 | `PW_DIR=<pw> node scripts/verify-controlled-attribute.mjs --engine=chromium`（外部系统只写 `data-theme`、不挂 dark class；分别验证 120ms 异步写 / onChange 内同步写 / 永不写超时跳过，证据落 `scripts/.verify-evidence/`；判定层单测随 `pnpm test` 跑；CI browser-evidence job 已跑） |
| 最低支持版本矩阵（P2-02） | `node scripts/verify-minimum-versions.mjs`（先 `pnpm build`；用 `npm pack` 的真实 tarball 分别实装 React 18.0.0 / Vue 3.0.0 / Svelte 4.0.0 / `@nuxt/kit` 3.0.0 最小工程并运行；证据落 gitignored `scripts/.verify-evidence/compat-minimum.json`；`--only=react18,vue3,svelte4,nuxt3` 单选、`--keep-tmp` 留现场；CI `ci` 的 Node 22 / 24 双矩阵自动跑并上传 `compat-minimum-node-<node>`。Svelte 4 项额外用真实 `svelte-check` 与 `svelte/compiler` 对 Svelte 4 文档 fixture 做正反断言；Nuxt 3 项调真实模块 `setup` 并断言模板 / `prepare:types` / Vite `globalTypeFiles` 注册后用项目内 `tsc` 跑正反断言，不跑完整 `nuxt prepare`） |
| 文档站字体子集重裁 / 覆盖校验 | `pnpm font:subset`（先构建文档站产出最新 `apps/docs/out`，从 git 基线 blob 重裁汉字，输出内容哈希文件名 `maple-mono-cn-regular.<sha256前12位>.woff2`、同步 `globals.css` 的 `src`/`unicode-range`/统计注释，并自动清理 `public/fonts` 下旧哈希或未哈希旧文件、保留 `OFL.txt` 等其他文件）/ `pnpm verify:font-subset`（默认从 CSS `src` url 反推字体文件，校验文件名哈希 == 实际字体 SHA-256 前 12 位、`out` 汉字在 `cmap` 与 `unicode-range` 内、两者集合双向相等、注释统计一致，并核 `out/fonts` 字体字节一致、无旧哈希/未哈希残留且 `out` 构建 CSS 引用该哈希 URL；`apps/docs` 的 `build` 末尾自动执行，CI 与 EdgeOne 部署同源拦截） |
| 发版 | `pnpm changeset` → `pnpm changeset version` → commit → 经 PR 合进 main → 推 `v*` tag |

### 文档站部署（腾讯云 EdgeOne）

- `apps/docs` 走 `next.config.ts` 的 `output: 'export'`，静态产物在 `apps/docs/out`；EdgeOne（Makers）生产环境只关联 `docs-release`，由 workflow 按路径过滤强推后构建发布。
- EdgeOne 构建值：根目录 `/`、安装 `pnpm install --frozen-lockfile`、构建 `pnpm --filter @theme-switch-animation/docs build`、输出目录 `apps/docs/out`、Node 22（开发工具链最低 22.13）。
- 域名 `theme-switch-animation.baiwumm.com` 保持不变，仅 DNS 解析迁至腾讯云；`out/404.html` 作为错误页，目录索引/回退按控制台实际能力配置。
- **只有 docs 变更才构建**：EdgeOne 生产环境的自动部署关不掉，所以生产环境关联专用分支
  `docs-release`（一次性在控制台「环境管理 → 生产 → 关联分支」设置）。`.github/workflows/deploy-docs.yml`
  在 main 的提交命中 `apps/docs/**`、`packages/**` 或根构建配置时，把该提交强推到 `docs-release`，
  EdgeOne 只在那时构建。paths 不能只写 `apps/docs`——它的 build 先跑 `pnpm -w run build`，
  画廊演示直接消费 workspace 包。`edgeone.json` 一类配置文件没有路径过滤字段（只有 install /
  build / output / nodeVersion / redirects / headers），这条能力只能靠分支实现。
- **仍然攒批**：`docs-release` 是强推镜像，一次 workflow run 只产生一次构建；合并依赖 PR 时
  同样攒批，并确认「预览」环境的自动部署是否关闭——PR 分支的推送也会触发预览构建。

### 引擎矩阵（WebKit / Blink / Firefox 实机取证）

- WebKit / Blink：`PW_DIR=<pw> node scripts/verify-engine.mjs --engine=webkit`；
  `--engine=chromium` 配 `--channel=chrome\|msedge` 驱动本机真实安装的浏览器。
- Firefox：`PW_DIR=<pw> FF_WORK_DIR=<out> node scripts/verify-firefox-video.mjs --all-types`
  （截图判据在 Firefox 失效，走录像取证）。
- `<pw>` = playwright@1.63 装在**仓库外稳定路径**（如 `C:/Users/<you>/tools/pw`），浏览器本体在
  `%LOCALAPPDATA%/ms-playwright`；别装 `%TEMP%`，会被系统清扫。`PW_DIR` 填安装根目录
  （脚本按 `<PW_DIR>/node_modules/playwright` 导入）。
- `<out>` = 仓库内 gitignored 的 `scripts/.verify-engine-out`，**必须传绝对路径**（相对路径经
  ffmpeg `cwd` 二次解析会指向不存在的目录，实测 I/O error；脚本会自建该目录含父目录）。
- **两个脚本不并行跑**：verify-engine 启动即清空共享的 `scripts/.verify-engine-out`，
  会端掉 verify-firefox-video 正在用的抽帧目录。
- Git Bash 下传参要 `MSYS2_ARG_CONV_EXCL='*'`。

## 发布链路

- changesets 只管版本号与 CHANGELOG；**发包由 tag 触发的 `.github/workflows/release.yml` 全自动完成**：
  npm Trusted Publishing（OIDC 免密，仓库无任何 secret），**无 GitHub Environment、无人工审批**。
- workflow 取 **tag 指向 commit** 里的那份文件——`release.yml` 的改动必须**先进 main 再打 tag**，
  否则 tag 跑的还是旧版。
- **main 已开分支保护**（2026-11-23 开启，2026-12-25 必需检查扩为 5 项）：必须走 PR、必过 5 项状态检查——
  `lint / typecheck / test / build (node 22)`、`lint / typecheck / test / build (node 24)`、`CodeQL`、
  `changeset coverage`、`browser evidence (chromium)`（`checks` 绑定 GitHub App：GitHub Actions `app_id=15368`、
  CodeQL `app_id=57789`；`strict=false` 不要求合并前先同步最新 main）、禁止 force push 与删除；
  审批数 0（单维护者自合）、管理员可越权应急（enforce_admins=false）、不要求线性历史（保留聚合
  PR 的 merge commit）。另在仓库 ruleset（`27625032`）有 `deletion` / `non_fast_forward` 兜底。**发版 commit（`changeset version` 产物）同样走 PR**，合并后再打
  `v*` tag（轻量 tag，打在合并后的 main 顶端）。
- **发版 commit 放进聚合分支、与内容批同一次合并**：`package.json` 在 `deploy-docs.yml` 的路径
  过滤里，单独为发版开 PR 再合一次 = 多镜像一次 `docs-release`、多一次文档站构建。
- workflow 会校验：tag 在 origin/main 上、`package.json` version 与 tag 一致、`.changeset/` 无未消费条目。
- **PR 门禁**（2026-12-24 起，2026-12-25 改为增量判定）：`ci.yml` 的 `changeset coverage` job 要求
  用户可见改动带**本 PR 相对 merge-base 新增（`git diff --diff-filter=A`）且声明根包
  `theme-switch-animation` major / minor / patch 的 `.changeset/*.md` 条目**——
  从 main 继承的存量 changeset 不抵扣（官方 `changeset status --since` 会把 `packages/*` 归给私有包而跳过，
  故自研判定层 `scripts/lib/changeset-coverage.mjs` 不可替代）。新增条目由 `@changesets/parse`
  从 `HEAD` 读取并解析；私有包、空 frontmatter、`none` 与格式错误都不能替代根包发布声明。
  豁免顺序：`changeset:skip` 标签 → **同仓库** `changeset-release/` 分支 → 版本消费（有顶层 changeset
  被删除 `D` 且根版本号严格提升）→ 纯豁免路径（`docs/`、`apps/docs/`、`scripts/`、工程配置等，
  **`tsup.config.ts` 与 `scripts/copy-nuxt-runtime.mjs` 属用户可见构建配置不豁免**）。判为 `covered`
  后另跑 `changeset status --since=<base>` 校验条目 frontmatter 可解析。
  PR `pull_request.types` 订阅了 `labeled` / `unlabeled` 使打/撤标签自动重跑，但**未订阅 `edited`**——
  仅修改 PR 描述补豁免理由不会自动重跑，需在 Actions 手动 rerun 或推送新 commit。
- 发版后 npm 侧有约 2.5 分钟 packument 延迟，干净安装验版本要加 `--prefer-online`。

## docs/ 约定（2026-09-24 定）

- **docs/ 根目录只放活文档**：文件名固定、不带日期或版本号，长期更新。现有五个：
  `requirements.md`（需求 spec + §10 修订记录 = 全仓唯一的决策日志）、`next-steps.md`
  （**只装还开着的待办**，做完一项删一项；另设 §3 收未立项、受类型冻结约束的 Design candidate）、`animation-roadmap.md`（类型冻结后的存档与重启门槛）、
  `reverse-option-design.md`（reverse 语义规范与实现偏差记录）、`logo-mask-design.md`
  （LOGO_MASK 消毒规则与几何设计草案，推荐口径已确认、未立项）。
- **一次性报告**（阶段汇报、发布冒烟报告等）不进工作树：证据在 git 历史
  （`git log --all -- 'docs/**'`）永远可查；确需就地归档时移入 `docs/archive/` 且**保留原文件名**（改名断链）。
- 文件名一律 kebab-case；发布类一次性报告命名 `release-x.y.z-<主题>-report.md`。
- 决策记录（为什么做 / 为什么不做 / 为什么撤回）写进活文档（requirements §10 或对应文档），
  不只留在 commit message 里；历史报告是事实记录，**绝不改写**。
- **README 双语**：`README.md` 是英文精简版（GitHub 与 npm 默认展示，npm 只渲染这一份），
  `docs/README.zh-CN.md` 是中文全文——英文版只留链接与稳定骨架（安装 / 最小示例 / 类型表 /
  options 表 / 契约），改行为时两份都要改，各自顶部带语言切换（绝对链接：npm 不解析相对路径）。
  0.1.x / 0.2.0 / 0.3.x 迁移章节曾维护在中文版，2026-11-23 按需求方决定整体移除（旧版破坏性变更
  的迁移记录在 CHANGELOG.md 与 git 历史，README 不再承载版本史）。中文版刻意放在 `docs/` 而不是
  仓库根——根目录同时出现 `README.zh-CN.md` 时，npm registry 会把它当成包页 readme（0.6.1 实测
  线上显示 228 行中文版）；挪进 `docs/` 后 `npm pack` 不再收录它，包页才是英文 `README.md`。
  `docs/` 根目录因此多一个常驻文件，属刻意例外。

## 代码与提交风格

- 注释密度高是刻意的：写"为什么"和约束（尤其动画观感上反直觉的结论），不写"这行做了什么"。
- commit message 走 conventional commits + scope，中文主题：`fix(core): …`、`docs(next-steps): …`。
- **AI 参与的提交必须带 trailer**：正文后空一行追加连续的 trailer 块，`Co-authored-by: <产品名>
  <registry 邮箱>`（GitHub 只解析这一行，它决定多人作者与 Contributors 归属），模型名只进
  `Assisted-by: <产品名>:<模型名>`；身份按**实际运行本次会话的产品**匹配 `ai-commit-trailer` skill
  的 `references/agents.json`，不得照抄其它产品；纯人工改动不加 trailer。格式、身份表与校验流程以
  该 skill 为唯一规范，本文件不重复其定义。
- 提交前用该 skill 的 `scripts/normalize.mjs check --message <文件>` 自检，**exit 0 才算通过**
  （`fix --write` 可自动归位 trailer）；`check --range` 报出的历史提交只报告、不重写——改写已推送
  历史是另一次显式决定。
- 根 `eslint` 管 `packages/`、`scripts/` 与 `playgrounds/`；`apps/docs` 用自己的 biome
  （`pnpm -C apps/docs lint`，存量诊断已于 2026-11-03 收敛转绿，保持常绿、新诊断即修）。typecheck 盲区已由 CI 补位：
  `ci.yml` 的「Typecheck docs & playgrounds」步逐目录跑 `apps/docs` + 五个 playground 的
  `typecheck`（根 `tsc --noEmit` 只覆盖 `packages/*/src`）；改完文档站在本地仍应跑
  `pnpm -C apps/docs typecheck` 与 `pnpm -C apps/docs lint`，不必再等 CI 报红。
