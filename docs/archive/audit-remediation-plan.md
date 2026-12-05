# 审计整改开发计划（2026-12-04 审计）

> **已归档（2026-12-05）**：本文件是 [`audit-2026-12-04-report.md`](./audit-2026-12-04-report.md)
> 的执行清单——审计报告是一次性事实记录、**不随后续修复改写**，修复进度只记在这里。
> 文件名固定、不带日期或版本号；41 项全部完成后已移入 `docs/archive/` 并**保留原文件名**（改名断链）。

- **来源**：2026-12-04 全仓只读审计（0 阻断 / 6 严重 / 15 中等 / 12 低 / 10 建议）
- **基线**：`9d4205a`（`HEAD == origin/main`），`package.json` version `0.7.0`
- **当前状态**：**41 / 41 项已完成**（2026-12-05 全部完成并归档）

---

## 0. 执行规约（每次动手前先读）

### 0.1 逐项推进

1. **一次只做一项**。做完一项 → 勾选 `[x]` → 单独 commit → 再开始下一项。
   不把多项塞进同一个 commit（`AGENTS.md` 要求「每完成一项就打钩，再进行下一项」）。
2. **不推送**。commit 后停在本地；推送需要维护者的显式指令。
   `main` 已开分支保护（必须走 PR、禁止 force push），但**当前阶段不涉及推送**，故也不建分支。
3. **勾选时机**：只在**验证方式已跑通**后勾选。跑不通就改成 `[~]`（进行中 / 阻塞）并在条目下写原因，
   不要靠「应该没问题」勾选。
4. **中途发现新问题**：按同一格式追加条目（编号接在同优先级末尾），不要塞进已有条目里。
5. **本计划不覆盖动画类型的新增**——类型已冻结（2026-09-24 决定），`docs/animation-roadmap.md`
   §1 / §4 是唯一依据。

### 0.2 每项的完成判据

| 项的类型 | 判据 |
|---|---|
| 改 `packages/*/src` | `pnpm lint` + `pnpm typecheck` + `pnpm test` 全绿；涉及发布产物的还要 `pnpm build` + `pnpm verify:package`（**必须用 `pnpm build`**，postbuild 要拷 nuxt runtime，`npx tsup` 会绕过它） |
| 改 `apps/docs` | `pnpm -C apps/docs typecheck` + `pnpm -C apps/docs lint` 全绿；改了构建相关再跑 `pnpm -C apps/docs build` |
| 改 `playgrounds/*` | 对应 `pnpm -C playgrounds/<dir> typecheck` 全绿 |
| 改 `scripts/` | `pnpm lint`（根 eslint 覆盖 `scripts/`）；需实机的项按条目里写的验证方式单独跑 |
| 改 `.github/workflows/` | 只做 YAML 语法与路径核对；不本地跑 Actions |

### 0.3 changeset 规则

- **需要 changeset**：改动了 `packages/{core,react,vue,nuxt}/src` 的**运行时行为或类型**、
  根 `package.json` 的 `exports` / `peerDependencies` / `files`、或发布产物的内容
  （`scripts/copy-nuxt-runtime.mjs` 属于此类——它决定 `dist/nuxt-runtime` 的内容）。
  → `pnpm changeset`（patch / minor 按条目里标注），条目内写明。
- **不需要 changeset**：只改 `docs/`、根 `README.md`、`.github/`、`apps/docs`、`playgrounds/`、
  `scripts/`（除 `copy-nuxt-runtime.mjs` 外）、`pnpm-workspace.yaml`、`pnpm-lock.yaml`。
- **本计划不执行发版**：`pnpm changeset version` 与打 `v*` tag 不在范围内。
  累积的 changeset 条目在全部做完后由维护者决定何时消费。

### 0.4 commit 规范

- conventional commits + scope，中文主题：`fix(core): …`、`docs(audit): …`、`chore(ci): …`。
- **AI 参与的提交必须带 trailer**：`Co-authored-by: <产品名> <registry 邮箱>`（GitHub 只解析这一行，
  决定多人作者与 Contributors 归属）+ `Assisted-by: <产品名>:<模型名>`（模型名只进这一行，
  不得写进 `Co-authored-by` 的名字里）。身份按**实际运行本次会话的产品**匹配
  `ai-commit-trailer` skill 的 `references/agents.json`，不得照抄其它产品。
- 提交前用 `node "$SKILL_DIR/scripts/normalize.mjs" check --require-assisted-by --message "$GIT_DIR/COMMIT_TRAILER_MSG"`
  自检，**exit 0 才算通过**；`fix --write` 可自动归位 trailer。
- 纯人工改动不加 trailer。

### 0.5 两条硬技术约束（改 core 前必读，见 `AGENTS.md`）

1. 转场 = 对 `::view-transition-new(root)` 做 **mask 动画**。WebKit 忽略转场伪元素上的 clip-path
   与 WAAPI，所以只能走 mask；`linear()` 缓动要双 `animation:` 声明降级。
2. **末帧必须完全覆盖**（整平面实心、四角无残留）。观感判据用像素取证
   （`scripts/jitter-lab/`、`scripts/verify-engine.mjs`），不靠肉眼截图下结论。

> 本计划中**没有任何一项需要改动 mask 几何或缓动曲线**——P0-1 改的是 Nuxt 声明文件的导出面，
> P1-3 ~ P1-6 改的是错误处理 / 输入校验 / 同步协议 / 观察器生命周期，均不触碰末帧覆盖性。
> 即便如此，任何 `packages/core/src/masks.ts` 的改动仍须过引擎矩阵（见 §0.2 与 `AGENTS.md`）。

---

## 1. 优先级总表

| 优先级 | 编号 | 项 | 来源 | changeset | 状态 |
|---|---|---|---|---|---|
| P0 | P0-1 | Nuxt 运行时 d.ts 改白名单导出 + 补产物断言 | S-1 + M-9 + L-3 | patch | ✅ |
| P0 | P0-2 | 修正 `finished` reject 语义的四处矛盾声明 | S-2 | 不需要 | ✅ |
| P0 | P0-3 | 修正中文 README 主入口导入 `useThemeAnimation` 的错误 | S-3 | 不需要 | ✅ |
| P0 | P0-4 | 修正文档站 Vue / Nuxt 快速开始样例 | S-4 | 不需要 | ✅ |
| P0 | P0-5 | 拆分 jitter-lab `--direction` 的两种语义 | S-5 | 不需要 | ✅ |
| P1 | P1-1 | 先合 PR #22，再评估 tar 8 override | S-6 | 不需要 | ✅ |
| P1 | P1-2 | CI 补 `verify:package` / `apps/docs lint` / `apps/docs build` | M-5 | 不需要 | ✅ |
| P1 | P1-3 | 降级路径 `finished` 补错误处理（同步抛错转 rejection） | M-1 | patch | ✅ |
| P1 | P1-4 | `animationType` / `easing` 加输入校验 + 修正 `SECURITY.md` | M-2 | patch | ✅ |
| P1 | P1-5 | `waitForThemeSync` 收紧观察属性与判定条件 | M-3 | patch | ✅ |
| P1 | P1-6 | React / Vue 适配层在模式切换时停止 `observeThemeClass` | M-4 | patch | ✅ |
| P1 | P1-7 | 修复推送后新出现的非 tar Dependabot 告警 | 2026-12-05 告警刷新 | 不需要 | ✅ |
| P2 | P2-1 | `test:acceptance` 三处假绿（断言 / 注释 / 仿真还原） | M-6 | 不需要 | ✅ |
| P2 | P2-2 | 补 `@nuxt/schema` 为 optional peerDependency | M-7 | patch | ✅ |
| P2 | P2-3 | `exports` 补 `default` 条件 + 顶层 `main` / `types` 回退 | M-8 | patch | ✅ |
| P2 | P2-4 | 修正文档与注释的脱节（roadmap / masks.ts / jsdom 31 / 参数计数） | M-10 | 不需要 | ✅ |
| P2 | P2-5 | `apps/docs` 分步开启 `strict` | M-11 | 不需要 | ✅ |
| P2 | P2-6 | 1.77MB 字体加 preload（+ 中期拆子集） | M-12 | 不需要 | ✅ |
| P2 | P2-7 | 文档站两处 JS 平滑滚动遵守 `prefers-reduced-motion` | M-13 | 不需要 | ✅ |
| P2 | P2-8 | 画廊 22 个 `radiogroup` 补 accessible name | M-14 | 不需要 | ✅ |
| P3 | P3-1 | pnpm 配置三处脱节（autoInstallPeers / engines.pnpm / 过期 exclude） | M-15 | 不需要 | ✅ |
| P3 | P3-2 | `isDevEnvironment` 三处重复收敛到 core 并导出 | L-1 | patch | ✅ |
| P3 | P3-3 | `blurMaskCache` 加 LRU 上限 | L-2 | patch | ✅ |
| P3 | P3-4 | `duration` 的 CSS 侧与定时器侧 sanitize 统一 | L-4 | patch | ✅ |
| P3 | P3-5 | `QR_GRID_CELL_PX` 与 `CELL_SIZE_DEFAULT` 单一来源 | L-5 | patch | ✅ |
| P3 | P3-6 | `apps/docs` 两个零引用依赖 + `components.json` 死别名 | L-7 | 不需要 | ✅ |
| P3 | P3-7 | `.gitignore` 补 `.env*` / `.freebuff/` / `.screenshots/` | L-8 | 不需要 | ✅ |
| P3 | P3-8 | 新增 `tsconfig.node.json` 覆盖工程配置文件 | L-9 | 不需要 | ✅ |
| P3 | P3-9 | 根 eslint 末块补 `files` 限定 + `.vue` 归属明确 | L-10 | 不需要 | ✅ |
| P3 | P3-10 | 三个内置 HTTP server 的路径校验改 `relative()` | L-11 | 不需要 | ✅ |
| P3 | P3-11 | `cdp-lib.mjs` 的 `send` 补超时与 `onclose`、重试统一 | L-12 | 不需要 | ✅ |
| P3 | P3-12 | `apps/docs/tsconfig.json` 的 `exclude` 补 `.next` | L-6 | 不需要 | ✅ |
| P3 | P3-13 | README 双语不对称项对齐 + 零参签名修正 | A-1 + A-2 | 不需要 | ✅ |
| P3 | P3-14 | `AGENTS.md` / `CONTRIBUTING.md` 的自相矛盾与 CI 措辞 | A-3 + A-4 | 不需要 | ✅ |
| P3 | P3-15 | `docs/reverse-option-design.md` 的死引用与非导出名 | A-5 | 不需要 | ✅ |
| P3 | P3-16 | `playgrounds/{react,vue}` 的 `build` 补 `pnpm -w run build` | A-7 | 不需要 | ✅ |
| P3 | P3-17 | `playgrounds/next/tsconfig.json` 的死 `paths` | A-8 | 不需要 | ✅ |
| P3 | P3-18 | `apps/docs` 的 `preview` 脚本固定 `serve` 版本 | A-9 | 不需要 | ✅ |
| P3 | P3-19 | `.gitattributes` 补二进制后缀前瞻条目 | A-10 | 不需要 | ✅ |
| P3 | P3-20 | 复核 `overrides` 上游是否已放开范围 | A-6 | 不需要 | ✅ |
| P3 | P3-21 | README Vue 快速开始补显式导入 | 最终文档漂移复核 | 不需要 | ✅ |

**统计**：P0 × 5 / P1 × 7 / P2 × 8 / P3 × 21 = **41 项**（覆盖审计报告的 6 严重 + 15 中等 + 12 低
+ 10 建议 = 43 条，合并了三处同源项：S-1+M-9+L-3 → P0-1、A-1+A-2 → P3-13、A-3+A-4 → P3-14；
另补 1 项最终文档漂移复核与 1 项推送后新告警）。

---

## 2. P0 — 已发布即生效 / 硬约束验证能力

> **P0 的共同特征**：这 5 项**不需要任何触发条件**——npm 上的 `0.7.0` 消费者或文档站读者已经会遇到
> （P0-1 ~ P0-4），或硬约束 #2 的像素取证工具链无法按自己的文档运行（P0-5）。
> 其中 P0-2 / P0-3 / P0-4 / P0-5 是**零行为变更**的文档 / 样例 / 脚本修复。

### - [x] P0-1 · Nuxt 运行时 d.ts 改白名单导出 + 补产物断言

**来源**：S-1（严重）+ M-9（中等）+ L-3（低）——三项同源，一起做。

**问题**

- `dist/nuxt-runtime/composables/index.d.ts`（已随 `0.7.0` 发布）存在 TS2484 重复导出：
  `UseThemeAnimationOptions` / `UseThemeAnimationResult` 各被导出两次（顶层声明 + `export type {}` 转发）。
- 同文件 `:670` 泄漏 10 个 rollup 压缩别名：`C` `G` `I` `M` `Q` `R` `a4` `a6` `a7` `l`。
- 同文件 `grep -c "^export"` = **134**，而同目录 `index.mjs` 只有 **6** 个值导出——`Point` / `Size` /
  `RectProvider` 这类极常见名字被导出成全局自动导入候选；`export declare const SLAT_WIDTH_DEFAULT = 72`
  这类**运行时并不存在**的值声明会被 unimport 当作可自动导入的值，用户一用就是 Vite 运行时
  `does not provide an export named`。
- 根因：`scripts/copy-nuxt-runtime.mjs:57` 的过滤正则
  `/^export \{.*\}(?: from ['"].*['"])?;?$/` 只匹配 `export {`，**不匹配 `export type {`**。
- `scripts/verify-package.mjs` 只查「文件存在 + 不越界」（`:19-27` 只取 `entry.types` / `entry.import`，
  `:29-39` 的 `ALLOWED_PREFIXES = ['dist/']` 放行一切），三处都拦不住。

**修复方案**

1. `scripts/copy-nuxt-runtime.mjs` 改为**白名单导出**：只保留
   `packages/nuxt/src/runtime/composables/index.ts` 声明的那组名字（值 6 个：
   `SKIP_TRANSITION` / `THEME_STORAGE_KEY` / `ThemeAnimationDirection` / `ThemeAnimationType` /
   `observeThemeClass` / `useThemeAnimation`；类型 5 个），其余内联声明**去掉 `export` 前缀**。
   - 白名单之外的 `export {` / `export type {` 转发行**整行丢弃**（同时解决别名泄漏）。
   - 让 `packages/nuxt/src/runtime/composables/index.ts` 成为唯一意图来源——当前它从不参与构建
     （`copy-nuxt-runtime.mjs:78-79` 复制的是 `dist/vue.mjs`），已经与产物出现偏差。
2. `scripts/verify-package.mjs` 增加三条产物断言（防回归）：
   - `dist/nuxt-runtime/composables/index.d.ts` 不得出现 `export type {`；
   - 同文件不得出现单/双字母导出名；
   - 同文件 `export declare const` / `export declare function` 的名字 ⊆ 同目录 `index.mjs` 的导出名。
   同时把 `:19-22` 改成遍历 `Object.values(entry)`（为 P2-3 补 `default` 条件铺路）。
3. 若白名单化后类型声明需要引用 core 的 `ThemeAnimationOptions` 等名字，改成在 d.ts 内**内联声明**
   而非 re-export（保持自包含——这是 `copy-nuxt-runtime.mjs` 现有策略的前提）。

**涉及文件**

- `scripts/copy-nuxt-runtime.mjs`（主改）
- `scripts/verify-package.mjs`（加断言）
- 可能需微调 `packages/nuxt/src/runtime/composables/index.ts`（作为白名单来源）

**风险**

- 中。白名单是**收窄**导出面，若 Nuxt 模块的运行时实际依赖某个当前被导出的名字（如 core 的
  `getTriggerCenter`），收窄会破坏自动导入。**必须在改完后跑 `pnpm build` + `pnpm verify:package` +
  `playgrounds/nuxt` 的实机验证**（`playgrounds/nuxt typecheck` 会写盘、且需 dev server，放在
  验证方式里单独说明）。
- `packages/core/src/index.test.ts:7-134` 用 `Object.keys(core).sort()` 精确钉住 core 导出面——
  本项**不动 core 导出面**，无需改该测试。

**验证方式**

```bash
pnpm build                       # 必须用 pnpm build（postbuild 拷 nuxt runtime）
pnpm verify:package
grep -n "^export type {" dist/nuxt-runtime/composables/index.d.ts      # 应无输出
grep -c "^export" dist/nuxt-runtime/composables/index.d.ts             # 应从 134 降到白名单规模
# 不带 --skipLibCheck（带了就完全跳过 .d.ts 自身检查、恒 exit 0）
./node_modules/.bin/tsc --noEmit --target es2020 --moduleResolution bundler --module esnext --strict \
  dist/nuxt-runtime/composables/index.d.ts                             # 应 exit 0（当前是 2 条 TS2484）
```

- 运行时：在 `playgrounds/nuxt` 里写一行 `const x = SLAT_WIDTH_DEFAULT` 观察是否报错
  （当前预期会炸，修好后应报「未定义」而非「does not provide an export named」——即 unimport 不再
  注册它）。此步需 dev server，属实机验收。

**changeset**：**需要（patch）**——改动的是已发布产物的内容。
建议条目：`.changeset/` 下加一条 patch，说明「修复 `theme-switch-animation/nuxt` 类型声明的重复导出
（TS2484）与压缩别名泄漏，并把自动导入面收窄到模块实际声明的 6 值 + 5 类型」。

---

### - [x] P0-2 · 修正 `finished` reject 语义的四处矛盾声明

**来源**：S-2（严重）

**问题**

`runThemeTransition` 在非跳过类错误上会 `throw error`（让 `finished` reject），
`orchestrate.dom.test.ts:783-794` 的用例名与断言都固化了这个行为：
`it('domUpdate 抛错：立即移除样式，finished reject 原错误')` +
`await expect(result.finished).rejects.toBe(error)`。
但四处文档向用户承诺「不会 reject」：

- `packages/react/src/index.ts:41`
- `packages/vue/src/index.ts:38`
- `README.md:62`（`it never rejects`）
- `docs/README.zh-CN.md:68`（「降级时立即结算，不会 reject」）

`orchestrate.ts:286` 挂的 `finished.catch(() => {})` 只消除全局 `unhandledrejection` 噪音，
**不改变 `finished` 本身仍会 reject**。按文档写 `await finished` 而不加 `try/catch` 的用户，
遇到真实错误时会被未捕获的 rejection 打中。

**修复方案**（推荐 ①，纯文档、零行为变更）

① 改文档为事实描述：
「除转场被跳过（AbortError）外，`finished` 会 reject；库内已挂静默 catch 避免全局
`unhandledrejection` 噪音，但显式 `await` 仍需自行捕获。」四处同步。
② 备选：core 侧改为永不 reject（把非跳过错误也吞掉并记录）。**不推荐**——会削弱 `domUpdate` 抛错的
可观测性，且需同步改 `orchestrate.dom.test.ts:783-794`（那是把 reject 当契约固化的测试）。

**涉及文件**：`packages/react/src/index.ts`、`packages/vue/src/index.ts`、`README.md`、
`docs/README.zh-CN.md`

**风险**：低。改的是 JSDoc 与文档措辞，运行时行为完全不变。
注意 `packages/react/src/index.ts:41` / `packages/vue/src/index.ts:38` 是 JSDoc，改动会进
`dist/react.d.ts` / `dist/vue.d.ts`，但不影响类型与行为。

**验证方式**

- 读 `packages/core/src/orchestrate.ts:263-288` 与
  `packages/core/src/orchestrate.dom.test.ts:783-794` 确认 reject 是被测试固化的**预期行为**；
- `pnpm vitest run packages/core/src/orchestrate.dom.test.ts` 应绿（证明行为未变）；
- `grep -rn "never rejects\|不会 reject" README.md docs/README.zh-CN.md packages/react/src packages/vue/src`
  应零命中。

**changeset**：**不需要**——纯注释 / 文档，无运行时行为变化。
（若采纳备选 ② 则**需要 patch**，且要改 `orchestrate.dom.test.ts`。）

---

### - [x] P0-3 · 修正中文 README 主入口导入 `useThemeAnimation` 的错误

**来源**：S-3（严重）

**问题**

`docs/README.zh-CN.md:40-44` 的安装小节写「React / Vue / Next.js 从主入口导入」，但主入口
`theme-switch-animation`（`dist/index.mjs`）只导出 core 的框架无关 API——`packages/core/src/index.ts`
全文 146 行无 `useThemeAnimation`，`packages/core/src/index.test.ts:7-134` 用
`Object.keys(core).sort()` 精确钉住导出面，其中也没有它。
`useThemeAnimation` 只在 `./react` 与 `./vue` 子路径上。照做的用户会得到
`SyntaxError: The requested module does not provide an export named 'useThemeAnimation'`。

**修复方案**

把这句改为：

> React / Next.js 从 `theme-switch-animation/react` 导入，Vue 从 `theme-switch-animation/vue` 导入，
> Nuxt 3+ 走模块自动导入（无需 import）。

与同文件后文的三个示例对齐（英文版 `README.md` 的最小示例本来就用的是正确的
`from 'theme-switch-animation/react'`，是中文版这句概括写错了）。

**涉及文件**：`docs/README.zh-CN.md`

**风险**：极低。纯文档。

**验证方式**

- `grep -n "useThemeAnimation" packages/core/src/index.ts` 应零命中（证明主入口确实不导出它）；
- `node -e "import('theme-switch-animation').then(m=>console.log('useThemeAnimation' in m))"`
  应输出 `false`（需先有 `dist/`；当前 `dist/` 是 2026-11-24 的历史产物，够用）；
- 改完后通读 `docs/README.zh-CN.md:30-60`，确认安装小节与三个示例不再自相矛盾。

**changeset**：**不需要**——`docs/README.zh-CN.md` 不进发布包
（`files: ["dist"]`，且 npm 只渲染根 `README.md`）。

---

### - [x] P0-4 · 修正文档站 Vue / Nuxt 快速开始样例

**来源**：S-4（严重）

**问题**

`apps/docs/components/landing/quick-start.tsx`：

- `:94`（Vue 样例）— `<button :ref="(el) => (triggerRef = el)" @click="toggleTheme">`
- `:115`（Nuxt 样例）— 同一写法；且 `:106-118` 整段只有 `nuxt.config.ts` + `<template>`，
  **无 `<script setup>`、无 `useThemeAnimation()` 调用**——模板里直接用了三个未声明标识符。

库侧类型是 `triggerRef: Ref<T | null>`（`packages/vue/src/index.ts:33`，产物 `dist/vue.d.ts:8`），
必须写 `triggerRef.value = el`。两重失败：

1. `const { triggerRef } = useThemeAnimation(...)` 解构出的是 `const`，赋值在运行时抛
   `TypeError: Assignment to constant variable`（TS 报 TS2588 / TS2632）；
2. 即使绕过编译，`useThemeAnimation` 内部读的是 `triggerRef.value`，永远是 `null` → 库拿不到
   `getBoundingClientRect()`，CIRCLE 等中心扩散类动画**静默回落到视口中心**
   （与 `theme-toggle.tsx:18-20` 注释描述的失败模式一致）。

这是文档站转化漏斗最上游的错误——用户复制即失败。

**修复方案**

1. Vue / Nuxt 样例照抄 playground 的 `setTrigger` 桥接函数：

   ```vue
   <script setup lang="ts">
   const { triggerRef, toggleTheme, isDark } = useThemeAnimation({ animationType: 'circle' })
   const setTrigger = (el: Element | ComponentPublicInstance | null) => {
     triggerRef.value = (el as HTMLButtonElement | null) ?? null
   }
   </script>

   <template>
     <button :ref="setTrigger" @click="toggleTheme">...</button>
   </template>
   ```

   正确写法见 `playgrounds/vue/src/ThemeButton.vue:95-105` 与
   `playgrounds/nuxt/components/ThemeButton.vue:105-107`。
2. Nuxt 样例补上 `<script setup>` 段（`useThemeAnimation` 是自动导入，无需 import），与
   `packages/nuxt/src/runtime/composables/index.ts:9` 对齐。
3. **顺带（可选）**：把「代码样例语义正确性」补进 `AGENTS.md` 的门面清单——现有清单只覆盖计数与
   类型名，没覆盖样例能否跑通。若采纳，与 P3-14（`AGENTS.md` 自相矛盾）合并到同一个 commit 更省事。

**涉及文件**：`apps/docs/components/landing/quick-start.tsx`（+ 可选 `AGENTS.md`）

**风险**：低。改的是文档站展示的代码字符串，不改库行为。
风险点是样例里的类型断言 `el as HTMLButtonElement | null` 需与 Vue 的模板 ref 类型兼容——
playground 已有可运行版本可对照。

**验证方式**

- 静态：把样例粘进 `playgrounds/vue` 跑 `pnpm -C playgrounds/vue typecheck`（只读
  `vue-tsc --noEmit`）——改前应复现 TS2588 / TS2632，改后应通过。
- `pnpm -C apps/docs typecheck` + `pnpm -C apps/docs lint` 全绿。
- 运行时回落视口中心需浏览器实测（属实机验收，非本项完成判据）。

**changeset**：**不需要**——`apps/docs` 不进发布包。

---

### - [x] P0-5 · 拆分 jitter-lab `--direction` 的两种语义

**来源**：S-5（严重）

**问题**

`scripts/jitter-lab/run.mjs` 把 `--direction` 一个 flag 用于两种语义：

- 语义 A（决定起始主题）：`:258` `const direction = String(args.direction ?? 'collapse')`、
  `:322` `const startTheme = direction === 'collapse' ? 'dark' : 'light'`
- 语义 B（透传给 lab 当蒙版方向）：`:353`
  `if (args.direction) startOpts.push(\`direction: ${JSON.stringify(String(args.direction))}\`)`
  ——**无白名单**

`scripts/jitter-lab/lab.html:209-214` 的 `resolveDirection` 白名单是
`['ltr','rtl','ttb','btt']`，未知值 `throw`；`:240` 在 `start()` 内**无条件**调用。
消费点在 `run.mjs:634`（live 模式）与 `:668`（默认 seek 模式）。

仓库内**全部 3 处**文档用法都传 `--direction=expand`，在默认 seek 模式下必然抛
`未知方向 "expand"`：`scripts/jitter-lab/run.mjs:10`、`:12`、**`docs/next-steps.md:25`**。

更危险的**反向**是静默错误：传 `--direction=ltr` 时 `startTheme` 被算成 `'light'`
（因为 `'ltr' !== 'collapse'`），起始主题从「收起」变成「扩散」却不报错——跑出来的基线帧是错分支的。

jitter-lab 是硬约束 #2（末帧必须完全覆盖）唯一的像素取证实验台；`docs/next-steps.md` 里
「系统缩放 125% / 150% 待排查」项的**规定排查命令**也在此列——该待办目前实际上无法按文档执行。

**修复方案**（二选一，推荐 ①）

① 拆成两个 flag：
   - `--direction` 只保留 `collapse` / `expand`（决定起始主题），并加白名单校验；
   - 新增 `--mask-direction`（`ltr` / `rtl` / `ttb` / `btt`）传给 lab。
   同步 3 处文档用法（`run.mjs:10`、`:12`、`docs/next-steps.md:25`）。
② 最小改动：在 `run.mjs:353` 加白名单 `['ltr','rtl','ttb','btt'].includes(args.direction)` 才透传，
   否则只作用于语义 A。**但这会留下 `--direction=expand` 时 lab 收到 undefined 的隐式行为**，
   仍需在文档里说明清楚——不如 ① 干净。

**涉及文件**：`scripts/jitter-lab/run.mjs`（+ 头部用法注释）、`docs/next-steps.md`（第 25 行命令）

**风险**：低。jitter-lab 是取证工具、不进发布包、不参与门禁四件套。
风险点是**静默错误**那一侧：改完要确认 `--direction=ltr` 不再被误算成「扩散」起始主题。

**验证方式**（需实机 Chrome，非只读）

```bash
# 改前（复现崩溃）
node scripts/jitter-lab/run.mjs --direction=expand --dsf=1
# 预期：lab.html 抛「未知方向 "expand"」

# 改后
node scripts/jitter-lab/run.mjs --direction=expand --dsf=1          # 应正常输出基线帧 + seek 轨迹
node scripts/jitter-lab/run.mjs --direction=collapse --dsf=1        # 同上，起始主题为 dark
node scripts/jitter-lab/run.mjs --direction=collapse --mask-direction=rtl --dsf=1   # 蒙版方向生效
```

- `pnpm lint`（根 eslint 覆盖 `scripts/`）应绿。
- 复核：`grep -n "direction" scripts/jitter-lab/run.mjs` 的头部用法注释与实际行为一致。

**changeset**：**不需要**——`scripts/` 不进发布包。

---

## 3. P1 — 仓库端安全欠账 / CI 盲区 / core 的错误处理与输入校验

### - [x] P1-1 · 先合 PR #22，再评估 tar 8 override

**来源**：S-6（严重）

**问题**

- 10 条 open Dependabot 告警（8 high + 2 medium），全为 `tar@7.5.22`。
- 仓库唯一的 tar PR（**#22**，升到 7.5.24，MERGEABLE / CI 双矩阵绿 / CodeQL NEUTRAL /
  GitGuardian SUCCESS）只修其中 1 条；其余 9 条的 `first_patched_version` 是 `8.0.0`。
- 上游 `@mapbox/node-pre-gyp@2.0.3` 声明 `"tar": "^7.4.0"`，**不加 pnpm override 装不上 8.x**。
- 8 次「Dependabot Updates」运行因 `pull_request_exists_for_security_update` 失败。
- **影响范围仅限仓库自身的开发 / CI 环境**：`tar` 是构建期传递依赖
  （`@vercel/nft@1.11.0` → `@mapbox/node-pre-gyp@2.0.3` → `tar@7.5.22`）；发布包零运行时依赖
  （根 `package.json` 无 `dependencies`、`files: ["dist"]`），**消费者不受影响**。

**修复方案**（分两步）

**第一步（低风险，必做）**：合 PR #22。
→ 消 1 条告警；让 Dependabot Updates 停止失败（错误原因是「安全更新 PR 已存在」）。
⚠️ **合并 PR 属于「推送」动作，需要维护者显式指令**——本计划执行阶段只做本地改动，
PR 合并由维护者自己操作或在明确授权后执行。

**第二步（需实测）**：在 `pnpm-workspace.yaml` 的 `overrides` 加 `tar@7: ^8.0.0`
（与现有 `minimatch@10: ^11.0.1` / `glob@13: ^14.0.2` 同款写法），把 7.x 全量抬到 8.x。
- **风险点**：`@mapbox/node-pre-gyp@2.0.3` 是否兼容 tar 8 的 API。tar 8 有 breaking change。
  必须在分支上跑 `pnpm install` + 四件套（`lint` / `typecheck` / `test` / `build`）验证。
- **退路**：若 tar 8 不兼容，给这 9 条告警写 dismissal 说明（如同 CodeQL #2/#3/#4 的处理方式），
  把理由记进 `docs/requirements.md` §10（决策记录的唯一位置）。

**涉及文件**：`pnpm-workspace.yaml`（第二步）、`pnpm-lock.yaml`（重生成）

**风险**：第一步无风险；第二步中（node-pre-gyp 兼容性未知）。

**验证方式**

```bash
gh api repos/baiwumm/theme-switch-animation/dependabot/alerts \
  --jq '[.[]|select(.state=="open")]|length'          # 目标 0
gh run list --workflow=dependabot.yml --limit 10        # 不应再有 failure

# 第二步
pnpm install --frozen-lockfile                          # override 生效后应能解析出 tar@8
pnpm lint && pnpm typecheck && pnpm test && pnpm build  # 四件套全绿
pnpm why -w tar                                         # 确认只剩 8.x
```

2026-12-05 完成：PR #22 已合并（merge commit `3b391ef`），本地整合后新增
`tar@7: ^8.0.0` override，解析到 `tar@8.1.2`；frozen install、四件套与 `verify:package`
全绿。推送 `624be31` 后 CI 双矩阵通过，Dependabot tar 告警从 20 条刷新为 **0**。
推送后新出现的 7 条非 tar 告警另记 P1-7。

**changeset**：**不需要**——`tar` 是构建期传递依赖，发布包零运行时依赖。
（第二步会改 `pnpm-lock.yaml`，但不影响 `dist/` 内容。）

---

### - [x] P1-2 · CI 补 `verify:package` / `apps/docs lint` / `apps/docs build`

**来源**：M-5（中等）

**问题**

`ci.yml:39-65` 覆盖 Lint（根 eslint）/ Typecheck / Test / Build（根 tsup）/
Typecheck docs & playgrounds。**三项不在 CI 里**：

1. `pnpm verify:package`（产物校验）——只在 `release.yml:88-91` 跑，即**打 tag 那一刻**才暴露
   `files` / `exports` / `dist` 布局的破坏性改动。
2. `pnpm -C apps/docs lint`（biome）——`eslint.config.js:14-15` 明确把 `apps/docs/**` 排除在根 eslint 外，
   `AGENTS.md:117-121` 描述为「保持常绿」——是承诺而非机制。
3. `pnpm -C apps/docs build`（静态导出）——合并后由 EdgeOne 执行，PR 不变红。

`ci.yml:54-55` 的注释已记录过同类教训（「v1.15 该盲区已致两起文档站编译/运行错误」），
当时只补了 typecheck，**没补 lint 与 build**——盲区从 typecheck 转移到了 build。

**修复方案**

在 `ci.yml` 的 Build 之后加三步：

- `pnpm verify:package`（纯 `npm pack --dry-run`，无副作用）
- `pnpm -C apps/docs lint`（biome 纯静态检查）
- `pnpm -C apps/docs build`（成本约 1–2 分钟）

若额度敏感，第三步可用 `paths` 过滤，只在命中 `apps/docs/**` / `packages/**` / 根构建配置时跑
（与 `deploy-docs.yml:20-27` 的 paths 一致）。

**涉及文件**：`.github/workflows/ci.yml`

**风险**：低。三步本地均已验证为绿（本次审计确认）。
风险点是 `apps/docs build` 依赖 `pnpm -w run build` 的产物（画廊演示直接消费 workspace 包），
需确认 CI 里 Build 步骤在前。

**验证方式**

- 本地先跑一遍三项确认当前绿：`pnpm build && pnpm verify:package && pnpm -C apps/docs lint && pnpm -C apps/docs build`
- 改完后核对 YAML 语法与步骤顺序（不本地跑 Actions）。

**changeset**：**不需要**——`.github/` 不进发布包。

---

### - [x] P1-3 · 降级路径 `finished` 补错误处理（同步抛错转 rejection）

**来源**：M-1（中等）

**问题**

`packages/core/src/orchestrate.ts:167-169` 的降级分支（SSR / 无 `startViewTransition` /
`prefers-reduced-motion`）：

```ts
return { animated: false, finished: Promise.resolve(domUpdate()).then(() => undefined) }
```

既没挂静默 catch，也没包 try/catch。而 `Promise.resolve(domUpdate())` 中的 `domUpdate()` 在
`Promise.resolve` **之前**求值——**同步抛错直接穿透函数**，调用方 `runThemeTransition(...)` 本身抛异常，
拿不到 `{ animated: false, finished }` 这个返回值。异步抛错则变成无人消费的 unhandled rejection。

动画路径 `:286-288` 有三重 `catch(() => {})`，降级分支没有——语义不对称。

**修复方案**

```ts
const finished = Promise.resolve().then(() => domUpdate()).then(() => undefined)
finished.catch(() => {})
return { animated: false, finished }
```

- `Promise.resolve().then(() => domUpdate())` 把同步抛错转成 rejection，与动画路径语义一致；
- 补 `catch(() => {})` 消除全局 `unhandledrejection` 噪音（显式消费方仍能拿到 rejection——
  与动画路径 `:286` 同款）。

**涉及文件**：`packages/core/src/orchestrate.ts`、新增测试 `packages/core/src/orchestrate.dom.test.ts`

**风险**：中。**这是行为变更**——降级路径下 `domUpdate` 同步抛错从「`runThemeTransition` 抛异常」
变为「返回 `{ animated: false, finished }` 且 `finished` reject」。若下游适配层有
`try { runThemeTransition(...) } catch { ... }` 的写法，行为会变（但更符合 `RunThemeTransitionResult`
的契约）。改前先 `grep -rn "runThemeTransition" packages/ playgrounds/ apps/` 核对调用方。

**验证方式**

- `pnpm vitest run packages/core/src/orchestrate.dom.test.ts`
- 新增用例：「降级路径 + `domUpdate` 同步抛错」——断言 `runThemeTransition` **不抛**、
  `result.animated === false`、`result.finished` reject 原错误。
- `pnpm lint` / `pnpm typecheck` / `pnpm test` 全绿。

**changeset**：**需要（patch）**——core 行为变更（错误语义统一）。

---

### - [x] P1-4 · `animationType` / `easing` 加输入校验 + 修正 `SECURITY.md`

**来源**：M-2（中等）

**问题**

`resolveAnimationOptions`（`packages/core/src/types.ts:175-190`）对 9 个选项都有 `isValid*` 守卫
（`blurAmount` / `direction` / `slatWidth` / `cellSize` / `cellShape` / `waveWidth` /
`bladeCount` / `reverse`），唯独 `animationType` / `duration` / `easing` / `darkClassName` 直接 `??` 透传。

其中两个会被**原样字符串插值**进注入 `<head>` 的 `<style>`：

- `packages/core/src/styles.ts` 的 `${EASING_VAR}: ${easing};`
- `getAnimationName(type)` = `` `theme-switch-${type}` ``

均未转义 → **CSS 注入面**（可闭合声明、注入任意 CSS 规则）。
而 `SECURITY.md:23` 把 `darkClassName` 列为注入面（它其实只进 `classList`、从不进 CSS），
却漏了真正会进 CSS 的 `animationType` / `easing`。

**修复方案**

1. `animationType` 加 `Object.values(ThemeAnimationType).includes()` 守卫（与 `isValidDirection`
   同款逐字面量策略，非法值静默回落默认）。
2. `easing` 加 `CSS.supports('transition-timing-function', v)` 校验。
   - 浏览器端可用；SSR / Node 下 `CSS` 不存在时回落默认，与 `isValid*` 的静默回落策略一致；
   - `easing` 语义上「任意合法 CSS timing-function」，`CSS.supports` 正好是这个语义——
     「任意字符串」不是。
3. `duration` 也应纳入（见 P3-4：CSS 侧已有 `safeDuration` sanitize，定时器侧用的是原始值）。
4. 修正 `SECURITY.md:23`：把 `darkClassName` 移出注入面清单，把 `animationType` / `easing` 写进。

**涉及文件**：`packages/core/src/types.ts`（加两个 `isValid*`）、`packages/core/src/styles.ts`（可能需
用 sanitize 后的值）、`SECURITY.md`、新增测试 `packages/core/src/types.test.ts`

**风险**：中。**行为变更**——此前传非法 `animationType` 的调用方会得到一个不存在的 CSS 动画名
（转场实际不播、但主题切换成功）；改后会静默回落到 `circle`。静默回落是本库的一致策略，
但仍是可观测的行为差异。`easing` 同理。

**验证方式**

- `pnpm vitest run packages/core/src/types.test.ts packages/core/src/styles.test.ts`
- 新增用例：
  `expect(resolveAnimationOptions({ animationType: 'x}body{display:none' }).animationType).toBe('circle')`
  `expect(resolveAnimationOptions({ easing: 'x}body{display:none' }).easing).toBe('ease-in-out')`
- `pnpm lint` / `pnpm typecheck` / `pnpm test` 全绿。

**changeset**：**需要（patch）**——core 行为变更（新增输入校验，非法值静默回落）。

---

### - [x] P1-5 · `waitForThemeSync` 收紧观察属性与判定条件

**来源**：M-3（中等）

**问题**

`packages/core/src/controlled-sync.ts` 的受控模式同步等待协议：

- `observer.observe(doc.documentElement, { attributes: true })`——**无 `attributeFilter`**，
  观察 `<html>` 的全部属性；
- 判定条件是「任何 `data-*` 属性变更即 `settle(true)`」。

`<html>` 是全页共享节点——路由库、无障碍库、动画库都可能往它写 `data-*`
（`data-scroll-locked`、`data-state`）。若在 300ms 窗口内改了任意 `data-*`，
等待会**提前假成功**：`waitForThemeSync` 返回 `synced: true` 但暗色 class 还没落地，
浏览器随即截图，播放一段「旧→旧」的空转动画。

`next-themes` 走 class 不受影响；`data-theme` 型外部系统、以及页面上有其他 `data-*` 写入的框架会命中。

**修复方案**（两条都做）

1. `attributeFilter` 收窄到主题相关属性：
   `[resolved.darkClassName, 'data-theme', 'data-color-mode', 'data-mode']`。
2. 判定从「任意 `data-*` 变更」收紧为「**目标属性变更且变更后的值与 `nextIsDark` 期望一致**」——
   这样即使外部系统先写了别的主题值，也不会假成功。

**涉及文件**：`packages/core/src/controlled-sync.ts`、
新增测试 `packages/core/src/controlled-sync.test.ts`

**风险**：中。**行为变更**——收窄后，若外部主题系统写的是 `attributeFilter` 之外的属性名
（如 `data-theme-mode`、自定义 `data-*`），等待会从「假成功」变成「300ms 超时后 `synced: false`」
→ `domUpdate` 返回 `SKIP_TRANSITION` → 转场被跳过为无动画直切。
**这是更正确的失败模式**（状态已落地，只跳过视觉效果），但会让依赖「动画一定播」的用户看到差异。
建议在 `docs/README.zh-CN.md` / `README.md` 的受控模式小节补一句说明。

**验证方式**

- `pnpm vitest run packages/core/src/controlled-sync.test.ts`
- 新增用例：观察期内先改 `data-scroll-locked` 再改 `data-theme`，
  断言 `synced` 仍为 `false`（**现状为 `true`**）；再断言 300ms 后超时为 `false` 且 `domUpdate`
  收到 `SKIP_TRANSITION`。
- `pnpm lint` / `pnpm typecheck` / `pnpm test` 全绿。

**changeset**：**需要（patch）**——core 行为变更（同步协议收紧）。

---

### - [x] P1-6 · React / Vue 适配层在模式切换时停止 `observeThemeClass`

**来源**：M-4（中等）

**问题**

两个适配层在 mount 时用 `optionsRef.current` 决定模式并注册 `observeThemeClass`，
effect 的依赖数组是 `[]`。若组件挂载时是非受控、之后父组件补上 `isDark` + `onChange` 变成受控，
已注册的观察器**不会停止**——代码注释声称会停止，与实现不符。

**修复方案**（二选一）

① 把 effect 依赖改为 `[mode]`（Vue 侧 `mode` 已是 `computed`、React 侧由 `resolveMode` 派生），
   在 cleanup 里调用 `observeThemeClass` 返回的停止函数。
② 若不想引入重注册，**把注释改为事实描述**：「观察器在 unmount 时停止，模式切换不重注册」——
   但需评估双模式并存时观察器与受控 `isDark` 是否会互相覆盖主题。

**推荐 ①**（注释与实现一致，且避免双模式并存）。

**涉及文件**：`packages/react/src/index.ts`、`packages/vue/src/index.ts`、
新增测试 `packages/react/src/index.test.tsx`、`packages/vue/src/index.test.ts`

**风险**：中。**行为变更**——React 侧把 `[]` 改成 `[mode]` 会让 effect 在模式变化时重跑；
需确认 cleanup 逻辑不误伤（unmount 时的清理与模式切换时的清理是同一条路径）。
改动前先读两个适配层的完整 mount effect。

**验证方式**

- `pnpm vitest run packages/react/src/index.test.tsx packages/vue/src/index.test.ts`
- 新增用例：先以非受控挂载，再 rerender 补上 `isDark` + `onChange`，断言观察器已被 disconnect
  （可通过 spy `observeThemeClass` 的返回值或检查 `<html>` class 变化是否仍触发回调）。
- `pnpm lint` / `pnpm typecheck` / `pnpm test` 全绿；两个 playground 的 `typecheck` 全绿。

**changeset**：**需要（patch）**——react / vue 适配层行为变更。

---

### - [x] P1-7 · 修复推送后新出现的非 tar Dependabot 告警

**来源**：2026-12-05 推送 `624be31` 后 Dependabot 刷新。

**问题**：tar 告警清零后，新增 7 条非 tar 告警：`cross-spawn@7.0.6` 3 条（含 critical）、
`minimatch@10.2.6` / `11.0.9` 2 条、`node-forge@1.4.3` 1 条、`terser@5.51.2` 1 条。
均为开发 / 构建期传递依赖，发布包零运行时依赖。

**修复方案**：在 `pnpm-workspace.yaml` 增加补丁级 override：`cross-spawn@7: ^7.1.2`、
`minimatch@10: ^11.0.10`、`minimatch@11: ^11.0.10`、`node-forge@1: ^1.4.4`、
`terser@5: ^5.51.4`；重生成 lockfile 并跑门禁。

**涉及文件**：`pnpm-workspace.yaml`、`pnpm-lock.yaml`。

**验证方式**：`pnpm install --frozen-lockfile`、`pnpm why` 确认版本、四件套与
`verify:package` 全绿；推送后 Dependabot open 告警清零。

2026-12-05 完成：override 已落地，`cross-spawn` 7.1.2、`minimatch` 11.0.10、
`node-forge` 1.4.4、`terser` 5.51.4；frozen install、四件套、产物校验与 docs build
全绿。推送 `5f65192` 后 CI 双矩阵、CodeQL 与文档部署通过，Dependabot open 告警 **0**。

**changeset**：**不需要**——仅构建期传递依赖。

---

## 4. P2 — 验收工具链可信度 / 消费者解析兼容性 / 文档站质量

### - [x] P2-1 · `test:acceptance` 三处假绿（断言 / 注释 / 仿真还原）

**来源**：M-6（中等）

**问题**

`pnpm test:acceptance`（`package.json:58`）串了 7 个 CDP 脚本，三处让「7 项全绿」有误导性：

1. **`cdp-measure.mjs` 恒返回 0**：`:117` `if (delta > TIMEOUT_MS) timeouts++`；`:124-128` 只
   `console.log`；`:132-135` 的 `process.exit(1)` 仅在 `main().catch` 异常路径。
   只要 CDP 连得上就 100% exit 0——而它恰恰是唯一量化「§5.4 协议超时兜底」的脚本。
2. **`cdp-nuxt93.mjs` 组二从未被自动覆盖**：`:5-8` 头部声称「脚本自动完成配置切换与重建 /
   组二由脚本自动重启」，实际全文 `grep -c "child_process\|spawn\|execSync"` = **0**；且写的环境变量名
   `NUXT_COLOR_MODE_SUFFIX` 在仓库里**只出现在它自己的注释里**，真实变量是
   `ACCEPTANCE_DARK_CLASS_SUFFIX`（`playgrounds/nuxt/nuxt.config.ts:7`）。
3. **跨脚本仿真状态未还原**：`cdp-measure.mjs:86-90` 设 `Emulation.setCPUThrottlingRate 6x` +
   `Network.emulateNetworkConditions`（Slow 3G，2000ms 延迟），`:126-130` 循环结束即 `close()`、
   从不还原。CDP 的 `Emulation` / `Network` 域是 **target 级会话状态**、跨 `Page.navigate` 持续生效，
   污染后续 vue-rapid / nuxt93 / nuxt-animtypes 三个脚本的固定 `sleep(5000/6000)`。

**修复方案**

1. 给 `cdp-measure.mjs` 加显式阈值断言（任一 profile `timeouts / samples > X%` 或 `p95 > TIMEOUT_MS`
   → `process.exit(1)`），或提供 `--assert` 开关（默认开，`pnpm test:acceptance` 走断言路径）。
2. 修正 `cdp-nuxt93.mjs` 头部注释为事实描述：组二需手动设
   `ACCEPTANCE_DARK_CLASS_SUFFIX=-mode` 重建重启后带 `ACCEPTANCE_DARK_CLASS=dark-mode` 单独运行；
   **或**补上真正的 `spawn` 自动化（成本高，且要处理 dev server 生命周期）。
3. 每个脚本在 `finally` 里显式还原仿真状态：
   `Emulation.setCPUThrottlingRate { rate: 1 }` +
   `Network.emulateNetworkConditions { latency: 0, downloadThroughput: -1, uploadThroughput: -1 }` +
   `Page.removeScriptToEvaluateOnNewDocument`；或把会话生命周期下沉到 `cdp-lib.mjs` 统一管理。

**涉及文件**：`scripts/cdp-measure.mjs`、`scripts/cdp-nuxt93.mjs`、`scripts/cdp-lib.mjs`

**风险**：中。**需实机 Chrome + 三个 playground 服务**（5222 / 5224 / 3000），本项无法只读完成。
风险点是加断言后 `test:acceptance` 可能从「常绿」变成「偶尔红」——那才是真实状态，
但要确认阈值不是误伤（建议先加 `--assert` 开关 + 打印实际分布，跑几次拿到基线再定阈值）。

**验证方式**（需实机）

```bash
# 复现 ① 假绿：把 TIMEOUT_MS 临时改小跑一次，应看到 exit 0
ACCEPTANCE_CDP_PORT=19222 node scripts/cdp-measure.mjs ; echo "exit=$?"

# 复现 ③ 污染：连续跑两遍，第二遍与第一遍结果不一致即复现
pnpm test:acceptance

# 改后
pnpm test:acceptance    # 应稳定绿，且 cdp-measure 的 timeouts 分布被打印出来
```

- `pnpm lint`（根 eslint 覆盖 `scripts/`）应绿。

2026-12-05 完成：`cdp-measure` 默认断言（超时率 >20% 或 p95 >300ms 即 exit 1）与
finally 仿真还原已落地；`cdp-nuxt93` 注释已改为手动配置事实。实机验收通过：7 个脚本全绿，
四档各 25 样本、0 超时，p95 分别为 6/27/42/41ms；Nuxt 组一 `dark` 与组二 `dark-mode`
均通过。Vite preview 需绑定 `127.0.0.1` 才能被验收脚本访问（已按此启动）。

**changeset**：**不需要**——`scripts/` 不进发布包。

---

### - [x] P2-2 · 补 `@nuxt/schema` 为 optional peerDependency

**来源**：M-7（中等）

**问题**

`dist/nuxt.d.ts:1` 第一行就是 `import { NuxtModule } from '@nuxt/schema';`，但根 `package.json:33-38` 的
`peerDependencies` 只有 `react` / `react-dom` / `vue` / `@nuxt/kit`。
`tsup.config.ts:39` 的 `external: [..., '@nuxt/schema']` 刻意保持外部（不打进产物），
`packages/nuxt/package.json` 把 `@nuxt/schema` 放在 devDependencies——外部无人声明。

pnpm 默认 isolated 布局下，`@nuxt/schema` 只在 `nuxt` 的虚拟存储里，不会在消费者项目根
`node_modules` 可见。npm / yarn 的扁平化布局可能侥幸能解析——所以问题呈环境相关、难复现，
是「零 peer 警告但类型丢失（退化成 `any`）」的典型形态。

**修复方案**

在根 `package.json` 的 `peerDependencies` + `peerDependenciesMeta` 补
`"@nuxt/schema": ">=3"` 且 `optional: true`（与 `@nuxt/kit` 同级同性质）。

**涉及文件**：根 `package.json`

**风险**：低。加 optional peer 不会强制安装（`autoInstallPeers` 行为见 P3-1）。
注意与 P3-1 联动：若 P3-1 把 `autoInstallPeers` 关掉，`@nuxt/kit` / `vue` / `@nuxt/schema` 就不再被
隐式装进根 importer——那时这三个 peer 都需在消费者侧存在（本就该如此）。

**验证方式**

- 仓库外新建 pnpm + Nuxt 4 最小项目，装发布包后
  `import mod from 'theme-switch-animation/nuxt'` 并跑 `nuxt typecheck`；
- 或消费者根目录 `node -e "console.log(require.resolve('@nuxt/schema'))"` 看是否可解析。
- `pnpm verify:package` 应仍绿（可选 peer 不影响 `files` / `exports`）。

**changeset**：**需要（patch）**——`package.json` 元数据变更（新增 optional peer）。

---

### - [x] P2-3 · `exports` 补 `default` 条件 + 顶层 `main` / `types` 回退

**来源**：M-8（中等）

**问题**

四个子路径的 `exports`（`package.json:11-28`）都只有 `{"types": …, "import": …}`，包根也没有
`main` / `module` / `types` / `typings` 顶层字段。

- Node 的 CJS 解析条件是 `node` + `require` + `default`，三者皆不匹配 →
  `ERR_PACKAGE_PATH_NOT_EXPORTED`；
- TS `moduleResolution: "node"`（node10）用户忽略 `exports`、只看 `types` / `main`，两者都没有 →
  找不到声明文件。

**仓库内自证**：`playgrounds/nuxt/scripts/prepare.mjs:14-19` 的注释——
「根包 exports 只声明了 types/import，CJS 的 `require.resolve` 会因缺少 require 条件而误报不可解析」。

**修复方案**

1. 每个子路径补 `"default": "./dist/xxx.mjs"`（放最后）。
2. 包根补 `"main": "./dist/index.mjs"` + `"types": "./dist/index.d.ts"` 作为 node10 回退
   （对 exports-aware 解析器无副作用）。
3. 顺手加 `"./package.json": "./package.json"`。

**注意联动**：`scripts/verify-package.mjs:19-22` 假定每个 entry 只有 `types` / `import` 两个键
（用 `entry.types.replace(...)`）。补 `default` 后 `types` 键还在、仍可用，但建议**同 P0-1 一起**
把它改成遍历 `Object.values(entry)`。

**涉及文件**：根 `package.json`、`scripts/verify-package.mjs`（若与 P0-1 合并则已改）

**风险**：低。ESM-only 是刻意决策（`"type": "module"` + tsup `format: ['esm']`），
但「ESM-only」与「exports 只有 import 条件」是两件事——补 `"default"` 不破坏 ESM-only
（Node 的 `require(esm)` 在 22.12+ 原生支持），却能让 CJS 侧解析成功。
风险点是 `verify-package.mjs` 若未同步改，可能把 `default` 当成未知键报错。

**验证方式**

```bash
pnpm build && pnpm verify:package
node -e "console.log(require.resolve('theme-switch-animation'))"   # Node 22.12+ 应能解析
node -e "require('theme-switch-animation')"                        # 同上
# node10 解析的最小工程 import 四个子路径，看是否报 TS2307
```

**changeset**：**需要（patch）**——`exports` 变更（新增解析条件）。

---

### - [x] P2-4 · 修正文档与注释的脱节（roadmap / masks.ts / jsdom 31 / 参数计数）

**来源**：M-10（中等）

**问题**（四组）

1. `docs/animation-roadmap.md:49` —「`direction` 对它静默无效（与 RIPPLE / CLOCK_SWEEP 一致）」，
   但 CURTAIN 自 v1.15 起**已消费** `direction`（`packages/core/src/types.ts:74` 明确写
   「CURTAIN 控制开合轴（v1.15 起）」，且 `orchestrate.ts:209` 的 `getRevealMaskSpec` 传入
   `resolved.direction`）。
2. `docs/animation-roadmap.md:108` —「一个三态选项，实际接入 **5 个类型**」，实际已接入 **11 个**
   （`orchestrate.ts:182-191` 的 `reverseCapable` 名单；文档站 `constants/site.ts:18` 与
   `hero.tsx:16` 都是 11）。
3. `packages/core/src/masks.ts:1088-1089` 注释结尾「…违反"末帧必须完全覆盖"，所以 CURTAIN 不接入
   reverse（见 docs/animation-roadmap.md §4）」——**同一文件**的 `getCurtainReverseRevealSpec`
   （`:465-482`）就在实现 CURTAIN 反向。这是 P3-11 接入时留在原地的旧结论。
4. `docs/requirements.md:101` 与 `.github/workflows/ci.yml:23` 都写 "jsdom 30"，根 `package.json` 是
   `"jsdom": "^31.0.1"`（`docs/requirements.md:324` 的 §10 修订记录已记 30→31，但正文与 CI 注释没同步）；
   `docs/requirements.md:262`「局部参数已占 5 个」vs `:328`「6 个类型专属参数」
   （`slatWidth` / `cellSize` / `cellShape` / `waveWidth` / `bladeCount` / `blurAmount` = 6）。

**修复方案**

1. `docs/animation-roadmap.md` 的 `:49` 与 `:108` 属于**现状描述**而非历史记录——按 `AGENTS.md`
   「活文档长期更新」更新为 11 个类型 + CURTAIN 消费 direction，
   **并在 `docs/requirements.md` §10 加一条修订记录说明为何改动存档文档**（决策记录的唯一位置）。
   ⚠️ `AGENTS.md` 同时规定「历史报告是事实记录，绝不改写」——本项改的是 §4 / §6 的现状描述，
   不是历史修订记录，需在 §10 里把这个区分写清楚。
2. `masks.ts:1088-1089` 注释改为事实描述。
3. `docs/requirements.md:101` 与 `ci.yml:23` 的 "jsdom 30" → 31。
4. `:262` 与 `:328` 的参数计数统一为 6。

**涉及文件**：`docs/animation-roadmap.md`、`docs/requirements.md`、
`packages/core/src/masks.ts`（仅注释）、`.github/workflows/ci.yml`（仅注释）

**风险**：低。纯文档 / 注释，不改运行时行为。
风险点是**过度改写存档文档**——只改现状描述句，不动历史修订记录。

**验证方式**

- 现行 `docs/requirements.md` 正文与 `.github/workflows/ci.yml` 不得再出现 `jsdom 30`；`docs/archive/`、本计划及 §10 历史记录中的原始措辞按“历史事实不改写”原则保留；
- 读上述行号确认与实现一致；
- `pnpm lint`（`masks.ts` 注释改动）应绿。

**changeset**：**不需要**——注释与文档，无运行时行为变化。

---

### - [x] P2-5 · `apps/docs` 分步开启 `strict`

**来源**：M-11（中等）

**问题**

`apps/docs/tsconfig.json:7` 是 `"strict": false`——`strictNullChecks` / `noImplicitAny` /
`strictFunctionTypes` 全关。而 `pnpm -C apps/docs typecheck` 是文档站在 CI 中的**唯一**类型门禁。

文档站 26 个 `.tsx` 的可空引用、隐式 any 全部不受检查——而它恰恰直接消费
`theme-switch-animation/react` 的类型，是最需要 null 检查的地方（`resolvedTheme` 服务端为
`undefined`）。对照：根 `tsconfig.json:13` `"strict": true`、
`playgrounds/next/tsconfig.json:11` `"strict": true`。

**修复方案**（分步，先低风险）

1. 先单独开 `"strictNullChecks": true`，跑 `pnpm -C apps/docs typecheck` 看诊断量；
2. 诊断可控后再整体 `"strict": true`；
3. 若存量诊断过多，过渡方案是 `"strict": true` + `"strictNullChecks": false`（先拿其余 7 项）；
4. 同时把 `".next"` 加入 `exclude`（`include` 里已有显式的 `.next/types/**/*.ts`，exclude 不会误伤），
   避免本地与 CI 覆盖面不一致（与 P3-12 同一处改动，建议合并）。

**涉及文件**：`apps/docs/tsconfig.json`（+ 可能的 `.tsx` 修复）

**风险**：中。存量诊断量未知——若 `strictNullChecks` 报出几十处，涉及 HeroUI / next-themes 的
类型噪音，改动面会超出预期。**建议先只做「开 `strictNullChecks` + 看诊断量」这一步并如实记录**，
不要在同一个 commit 里既开开关又改一堆业务代码。

**验证方式**

- `pnpm -C apps/docs typecheck`（只读，不需要 dev server）；
- 记录开启后的诊断数量到本条目下，供后续决策。

2026-12-05 完成：维护者批准后开启完整 `strict: true`（移除冗余的 `strictNullChecks` 单开关）；
`pnpm -C apps/docs typecheck`、lint 与 build 全部通过，诊断数量 **0**。

**changeset**：**不需要**——`apps/docs` 不进发布包。

---

### - [x] P2-6 · 1.77MB 字体加 preload（+ 中期拆子集）

**来源**：M-12（中等）

**问题**

`apps/docs/public/fonts/maple-mono-cn-regular.woff2` = **1,772,496 字节**（1.77MB），
只通过 CSS `@font-face` 声明（`apps/docs/app/globals.css:14-23`，`unicode-range` 覆盖
`U+4E00-9FFF` 全部 CJK），**没有任何 `<link rel="preload">`**。
而 `--font-sans-stack` 与 `--font-mono-stack` **都以它开头**（`:51-56`），全站每一个字
（含 h1、导航、代码块）都依赖这 1.77MB。

浏览器要等 CSS 下载 + 解析、且确定有文字用到该 `unicode-range` 后才发起请求——
1.77MB 的请求被推迟到首屏渲染的关键路径上。这是文档站最大的单项性能风险。

实测 `apps/docs/out/index.html` 的 `<link rel="preload">` 只有 `logo-light.svg` / `logo-dark.svg` /
`cover.jpg` / 一个 script，**无任何字体 preload**。

**修复方案**

1. 在 `app/layout.tsx` 加
   `<link rel="preload" href="/fonts/maple-mono-cn-regular.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />`
   （React 19 会自动 hoist 到 `<head>`）。
2. **中期（可拆成独立项）**：按 `unicode-range` 拆成 2–3 个子集（ASCII / GB2312 常用 / 罕见），
   让只读英文 + 常用汉字的页面少下载。
3. 补充 `font-weight: 600` 的独立字重——当前只声明 400，`.eyebrow` 与大量 HeroUI
   `weight="semibold"` 走浏览器合成伪粗体，在等宽字体上尤其明显。

**涉及文件**：`apps/docs/app/layout.tsx`、`apps/docs/app/globals.css`（中期拆子集 / 字重）

**风险**：低（步骤 1）/ 中（步骤 2、3）。
步骤 1 的风险是 `crossOrigin="anonymous"` 与静态导出的字体路径不匹配导致 preload 失效——
需在浏览器 Network 里确认请求被 `preload` 发起而非重复请求。
步骤 2 涉及字体重打包，需确认 CJK 子集不丢字。

**验证方式**

- 静态（改前）：`grep -o '<link rel="preload"[^>]*>' apps/docs/out/index.html` 确认当前无字体 preload；
- 改后：`pnpm -C apps/docs build` 再 grep 一次，应出现字体 preload；
- 运行时：Chrome DevTools → Network 看字体请求的发起时机与耗时；Lighthouse 看 LCP
  （需浏览器，属实机验收）。

**changeset**：**不需要**——`apps/docs` 不进发布包。

---

### - [x] P2-7 · 文档站两处 JS 平滑滚动遵守 `prefers-reduced-motion`

**来源**：M-13（中等）

**问题**

- `apps/docs/components/landing/navbar.tsx:36-44` — Logo 点击
  `e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' })`
- `apps/docs/components/landing/hero.tsx:105-115` — 「在下方试玩」
  `scrollIntoView({ behavior: 'smooth' })`

均无 `prefers-reduced-motion` 判定。而 CSSOM View 规范规定**显式传入的 `behavior: 'smooth'`
优先于 CSS `scroll-behavior` 属性**，因此 `globals.css:255` 的 reduced-motion 全局兜底
（`scroll-behavior: auto !important`）管不到这两处 JS 调用。

**对照**：`apps/docs/components/back-to-top.tsx:40-46` 正确地用了
`window.matchMedia('(prefers-reduced-motion: reduce)').matches` + `behavior: reduce ? 'auto' : 'smooth'`。

在一个本身就是动画库、且 `orchestrate.ts:94-96` 严格跳过动画的文档站上，这是自相矛盾。

**修复方案**（推荐 ①）

① **删掉显式 `behavior`**，让 CSS 的 `html { scroll-behavior: smooth }`（`globals.css:129`）+
   reduced-motion override（`:149, :255`）统一接管——最省事且自动正确。
② 或抽一个共用工具（`back-to-top.tsx:43` 已有逻辑），两处各改一行。

**涉及文件**：`apps/docs/components/landing/navbar.tsx`、`apps/docs/components/landing/hero.tsx`

**风险**：低。方案 ① 需确认删掉 `behavior` 后仍有平滑滚动（依赖 `globals.css:129` 的
`scroll-behavior: smooth` 生效）；若该 CSS 因某处被覆盖而失效，会变成瞬时跳转——需浏览器实测确认。

**验证方式**

- `pnpm -C apps/docs typecheck` + `pnpm -C apps/docs lint` 全绿；
- 浏览器实测（属实机验收）：DevTools → Rendering → Emulate CSS media feature
  `prefers-reduced-motion: reduce`，点击 Logo 与「试玩」按钮观察是否仍有平滑滚动。

**changeset**：**不需要**——`apps/docs` 不进发布包。

---

### - [x] P2-8 · 画廊 22 个 `radiogroup` 补 accessible name

**来源**：M-14（中等）

**问题**

画廊的参数选择组渲染为 `role="radiogroup"`，但既无 `aria-label` 也无 `aria-labelledby`——
`{label}` 只是一个视觉兄弟 `<span>`。

- `apps/docs/components/landing/gallery.tsx:452-460`（`ParamGroup` 内的 `ToggleButtonGroup`，无 `aria-label`）
- `:628-678` 的 Cell / CellSize 两个内联组同样只有 `<span>`
- `grep -n "aria-label" gallery.tsx` 仅命中 `:582`（播放按钮）
- 实测 `apps/docs/out/index.html` 中 `data-slot="toggle-button-group"` 出现 **22** 次，
  每处均为 `role="radiogroup" aria-orientation="horizontal"`，无 name

22 个组里有 4 个 direction 组共享 `LTR/RTL/TTB/BTT` 文本、11 个 reverse 组共享 `off/on/auto` 文本——
屏幕阅读器播报为「radio group」+ 三个无名 radio，无法知道这组是 duration 还是 easing。

**修复方案**

给 `ParamGroup` 的 `ToggleButtonGroup` 加 `aria-label={label}`（一行改动），两处内联组同理加
`aria-label="Cell shape"` / `aria-label="Cell size"`；或用 `useId()` + `aria-labelledby` 关联
`<span>`，语义更准。

**涉及文件**：`apps/docs/components/landing/gallery.tsx`

**风险**：低。纯无障碍属性，不改视觉与行为。

**验证方式**

- 静态（改前）：`grep -o 'role="radiogroup"[^>]*' apps/docs/out/index.html` 确认当前无 name；
- 改后：`pnpm -C apps/docs build` 再 grep，每个 `role="radiogroup"` 后应跟 `aria-label` 或
  `aria-labelledby`；
- `pnpm -C apps/docs typecheck` + `pnpm -C apps/docs lint` 全绿；
- 屏幕阅读器实测（NVDA / VoiceOver）需浏览器，属实机验收。

**changeset**：**不需要**——`apps/docs` 不进发布包。

---

## 5. P3 — 配置清理与一致性维护

> P3 共 20 项，全部低风险。**建议按顺序逐项做**（每项一个 commit），不要批量合并——
> 批量合并会让「哪一项引入了回归」无法定位。

### - [x] P3-1 · pnpm 配置三处脱节（autoInstallPeers / engines.pnpm / 过期 exclude）

**来源**：M-15（中等）

**问题**（三处）

1. **optional peer 被装成根依赖**：`pnpm-lock.yaml:2-3` `settings: autoInstallPeers: true`；
   `:13-22` 根 importer 的 `dependencies` 出现 `@nuxt/kit`（specifier `>=3` → **4.5.2**）与 `vue`
   （`>=3` → **3.5.42**）；而 `packages/nuxt` 用 `^4.6.4` → 4.6.4、`packages/vue` 用 `^3.5.46` → 3.5.46。
   包条目确实双份（`pnpm-lock.yaml:1227` vs `:1231`；`:5195` vs `:5203`）。
   **根装的 `@nuxt/kit@4.5.2` 比仓库其它地方更旧。**
2. **`engines.pnpm` 矛盾**：`package.json:7-10` `"engines": { "node": ">=18", "pnpm": ">=9" }`
   + `:6` `"packageManager": "pnpm@11.24.0"`；而 `pnpm-workspace.yaml:11-14`（`allowBuilds`）、
   `:16-17`（`minimumReleaseAgeExclude`）、`:35-37`（`trustPolicyExclude`）都是 pnpm 10 / 11 才认识的键
   ——**pnpm 9 会静默忽略它们**，导致 esbuild / sharp 不构建，tsup 与 Next 图片处理以「找不到二进制」的
   形态炸掉，报错完全不指向配置。
3. **两条 exclude 已过期且父开关不在仓库内**：`trustPolicyExclude: ['chokidar@4.0.3', 'semver@6.3.1']`
   ——lockfile 里**没有 chokidar@4.0.3**（只有 `chokidar@5.0.0` / `6.0.0`），而 `:30-32` 的注释说它是
   「tsup 的依赖」；`minimumReleaseAgeExclude: [vite@8.3.0]`——lockfile 解析的是 `vite@8.3.8`。
   且仓库根**没有 `.npmrc`**，`pnpm-workspace.yaml` 里也没有 `minimumReleaseAge` / `trustPolicy` 这两个
   父设置——排除列表没有可排除的对象。

**修复方案**

1. 在 `pnpm-workspace.yaml` 显式 `autoInstallPeers: false` 后重生成 lockfile，
   **或**反过来把 `@nuxt/kit` / `vue` 显式写成根 `devDependencies` 并对齐到 `^4.6.4` / `^3.5.46`。
   ⚠️ 前者与 P2-2（补 `@nuxt/schema` peer）联动：关掉 `autoInstallPeers` 后 optional peer 不再隐式安装。
2. 把 `engines.pnpm` 提到 `">=11"`（或至少 `">=10.16"`），并在 `pnpm-workspace.yaml` 注释里注明这些键
   需要 pnpm ≥X。
3. 删掉 `chokidar@4.0.3` 与 `vite@8.3.0` 两条并同步注释；把 `minimumReleaseAge` / `trustPolicy` 的父设置
   显式写进仓库（否则 exclude 列表是空转）。

**涉及文件**：`pnpm-workspace.yaml`、根 `package.json`、`pnpm-lock.yaml`（重生成）

**风险**：低 ~ 中。改 `autoInstallPeers` 会重生成 lockfile，可能暴露「某个 optional peer 其实必需」
的隐式依赖——**必须 `pnpm install` 后跑四件套 + `pnpm -C apps/docs build` 验证**。
`engines.pnpm` 提到 `>=11` 需确认 CI 的 pnpm 版本（`packageManager` 字段已是 11.24.0，
Corepack 会自动切换，CI 应已合规）。

**验证方式**

```bash
pnpm install --frozen-lockfile --lockfile-only     # 根 importer 是否还出现 @nuxt/kit / vue
pnpm why -w @nuxt/kit                               # 双版本来源
grep -n "chokidar@4.0.3\|vite@8.3.0" pnpm-lock.yaml # 应无命中
pnpm config get trustPolicy ; pnpm config get minimumReleaseAge   # 父开关来源
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

**changeset**：**不需要**——`engines.pnpm` 是开发环境约束；`engines.node >= 18` 描述的是
发布产物消费者的环境，不动。改 lockfile 不影响 `dist/` 内容。

---

### - [x] P3-2 · `isDevEnvironment` 三处重复收敛到 core 并导出

**来源**：L-1（低）

**问题**：`packages/core/src/types.ts:203`（用 `globalThis.process.env.NODE_ENV`）、
`packages/react/src/index.ts:57`、`packages/vue/src/index.ts`（用 `import.meta.env?.DEV`）
三处独立实现同一语义；且 core 的版本**未从 index 导出**。

**修复方案**：三处收敛到一处（core 实现 + 从 `packages/core/src/index.ts` 导出，适配层 re-export
或直接 import）。

**涉及文件**：`packages/core/src/types.ts`、`packages/core/src/index.ts`、
`packages/react/src/index.ts`、`packages/vue/src/index.ts`、
**`packages/core/src/index.test.ts`**（它用 `Object.keys(core).sort()` 精确钉住导出面，加导出必须同步）

**风险**：低 ~ 中。⚠️ **必须同步改 `index.test.ts:7-134` 的期望数组**，否则 `pnpm test` 直接红。
另一风险点：三处实现在不同打包环境下语义不同（`process.env.NODE_ENV` vs `import.meta.env.DEV`），
收敛时需确认选的那一种在 tsup ESM 产物 + 各 playground 的 dev / prod 两种模式下行为一致。

**验证方式**：`pnpm lint` / `pnpm typecheck` / `pnpm test` 全绿（`index.test.ts` 是硬判据）；
两个 playground 的 `typecheck` 全绿。

**changeset**：**需要（patch）**——core 新增导出（`isDevEnvironment`）。

---

### - [x] P3-3 · `blurMaskCache` 加 LRU 上限

**来源**：L-2（低）

**问题**：`packages/core/src/masks.ts` 的 `blurMaskCache` 是无上限的模块级 `Map<string, string>`。
键含视口尺寸 + `blurAmount`，视口变化（resize、旋转、dsf 变化）会产生新条目且从不淘汰。

**修复方案**：加 LRU 上限（如 64 条），或按 `blurAmount` 归一化键（去掉视口尺寸，
让几何在消费侧计算）。

**涉及文件**：`packages/core/src/masks.ts`、测试 `packages/core/src/masks.test.ts`

**风险**：低。⚠️ 触及 `masks.ts` —— 按 `AGENTS.md` 硬约束 #2，**任何 masks 改动都应过引擎矩阵**
（`PW_DIR=<pw> node scripts/verify-engine.mjs --engine=webkit` /
`--engine=chromium`，以及 `verify-firefox-video.mjs --all-types`）。
本项只改缓存淘汰、不动几何与缓动，理论上不影响末帧覆盖，但**不要跳过验证**。

**验证方式**：`pnpm vitest run packages/core/src/masks.test.ts`；新增用例断言超出上限后旧键被淘汰；
`pnpm lint` / `pnpm typecheck` / `pnpm test` 全绿；CIRCLE_BLUR 相关的引擎矩阵取证（需实机）。

2026-12-05 完成：64 条 LRU（命中刷新、超出淘汰最久未使用项）与回归测试已落地；
320 个测试、lint / typecheck、build 与 `verify:package` 全绿。引擎矩阵使用现有
`playwright@1.63.0` 与本机浏览器缓存完成：WebKit 26.6 与 Chrome 158 的 15/15 类型全部通过，
Firefox 155 recordVideo 的 A/B/C 三阶段全部通过；三者 CIRCLE_BLUR 均正常推进并结算。

**changeset**：**需要（patch）**——core 行为变更（缓存策略）。

---

### - [x] P3-4 · `duration` 的 CSS 侧与定时器侧 sanitize 统一

**来源**：L-4（低）

**问题**：`packages/core/src/styles.ts` 的 `safeDuration` 对 `duration` 做了 sanitize，
但 `packages/core/src/orestrate.ts:114-124` 的 `scheduleCleanup(doc, resolved.duration, node)`
用的是**原始值**。`duration: NaN` / 负数会让定时器立即或永不触发。

**修复方案**：统一用 sanitize 后的值——把 sanitize 逻辑提到 `types.ts` 的 `resolveAnimationOptions`
（P1-4 已建议把 `duration` 纳入校验），或让 `orchestrate.ts` 复用 `styles.ts` 的 `safeDuration`。

**涉及文件**：`packages/core/src/styles.ts`、`packages/core/src/orchestrate.ts`、
`packages/core/src/types.ts`（若提到 resolve 层）

**风险**：低。行为变更仅限非法 `duration`（此前已是非法输入）。
⚠️ 建议**与 P1-4 合并**（两者都在补 `types.ts` 的输入校验），省一个 commit 且改动集中。

**验证方式**：`pnpm vitest run packages/core/src/orchestrate.dom.test.ts packages/core/src/styles.test.ts`；
新增用例：`duration: NaN` / `duration: -100` 下 `scheduleCleanup` 的延迟落在合理区间；
四件套全绿。

**changeset**：**需要（patch）**——core 行为变更。

---

### - [x] P3-5 · `QR_GRID_CELL_PX` 与 `CELL_SIZE_DEFAULT` 单一来源

**来源**：L-5（低）

**问题**：`packages/core/src/masks.ts` 的 `QR_GRID_CELL_PX = 64` 与
`packages/core/src/types.ts:122` 的 `CELL_SIZE_DEFAULT = 64` 重复定义同一个值。

**修复方案**：`masks.ts` 从 `types.ts` 导入 `CELL_SIZE_DEFAULT`（注意避免循环导入——
`types.ts` 不 import `masks.ts`，方向是安全的）。

**涉及文件**：`packages/core/src/masks.ts`、`packages/core/src/types.ts`

**风险**：极低。⚠️ 需确认 `QR_GRID_CELL_PX` 是否已从 `packages/core/src/index.ts` 导出
（审计报告 §S-1 提到它出现在 core 导出面里）——若是，保持导出名不变，只改定义来源。
`index.test.ts` 的导出面期望数组应无需改动。

**验证方式**：`pnpm vitest run packages/core/src/masks.test.ts`；`pnpm typecheck`（循环导入会在这里暴露）；
四件套全绿。

**changeset**：**需要（patch）**——core 内部重构（导出面不变）。

---

### - [x] P3-6 · `apps/docs` 两个零引用依赖 + `components.json` 死别名

**来源**：L-7（低）

**问题**

- `apps/docs/package.json:42` `clsx`、`:49` `tailwind-merge`——源码 **0 引用**（且会持续触发 Dependabot PR）。
- `apps/docs/components.json` 的 `aliases.utils: "@/lib/utils"` / `hooks: "@/hooks"`——
  磁盘上 `apps/docs/lib`、`apps/docs/hooks` 均不存在（本站已完全不用 shadcn 生成流程）。

**修复方案**：移除两个死依赖；`components.json` 的 `utils` / `hooks` 别名改为实际路径或删掉。

**涉及文件**：`apps/docs/package.json`、`apps/docs/components.json`、`pnpm-lock.yaml`（重生成）

**风险**：低。风险点是**移除依赖后某处间接引用暴露**——改前 `grep -rn "clsx\|tailwind-merge" apps/docs`
确认零命中（含配置文件与 CSS）。`components.json` 若被某个脚本读取则需同步。

**验证方式**：`pnpm -C apps/docs typecheck` + `pnpm -C apps/docs lint` + `pnpm -C apps/docs build` 全绿。

**changeset**：**不需要**——`apps/docs` 不进发布包。

---

### - [x] P3-7 · `.gitignore` 补 `.env*` / `.freebuff/` / `.screenshots/`

**来源**：L-8（低）

**问题**

- `.gitignore` 全文 17 行**无 `.env`**；而 `apps/docs/.env.example` **已入库**
  （`git ls-files` 命中），`constants/site.ts:6,29,30` 读 `NEXT_PUBLIC_SITE_URL` /
  `NEXT_PUBLIC_ICP` / `NEXT_PUBLIC_POLICE`——即该项目确实使用 `.env` 约定。
- `.freebuff/` 仅靠 `.git/info/exclude:8` 忽略（**本地生效、克隆者不生效**）。
- `.screenshots` 未命中任何忽略规则（当前为空目录所以 status 干净）。

**修复方案**：`.gitignore` 补 `.env`、`.env*.local`（保留 `!.env.example`）、`.freebuff/`、`.screenshots/`。

**涉及文件**：`.gitignore`

**风险**：极低。⚠️ 必须带 `!.env.example` 例外，否则会误伤已入库的模板文件
（`git rm --cached` 的风险不存在，因为只加忽略规则、不动已跟踪文件）。

**验证方式**

```bash
git check-ignore -v apps/docs/.env.local .freebuff .screenshots   # 三者都应命中 .gitignore
git check-ignore -v apps/docs/.env.example                        # 应**不**命中（例外生效）
git status --porcelain                                            # 应干净
```

**changeset**：**不需要**。

---

### - [x] P3-8 · 新增 `tsconfig.node.json` 覆盖工程配置文件

**来源**：L-9（低）

**问题**

- 根 `tsconfig.json:21` `"include": ["packages/*/src"]`——不覆盖任何工程配置文件。
- 根 `package.json` devDeps **无 `@types/node`**（当前靠「不检查」规避）。
- `tsup.config.ts` 的 entry / `dts.resolve` / `external` 是**发布产物的直接决定因素**
  （见 P2-2 的 `@nuxt/schema` external、P2-3 的 exports），却无类型保护。

**修复方案**

1. 新增 `tsconfig.node.json`：`include: ["tsup.config.ts", "vitest.config.ts", "vitest.setup.ts"]`
   + `types: ["node"]`；
2. 让 `pnpm typecheck` 串跑两个 project（`tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.node.json`）；
3. 根补 `@types/node`（与 docs / playgrounds 的 `^26` 对齐）。

**涉及文件**：`tsconfig.node.json`（新增）、`tsconfig.json`、根 `package.json`、`pnpm-lock.yaml`

**风险**：低 ~ 中。新增 `@types/node` 后，三个配置文件可能报出存量类型错误——
**这是本项的价值所在**（把盲区变成可见诊断），但需逐个修。
⚠️ 改 `pnpm typecheck` 会让门禁覆盖面扩大，若存量诊断过多，先只加 project 不改 script、
把诊断记进本条目，再分批修。

**验证方式**：`pnpm typecheck` 全绿；`git ls-files tsup.config.ts vitest.config.ts vitest.setup.ts`
确认三个文件都在 `include` 里。

2026-12-05 完成：维护者批准后，根 `typecheck` 已串跑 `tsconfig.json` 与
`tsconfig.node.json`；`pnpm typecheck` 全绿，工程配置覆盖 `tsup.config.ts`、
`vitest.config.ts`、`vitest.setup.ts`，诊断数量 **0**。

**changeset**：**不需要**——工程配置与 devDependency，不进发布包。

---

### - [x] P3-9 · 根 eslint 末块补 `files` 限定 + `.vue` 归属明确

**来源**：L-10（低）

**问题**

- `eslint.config.js:35-43` 的最后一个 `{ rules: {...} }` **无 `files` 限定**，会套用到所有被 lint 的文件
  （含 `.mjs`）。
- `eslint.config.js:7-16` 的 ignores 不排除 `.vue`，但配置里**无 `vue-eslint-parser` /
  `eslint-plugin-vue`**——`.vue` 的归属不明。

**修复方案**

1. 给最后的 rules 块加 `files: ['**/*.ts', '**/*.tsx', '**/*.mts']`；
2. `.vue` 要么引入 vue parser，要么显式 ignore 并注明「由 `vue-tsc` 覆盖」。

**涉及文件**：`eslint.config.js`

**风险**：低。风险点是加 `files` 限定后，`.mjs` / `.js` 文件可能从「被规则约束」变成「不被约束」——
需确认根 eslint 是否本来就只跑 TS 文件（`pnpm lint` 的实际 glob）。
⚠️ 若选「引入 vue parser」，改动面与依赖都会变大，**建议先选「显式 ignore + 注明」**。

**验证方式**

```bash
pnpm lint                                                     # 应仍绿
pnpm exec eslint . --print-config playgrounds/vue/src/App.vue # 确认当前是否被纳入
```

**changeset**：**不需要**。

---

### - [x] P3-10 · 三个内置 HTTP server 的路径校验改 `relative()`

**来源**：L-11（低）

**问题**

`scripts/verify-engine.mjs:68-69`、`scripts/verify-firefox-video.mjs:56-57`、
`scripts/jitter-lab/run.mjs:59-61` 的路径校验用 `startsWith(ROOT)`，
且 `ROOT` **无尾分隔符**——`/../<ROOT名>-evil/x` 归一化后仍 `startsWith` 为 true，可被同级兄弟目录绕过。

**修复方案**

```js
const rel = relative(ROOT, filePath)
if (rel.startsWith('..') || isAbsolute(rel)) return 403
```

**涉及文件**：`scripts/verify-engine.mjs`、`scripts/verify-firefox-video.mjs`、`scripts/jitter-lab/run.mjs`

**风险**：低。纯路径逻辑，三个脚本都是本地取证工具（只监听 localhost），实际可利用性极低——
但修复成本也极低。⚠️ 改后需确认 `filePath` 的来源仍是归一化后的
（`resolve` / `normalize`），否则 `relative()` 会算错。

**验证方式**：构造请求验证（三个脚本都需启动；纯路径逻辑可先单测 `relative` 分支）；
`pnpm lint` 应绿。

**changeset**：**不需要**。

---

### - [x] P3-11 · `cdp-lib.mjs` 的 `send` 补超时与 `onclose`、重试统一

**来源**：L-12（低）

**问题**

- `scripts/cdp-lib.mjs:26-43` 的 `send` **无超时、无 `ws.onclose`**——`pending` 里的 resolver
  永不 reject。Chrome 死掉时脚本**永久挂住**（不报错、不退出）。
- `scripts/cdp-lib.mjs:14-18` 的 `connectPage` **无重试**，而 `scripts/cdp-measure.mjs:21-55`
  有一份私有的 30×500ms 重试——同一能力两处实现。

**修复方案**

1. `ws.onclose` 里 reject 所有 pending（带 `method` 名）；
2. `send` 加默认超时（`Promise.race` + `setTimeout`，拒绝时带 method 名）；
3. 重试逻辑统一进 `cdp-lib.mjs`，`cdp-measure.mjs` 的私有副本删除。

**涉及文件**：`scripts/cdp-lib.mjs`、`scripts/cdp-measure.mjs`（删私有重试）

**风险**：低 ~ 中。⚠️ 加超时后，`cdp-measure` 里那些**故意等待长时间**的调用（如等网络仿真生效）
可能被误超时——需逐个核对 `send` 调用点，或给长耗时 method（如 `Page.captureScreenshot`）
单独放大超时。**建议与 P2-1 一起做**（两者都改 `cdp-lib.mjs` / `cdp-measure.mjs`）。

**验证方式**（需实机 Chrome）

```bash
# 复现挂住：跑 cdp-measure 期间 taskkill /F /IM chrome.exe
# 改前：脚本永久挂住；改后：应报错退出（且 exit ≠ 0）
```

- `pnpm lint` 应绿；7 个 acceptance 脚本能正常跑完。

2026-12-05 完成：`connectPage` 内置 30×500ms 重试；`send` 增加 30s 默认超时，
`ws.onerror` / `ws.onclose` 统一拒绝 pending 并带 method 名；`cdp-measure.mjs` 复用公共库。
Node 语法检查、lint、fake WebSocket 探针与完整 acceptance 均通过。实机挂住验证中关闭
Chrome 后，脚本立即输出 `CDP Runtime.evaluate failed: connection is closed`，退出码 **1**，
未发生永久挂起。

**changeset**：**不需要**。

---

### - [x] P3-12 · `apps/docs/tsconfig.json` 的 `exclude` 补 `.next`

**来源**：L-6（低）

**问题**：`apps/docs/tsconfig.json:25-32` 的 `include` 含 `**/*.ts` / `**/*.tsx`，
`exclude` 只有 `node_modules` / `out`——`.next` 未被排除，本地（有 `.next`）与 CI（干净环境）
的 typecheck 覆盖面不同。`ci.yml:56-57` 的注释说 CI 干净环境下可过——正是这个原因。

**修复方案**：`exclude` 补 `".next"`（`include` 里已有显式的 `.next/types/**/*.ts`，exclude 不会误伤）。
⚠️ **建议与 P2-5 合并**（同一文件、同一类改动）。

**涉及文件**：`apps/docs/tsconfig.json`

**风险**：极低。

**验证方式**：在有 / 无 `.next` 两种状态下各跑一次 `pnpm -C apps/docs typecheck`，结果应一致。

**changeset**：**不需要**。

---

### - [x] P3-13 · README 双语不对称项对齐 + 零参签名修正

**来源**：A-1 + A-2（建议）

**问题**

- **A-1**：`docs/README.zh-CN.md:171` 写「`supportsViewTransition()` / `prefersReducedMotion()` /
  `shouldSkipTransition()`」——三个函数**都带参数**（`doc` / `win` / `doc`），零参写法会误导调用方。
- **A-2**：EN / zh README 的不对称项（逐项核对差异）：`cellShape` 默认值描述、`blurAmount` 合法性说明、
  `ThemeAnimationDirection` 是否提及、安装命令（npm vs pnpm）、Node 版本要求、core 导出清单完整度。
  `AGENTS.md` 已规定「改行为时两份都要改」，但存量差异未清。

**修复方案**

1. `:171` 改为带参数的签名（`supportsViewTransition(doc)` / `prefersReducedMotion(win)` /
   `shouldSkipTransition(doc)`）；
2. 逐项对齐两份 README 的差异项。⚠️ **对齐前先确认哪一侧是对的**——不是「让中文追上英文」，
   而是逐项核对 `packages/core/src/types.ts` 的实际定义（尤其 `cellShape` 默认值 `'square'` 与
   `blurAmount` 的校验规则 `isValidBlurAmount`）。

**涉及文件**：`README.md`、`docs/README.zh-CN.md`

**风险**：极低（纯文档）。⚠️ 两份 README 顶部各带语言切换的绝对链接，改动时不要动那两行
（npm 不解析相对路径）。

**验证方式**：逐项对照 `packages/core/src/types.ts` 的 option 定义与默认值；
`grep -n "supportsViewTransition\|prefersReducedMotion\|shouldSkipTransition" docs/README.zh-CN.md`
确认签名带参数。

**changeset**：**不需要**——`docs/README.zh-CN.md` 不进发布包；根 `README.md` 进包但纯文档。

---

### - [x] P3-14 · `AGENTS.md` / `CONTRIBUTING.md` 的自相矛盾与 CI 措辞

**来源**：A-3 + A-4（建议）

**问题**

- **A-3**：`AGENTS.md:14-15`「push main 由腾讯云 EdgeOne 自动构建发布」，
  但 `AGENTS.md:46-53` 详细说明「生产环境关联专用分支 `docs-release`，由 `deploy-docs.yml` 强推，
  EdgeOne 只在那时构建」——同一文件自相矛盾。
- **A-4**：`CONTRIBUTING.md:23` 的 "exactly what CI runs" 措辞——CI 实际不跑
  `verify:package` / `apps/docs lint` / `apps/docs build`（见 P1-2），会让人以为本地跑完就等于 CI 绿。

**修复方案**

1. `AGENTS.md:14-15` 改为「push main 命中 `apps/docs/**` / `packages/**` / 根构建配置时，
   由 `deploy-docs.yml` 强推 `docs-release` 触发 EdgeOne 构建」。
2. `CONTRIBUTING.md:23` 措辞改为「覆盖 CI 的核心检查」（P1-2 完成后 CI 覆盖面会扩大，届时再复核一次）。

**⚠️ 额外必做（本计划自身引入的）**：`AGENTS.md` 的 docs 约定一节写「现有四个」活文档，
本计划新增了 `docs/audit-remediation-plan.md`（第 5 个），该枚举已过期。
**在执行本项时一并把枚举改为「现有五个」并补一句本文件的定位**（活文档，全部勾完后移入
`docs/archive/`）。

**涉及文件**：`AGENTS.md`、`CONTRIBUTING.md`

**风险**：极低。纯文档。

**验证方式**：读 `AGENTS.md:14-15` 与 `:46-53` 确认不再矛盾；读 `CONTRIBUTING.md:23` 确认措辞
与 `ci.yml` 实际步骤一致（**P1-2 完成后复核**）。

**changeset**：**不需要**。

---

### - [x] P3-15 · `docs/reverse-option-design.md` 的死引用与非导出名

**来源**：A-5（建议）

**问题**

- §2 引用 `orchestrate.ts:170`（行号已漂移）；
- §5 列出 `buildHoleAnimationCSS`——该函数在 `packages/core/src/styles.ts` 中存在但
  **未从 index 导出**，读者按文档 import 会失败。

**修复方案**

1. §2 的行号引用改为「`orchestrate.ts` 的 `runThemeTransition` 里 `holeGeometry` 分支」
   （避免再次漂移），或更新到当前行号；
2. §5 的 `buildHoleAnimationCSS` 要么补一句「内部函数、未从公开入口导出」，要么从文档移除。

**涉及文件**：`docs/reverse-option-design.md`

**风险**：极低。⚠️ `AGENTS.md` 规定「历史报告是事实记录，绝不改写」——本文件是**活文档**
（reverse 语义规范与实现偏差记录），不是一次性报告，可以更新；
但 §7 若是历史记录段则不要动。

**验证方式**：`grep -n "buildHoleAnimationCSS" packages/core/src/index.ts` 应零命中（证明确实未导出）；
读 §2 / §5 确认与实现一致。

**changeset**：**不需要**。

---

### - [x] P3-16 · `playgrounds/{react,vue}` 的 `build` 补 `pnpm -w run build`

**来源**：A-7（建议）

**问题**：`playgrounds/react/package.json:7-10` 与 `playgrounds/vue/package.json:6-10` 的
`dev` / `preview` 都有 `pnpm -w run build` 前置，**只有 `build` 没有**。
干净克隆下 `pnpm -C playgrounds/react build` 会因 `dist/` 缺失失败。

**修复方案**：给两个 `build` script 补上 `pnpm -w run build` 前置。

**涉及文件**：`playgrounds/react/package.json`、`playgrounds/vue/package.json`

**风险**：极低。⚠️ 需确认 `build` 本身是否被 CI 或某个 workflow 调用——若被调用，加前置会让它变慢但更稳。
`playgrounds/next` 与 `playgrounds/nuxt` 需一并核对（审计只确认了 react / vue 缺前置）。

**验证方式**：干净克隆（或 `rm -rf dist` 后）跑 `pnpm -C playgrounds/react build` 与
`pnpm -C playgrounds/vue build`，应成功。

**changeset**：**不需要**。

---

### - [x] P3-17 · `playgrounds/next/tsconfig.json` 的死 `paths`

**来源**：A-8（建议）

**问题**：`playgrounds/next/tsconfig.json:25-29` `"@/*": ["./src/*"]`，实际文件都在 `app/`；
全项目无 `@/` 引用。

**修复方案**：删除该 `paths` 条目，或改为 `["./*"]`（与 `apps/docs` 对齐）。

**涉及文件**：`playgrounds/next/tsconfig.json`

**风险**：极低（无 `@/` 引用，删了不会断）。⚠️ 改前 `grep -rn "@/" playgrounds/next --include=*.ts --include=*.tsx`
再确认一次零命中。

**验证方式**：`pnpm -C playgrounds/next typecheck` 全绿。

**changeset**：**不需要**。

---

### - [x] P3-18 · `apps/docs` 的 `preview` 脚本固定 `serve` 版本

**来源**：A-9（建议）

**问题**：`apps/docs/package.json:34` `"preview": "npx serve@latest out"`——每次联网拉 latest。

**修复方案**：改为 devDependency + 固定版本，或 `pnpm dlx serve@14 out`。

**涉及文件**：`apps/docs/package.json`（+ `pnpm-lock.yaml` 若加 devDep）

**风险**：极低。

**验证方式**：`pnpm -C apps/docs build` 后跑 `pnpm -C apps/docs preview`，站点应可访问。

**changeset**：**不需要**。

---

### - [x] P3-19 · `.gitattributes` 补二进制后缀前瞻条目

**来源**：A-10（建议）

**问题**：`.gitattributes:6-9` 只锁 `png` / `jpg` / `mp4` / `woff2`。当前仓库二进制恰好只有这四类
（13 png / 1 jpg / 1 mp4 / 1 woff2），**无遗漏**；但缺 `*.ico` / `*.webp` / `*.gif` / `*.woff` /
`*.ttf` 的前瞻条目。

**修复方案**：补常见二进制后缀的前瞻条目（`binary` 或 `text=auto` + 明确的 `-text`）。

**涉及文件**：`.gitattributes`

**风险**：极低。⚠️ 这是**前瞻性**改动，不是修 bug——若维护者认为「只在真有该类型文件时才加」，
可跳过本项。

**验证方式**：`git check-attr -a <某二进制文件>` 确认属性正确。

**changeset**：**不需要**。

---

### - [x] P3-20 · 复核 `overrides` 上游是否已放开范围

**来源**：A-6（建议）

**问题**：`pnpm-workspace.yaml` 的 `overrides` 当前有 `minimatch@10: ^11.0.1` 与 `glob@13: ^14.0.2`，
已核实生效（lockfile 中只有 `minimatch@11.0.9` / `glob@14.0.6`，无 10.x / 13.x 残留）。
但需定期查上游是否已改依赖范围，以便移除 override。

**修复方案**：查 `@eslint/config-array` / `js-beautify` 等上游的当前依赖范围；
若已放开（不再依赖 minimatch@10 / glob@13），移除对应 override 并重生成 lockfile。

**涉及文件**：`pnpm-workspace.yaml`、`pnpm-lock.yaml`

**风险**：低。⚠️ 移除 override 前必须确认 lockfile 不再解析出被排除的版本——
`pnpm install --frozen-lockfile` 会直接拒绝不一致的 lockfile，所以验证是自动的。

**验证方式**

```bash
pnpm install --frozen-lockfile
pnpm why -w minimatch ; pnpm why -w glob     # 应只剩 11.x / 14.x
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

2026-12-05 复核：`@eslint/config-array@0.23.6` 与最新 `0.23.7` 均已使用 `minimatch ^11.0.5`，
故移除 `minimatch@10` override；`js-beautify@2.0.3` 仍依赖 `glob ^13.0.6`，保留 `glob@13` override。
重生成 lockfile 后 `minimatch` 仅 11.0.9、`glob` 仅 14.0.6，frozen install 与四件套均通过。

**changeset**：**不需要**。

---

### - [x] P3-21 · README Vue 快速开始补显式导入

**来源**：最终文档漂移复核（2026-12-05）。

**问题**：英文与中文 README 的 Vue 3 快速开始都直接调用 `useThemeAnimation` /
`ThemeAnimationType`，但普通 Vue 项目没有 Nuxt 自动导入，复制后会在编译期报未定义。

**修复方案**：两份 README 的 Vue 样例统一显式从 `theme-switch-animation/vue` 导入，并移除
中文样例中未使用的 `finished` 解构。

**涉及文件**：`README.md`、`docs/README.zh-CN.md`。

**验证方式**：通读两份 Vue 样例，确认 import、解构与模板 ref 一致；`git diff --check` 通过。

**changeset**：**不需要**——纯文档修正。

---

## 6. 全部勾完后的归档规则

1. 把本文件整体移入 `docs/archive/`，**保留原文件名** `audit-remediation-plan.md`（改名断链）。
2. 在文件顶部 blockquote 补一句归档日期，并去掉「活文档」措辞。
3. 把「哪些项做了 / 哪些项决定不做、为什么」写进 `docs/requirements.md` §10（决策记录的唯一位置）——
   **特别是被决定不做的项**（如 P3-19 若跳过、P1-1 第二步若走 dismissal 退路）。
4. 若有项最终标记为 `[~]`（阻塞），不要归档——留在 `docs/` 根继续跟踪，
   或移入 `docs/next-steps.md`（那才是「只装还开着的待办」的文档）。
5. 累积的 `.changeset/` 条目由维护者决定何时 `pnpm changeset version` + 发版。
   **发版不在本计划范围内**。

---

## 7. 修订记录

| 日期 | 变更 |
|---|---|
| 2026-12-04 | 初版：基于 2026-12-04 全仓只读审计报告建立 39 项执行清单（0 / 39 已完成） |
| 2026-12-05 | 全部完成：39 项原审计任务 + P3-21 文档漂移复核 + P1-7 推送后新告警，共 41/41；CI、CodeQL、文档部署与 Dependabot 告警清零，整体归档 |
