# 全仓只读审计报告（2026-12-04）

> **一次性审计报告**（2026-12-04 归档，按 `AGENTS.md` docs 约定放 `docs/archive/`）。
> 审计全程**只读**：未修改、创建或删除任何文件；未运行任何写盘命令
> （`pnpm build` / `pnpm install` / `pnpm verify:package` / `pnpm test:acceptance` / 引擎矩阵均未执行）。
> 配套的开发计划（按优先级排的执行清单）见 [`docs/archive/audit-remediation-plan.md`](./audit-remediation-plan.md)。

- **审计对象**：`theme-switch-animation` @ `9d4205a`（`HEAD == origin/main`）
- **版本状态**：最新 tag `v0.7.0` 与 `package.json` version 一致；`.changeset/` 无未消费条目
- **工作树**：审计开始与结束时均干净
- **审计维度**：代码缺陷与潜在风险 / 可维护性与架构 / 性能 / 依赖与配置 / 文档与实现同步 /
  仓库端扫描与 CI 报告
- **取证方式**：源码逐行阅读 + 只读命令（`pnpm lint` / `typecheck` / `test` / 各 `typecheck` /
  `biome check` / `git` / `gh`）+ 对已存在的构建产物（`dist/`、`apps/docs/out/`）做静态分析

---

## 0. 结论

**仓库功能行为健康、门禁全绿、无阻断级问题，可以继续正常发版。**

但存在 **6 项严重问题**，其中 3 项**已存在于当前已发布的产物或文档中**，不需要任何触发条件即可被
消费者或读者遇到：

1. **S-1** 已发布的 `dist/nuxt-runtime/composables/index.d.ts` 带 TS2484 重复导出 + 10 个 minified 别名泄漏
   （已用 `tsc` 实测复现）
2. **S-2 / S-3 / S-4** 三处文档与样例错误：`finished` 的 reject 语义被四处承诺为「不会 reject」（实现与
   测试都证明会）；中文 README 教用户从主入口 import 一个不存在的导出；文档站 Vue/Nuxt 快速开始样例
   `triggerRef = el` 写错、用户复制即失败
3. **S-5** jitter-lab（硬约束「末帧必须完全覆盖」唯一的像素取证实验台）的 `--direction` flag 语义冲突，
   仓库内**全部 3 处**文档用法必然崩溃——包括 `docs/next-steps.md` 里那个待排查项的规定命令

另有 **1 项严重**是仓库端安全欠账：**S-6** 10 条 open Dependabot 告警（8 high，全为 `tar@7.5.22`），
而唯一的 tar PR（#22）只能消掉 1 条。

风险集中在三条边界上：**发布产物的边界**（S-1 / M-7 / M-8 / M-9）、**验收工具链的可信度**
（S-5 / M-6）、**文档作为契约的边界**（S-2 / S-3 / S-4 / M-10）。

---

## 1. 审计执行摘要

| 门禁 / 扫描 | 结果 |
|---|---|
| `pnpm lint` | ✅ exit 0 |
| `pnpm typecheck` | ✅ exit 0 |
| `pnpm test` | ✅ 12 文件 / **308 测试全绿**（2.16s） |
| `pnpm -C apps/docs typecheck` | ✅ exit 0 |
| `pnpm -C apps/docs lint`（biome） | ✅ Checked 29 files，No fixes applied |
| `pnpm -C playgrounds/{react,vue,next} typecheck` | ✅ 全部 exit 0 |
| CodeQL（Default setup，4 语言） | ✅ **5 告警 / 0 open**（2 已修、3 已按「误报」dismiss） |
| Secret scanning + push protection | ✅ 已启用，无告警 |
| Dependabot alerts | ⚠️ **10 open（8 high）**，全为 `tar@7.5.22` |
| Dependabot Updates 运行 | ⚠️ 8 次失败（`pull_request_exists_for_security_update`） |
| Open issues | ✅ 0 |
| Open PRs | 2（#21 npm-minor-patch 组、#22 tar 7.5.24） |
| `.changeset/` | ✅ 无未消费条目（发版门禁可通过） |

**未执行**（只读约束）：`pnpm build`、`pnpm install`、`pnpm verify:package`、`pnpm test:acceptance`、
`playgrounds/nuxt typecheck`、引擎矩阵（WebKit / Blink / Firefox 实机取证）。

---

## 2. 阻断级（0 项）

**无阻断级问题。** 判定依据：门禁四件套全绿、工作树与 `origin/main` 同步、`package.json` version 与最新
tag 一致、`.changeset/` 无未消费条目、无 open issue、CodeQL 0 open、发布链路（`release.yml`）的
tag / 版本 / changeset 三重校验当前均可通过。

但 6 项严重问题中，**S-1 / S-2 / S-3 / S-4 属于「已发布即生效」**——不需要任何触发条件，npm 上
`0.7.0` 的消费者或文档站读者已经会遇到。

---

## 3. 严重级（6 项）

### S-1 已发布产物 `dist/nuxt-runtime/composables/index.d.ts` 存在 TS2484 重复导出 + 10 个 minified 别名泄漏

- **问题描述**：Nuxt 自动导入目录的类型声明文件里，`UseThemeAnimationOptions` /
  `UseThemeAnimationResult` 各被导出两次（一次声明式、一次 `export type {}` 转发式），TypeScript 判定为
  导出冲突；同时保留了一行 rollup 压缩后的类型转发，把 10 个单/双字母别名（`C` `G` `I` `M` `Q` `R`
  `a4` `a6` `a7` `l`）暴露成导出名。
- **影响范围**：`theme-switch-animation/nuxt` 的所有 Nuxt 消费者；当前 npm 上的 `0.7.0` 已含此缺陷。
- **触发条件或证据**：
  - 产物 `dist/nuxt-runtime/composables/index.d.ts:670` —
    `export type { CircleHoleGeometry as C, RectProvider as G, ResolvedAnimationOptions as I, MaskGeometry as M, QrGridMaskSpec as Q, RevealMaskSpec as R, ThemeAnimationCellShape as a4, ThemeAnimationOptions as a6, ViewTransitionLike as a7, DomUpdate as l };`
  - 同文件 `:672` `export type UseThemeAnimationOptions = ThemeAnimationOptions;`、
    `:673` `export interface UseThemeAnimationResult`、
    `:707` `export type { UseThemeAnimationOptions, UseThemeAnimationResult };`
  - 根因 `scripts/copy-nuxt-runtime.mjs:57` — 过滤正则
    `/^export \{.*\}(?: from ['"].*['"])?;?$/` 只匹配 `export {`，**不匹配 `export type {`**
  - **实测复现**：
    `./node_modules/.bin/tsc --noEmit --target es2020 --moduleResolution bundler --module esnext --strict dist/nuxt-runtime/composables/index.d.ts`
    → exit 2，两条
    `error TS2484: Export declaration conflicts with exported declaration of 'UseThemeAnimationOptions' / 'UseThemeAnimationResult'`
    （注：加 `--skipLibCheck` 会完全跳过 `.d.ts` 自身检查、返回 exit 0，因此该检查必须**不带** `skipLibCheck`）
- **原因分析**：`copy-nuxt-runtime.mjs` 的「自包含声明」策略是「过滤掉所有 import 与 `export {}` 转发，
  再给顶层声明加 `export`」。`export type {}` 落在过滤规则的盲区，于是既没被删掉、也没被重新声明——
  而这两个名字恰恰已经被同文件的顶层声明导出过，形成重复导出。别名泄漏同理：那是 rollup 从共享类型块
  转发出来的 `local as minified` 语句。
- **实际影响面修正**：Nuxt 生成的 tsconfig 默认 `skipLibCheck: true`
  （实测 `playgrounds/nuxt/.nuxt/tsconfig.json:138`），因此**多数 Nuxt 消费者不会看到 TS2484**；但
  `skipLibCheck: false` 的项目会直接红。别名泄漏是否被 unimport 注册成全局类型名，取决于 unimport
  实现，未实机验证——但文件层面的泄漏是确证事实。
- **非破坏性改进建议**：把过滤条件扩成
  `/^export\s+(?:type\s+)?\{.*\}(?:\s+from\s+['"].*['"])?;?$/`，并对含 `as <短名>` 的转发行单独识别后
  丢弃；产物生成后加断言「不得出现 `export type {` 与单/双字母导出名」。更彻底的方案见 M-9（改白名单导出）。
- **验证方式**：`pnpm build` 后 `grep -n "^export type {" dist/nuxt-runtime/composables/index.d.ts`
  应无输出；再跑一次上面那条**不带** `--skipLibCheck` 的 `tsc --noEmit` 应 exit 0。

### S-2 `finished` 会 reject，与 React / Vue JSDoc 及双语 README 的「不会 reject」承诺矛盾

- **问题描述**：core 的 `runThemeTransition` 在非跳过类错误上会 `throw error`（让 `finished` reject），
  但适配层 JSDoc 与两份 README 都向用户承诺「错误已在库内消化，不会 reject」。按文档写 `await finished`
  而不加 `try/catch` 的用户，遇到真实错误时会被未捕获的 rejection 打中。
- **影响范围**：所有按 README / JSDoc 编写「动画期间禁用按钮」惯用法的 React / Vue / Nuxt 用户。
- **触发条件或证据**：
  - 实现 `packages/core/src/orchestrate.ts:278-279` —
    `if (isSkippedTransitionError(error)) return` / `throw error`
  - 矛盾声明四处：`packages/react/src/index.ts:41`、`packages/vue/src/index.ts:38`
    （均为「错误已在库内消化，不会 reject」）、`README.md:62`（`it never rejects`）、
    `docs/README.zh-CN.md:68`（「降级时立即结算，不会 reject」）
  - **实现侧反证**：`packages/core/src/orchestrate.dom.test.ts:783-794` —
    `it('domUpdate 抛错：立即移除样式，finished reject 原错误')` 内含
    `await expect(result.finished).rejects.toBe(error)`
- **原因分析**：`orchestrate.ts:286` 挂的 `finished.catch(() => {})` 只消除全局 `unhandledrejection`
  噪音，**不改变 `finished` 本身仍会 reject** 这一事实。文档把「库内挂了静默 catch」误写成了
  「不会 reject」。这是典型的文档领先于实现（0.6.0 加静默 catch 时只更新了注释意图，没核对契约措辞）。
- **非破坏性改进建议**：二选一并四处同步——
  ① 改文档为「除转场被跳过（AbortError）外，`finished` 会 reject；库内已挂静默 catch 避免全局噪音，但
  显式 `await` 仍需自行捕获」；
  ② 或在 core 侧改为永不 reject（把非跳过错误也吞掉并记录），但这会削弱 `domUpdate` 抛错的可观测性，
  且需同步改 `orchestrate.dom.test.ts:783-794`。
  **推荐 ①**（纯文档改动，零行为变更）。
- **验证方式**：读 `orchestrate.ts:263-288` 与 `orchestrate.dom.test.ts:783-794` 即可确认；
  `pnpm vitest run packages/core/src/orchestrate.dom.test.ts` 应绿（证明 reject 是被测试固化的**预期行为**）。

### S-3 `docs/README.zh-CN.md:42` 教用户从主入口 import `useThemeAnimation`，主入口并不导出它

- **问题描述**：中文 README 的安装小节写「React / Vue / Next.js 从主入口导入」，但主入口
  `theme-switch-animation`（`dist/index.mjs`）只导出 core 的框架无关 API，`useThemeAnimation` 只在
  `./react` 与 `./vue` 子路径上。照做的用户会得到
  `SyntaxError: The requested module does not provide an export named 'useThemeAnimation'`。
- **影响范围**：中文文档读者（`docs/README.zh-CN.md` 是中文全文版，npm 只渲染英文 `README.md`，
  故影响 GitHub 中文读者）。
- **触发条件或证据**：`docs/README.zh-CN.md:40-44`；`packages/core/src/index.ts` 全文（146 行）无
  `useThemeAnimation`；`packages/core/src/index.test.ts:7-134` 用 `Object.keys(core).sort()` 精确钉住
  导出面，其中无 `useThemeAnimation`。
- **原因分析**：英文版 `README.md` 的最小示例用的是正确的 `from 'theme-switch-animation/react'`，
  中文版把「从主入口导入」这句概括写进了安装说明，与示例代码自相矛盾。
- **非破坏性改进建议**：把这句改成「React / Next.js 从 `theme-switch-animation/react` 导入，Vue 从
  `theme-switch-animation/vue` 导入，Nuxt 3+ 走模块自动导入（无需 import）」，与同文件后文的三个示例对齐。
- **验证方式**：`grep -n "useThemeAnimation" packages/core/src/index.ts` 应零命中；
  `node -e "import('theme-switch-animation').then(m=>console.log('useThemeAnimation' in m))"` 应为 `false`。

### S-4 文档站 Vue / Nuxt 快速开始样例的 `triggerRef` 写法错误，用户复制即失败

- **问题描述**：`quick-start.tsx` 的 Vue 与 Nuxt 两个代码样例把 `triggerRef` 当裸值赋值
  （`triggerRef = el`），而库类型是 `Ref<T | null>`，必须写 `triggerRef.value = el`。Nuxt 样例还完全
  没有 `useThemeAnimation()` 调用，模板里直接用了三个未声明标识符。
- **影响范围**：文档站（`theme-switch-animation.baiwumm.com`）所有照抄快速开始的 Vue / Nuxt 用户——
  这是转化漏斗最上游。
- **触发条件或证据**：
  - `apps/docs/components/landing/quick-start.tsx:94`（Vue 样例）—
    `<button :ref="(el) => (triggerRef = el)" @click="toggleTheme">`
  - `apps/docs/components/landing/quick-start.tsx:115`（Nuxt 样例）— 同一写法；且 `:106-118` 整段只有
    `nuxt.config.ts` + `<template>`，无 `<script setup>`、无 `useThemeAnimation()`
  - 库侧类型 `packages/vue/src/index.ts:33` — `triggerRef: Ref<T | null>`；产物 `dist/vue.d.ts:8` 同
  - **三个可运行 playground 的正确写法**：`playgrounds/vue/src/ThemeButton.vue:99-101`、
    `playgrounds/nuxt/components/ThemeButton.vue:105-107` 均为
    `triggerRef.value = (el as HTMLButtonElement | null) ?? null`
- **原因分析**：两重失败——
  ① `const { triggerRef } = useThemeAnimation(...)` 解构出的是 `const`，赋值在运行时抛
  `TypeError: Assignment to constant variable`（TS 报 TS2588 / TS2632）；
  ② 即使绕过编译，`useThemeAnimation` 内部读的是 `triggerRef.value`，永远是 `null` → 库拿不到
  `getBoundingClientRect()`，CIRCLE 等中心扩散类动画**静默回落到视口中心**
  （与 `theme-toggle.tsx:18-20` 注释描述的失败模式一致）。
  样例与 playground 脱节，说明门面清单（`AGENTS.md`）只覆盖了计数与类型名，没覆盖**代码样例的语义正确性**。
- **非破坏性改进建议**：
  ① Vue / Nuxt 样例照抄 playground 的 `setTrigger` 桥接函数（`<script setup>` 里声明一次，模板只写
  `:ref="setTrigger"`）；
  ② Nuxt 样例补上 `const { triggerRef, toggleTheme, isDark } = useThemeAnimation()`（自动导入，
  无需 import），与 `packages/nuxt/src/runtime/composables/index.ts:9` 对齐；
  ③ 把「代码样例语义正确性」补进 `AGENTS.md` 的门面清单。
- **验证方式**：把样例粘进 `playgrounds/vue` 跑 `pnpm -C playgrounds/vue typecheck`
  （只读 `vue-tsc --noEmit`）即可复现 TS 报错；运行时回落视口中心需浏览器实测。

### S-5 jitter-lab 的 `--direction` 一个 flag 承担两种语义，仓库内 3 处文档用法必然崩溃

- **问题描述**：`scripts/jitter-lab/run.mjs` 把 `--direction` 既当作「collapse / expand」（决定起始
  主题），又原样透传给 `lab.html` 当作蒙版方向（`ltr / rtl / ttb / btt`）。后者有白名单校验，前者不校验。
  仓库内**全部 3 处**文档用法都传 `--direction=expand`，在默认 seek 模式下必然抛错。
- **影响范围**：jitter-lab 是硬约束 #2（末帧必须完全覆盖）唯一的像素取证实验台；
  `docs/next-steps.md` 里「系统缩放 125% / 150% 待排查」项的**规定排查命令**也在此列——
  该待办实际上无法按文档执行。
- **触发条件或证据**：
  - `scripts/jitter-lab/run.mjs:258` — `const direction = String(args.direction ?? 'collapse')`；
    `:322` — `const startTheme = direction === 'collapse' ? 'dark' : 'light'`（语义 A）
  - `scripts/jitter-lab/run.mjs:353` —
    `if (args.direction) startOpts.push(\`direction: ${JSON.stringify(String(args.direction))}\`)`（语义 B，无白名单）
  - `scripts/jitter-lab/lab.html:209-214` — `resolveDirection` 白名单 `['ltr','rtl','ttb','btt']`，
    未知值 `throw new Error('未知方向 "…"，可选：…')`；`:240` 在 `start()` 内无条件调用
  - `labStartExpr` 消费点：`run.mjs:634`（live 模式）、`:668`（默认 seek 模式）
  - **3 处文档用法**：`scripts/jitter-lab/run.mjs:10`、`:12`、`docs/next-steps.md:25`
- **原因分析**：`--direction` 的两种语义在实验台演化中叠到了同一个 flag 上，`run.mjs` 侧不校验就透传，
  `lab.html` 侧严格校验，于是「崩溃」成了唯一的失败模式。更危险的**反向**是静默错误：传
  `--direction=ltr` 时 `startTheme` 被算成 `'light'`（因为 `'ltr' !== 'collapse'`），起始主题从「收起」
  变成「扩散」却不报错——跑出来的基线帧是错分支的。
- **非破坏性改进建议**：拆成两个 flag——`--direction` 只保留 `collapse` / `expand`（决定起始主题），
  新增 `--mask-direction` 传给 lab；或在 `run.mjs:353` 加白名单
  `['ltr','rtl','ttb','btt'].includes(args.direction)` 才透传。同时同步 3 处文档。
- **验证方式**：需实机 Chrome。`node scripts/jitter-lab/run.mjs --direction=expand --dsf=1` 现状应抛
  `未知方向 "expand"`；修好后应正常输出基线帧 + seek 轨迹。

### S-6 10 个 open Dependabot 告警（8 high）全为 `tar@7.5.22`，且 PR #22 只能消掉 1 个

- **问题描述**：`tar@7.5.22` 有 10 条 open 安全告警（8 high + 2 medium），但仓库唯一的 tar PR（#22，
  升到 7.5.24）只修复其中 1 条；其余 9 条的 `first_patched_version` 是 `8.0.0`，而依赖链上游
  `@mapbox/node-pre-gyp@2.0.3` 声明 `"tar": "^7.4.0"`，**不加 pnpm override 装不上 8.x**。同时
  Dependabot Updates 已有 8 次运行因 `pull_request_exists_for_security_update` 失败。
- **影响范围**：**仅仓库自身的开发 / CI 环境**——`tar` 是构建期传递依赖
  （`@vercel/nft@1.11.0` → `@mapbox/node-pre-gyp@2.0.3` → `tar@7.5.22`），发布包零运行时依赖
  （根 `package.json` 无 `dependencies`、`files: ["dist"]`），**消费者不受影响**。但 open 告警会让仓库的
  security 面板长期不干净，且失败的 Dependabot 运行是持续的红灯噪音。
- **触发条件或证据**：
  - `gh api repos/baiwumm/theme-switch-animation/dependabot/alerts` → 10 条 open，全 `tar@7.5.22`，
    `scope: runtime`、manifest `pnpm-lock.yaml`；CVE-2026-140237（medium）、
    -140242 / -140235 / -140245 / -140250 / -140249 / -140241 / -140248 / -140251 / -140252（均 high）
  - 9/10 的 `first_patched_version: 8.0.0`；仅 #198 在 `7.5.24` 修复
  - 上游约束：`@mapbox/node-pre-gyp@2.0.3` 的 `package.json` 声明 `"tar": "^7.4.0"`
  - PR **#22**「chore(deps): bump tar from 7.5.22 to 7.5.24」— MERGEABLE，CI 双矩阵绿、
    CodeQL NEUTRAL、GitGuardian SUCCESS
  - 8 次「Dependabot Updates」运行于 2026-12-03 ~ 12-04 失败，错误均为
    `pull_request_exists_for_security_update`
- **原因分析**：`tar` 是 `node-pre-gyp` 用来解包预编译二进制的工具，其 CVE（路径穿越 / 符号链接类）在
  「解压不可信归档」场景才可利用；本仓库的 tar 只处理 npm registry 下载的包，实际可利用性低。
  但「低可利用」不等于「可以挂着」——open 的 high 告警会掩盖未来真正需要关注的新告警。
- **非破坏性改进建议**：
  ① 先合 PR #22（消 1 条、且让 Dependabot Updates 停止失败）；
  ② 在 `pnpm-workspace.yaml` 的 `overrides` 里加 `tar@7: ^8.0.0`（与现有 `minimatch@10` / `glob@13`
  同款写法）把 7.x 全量抬到 8.x——**风险点是 node-pre-gyp 2.0.3 是否兼容 tar 8 的 API**，需先在分支上跑
  `pnpm install` + `pnpm build` + 四件套验证；
  ③ 若 tar 8 不兼容，退路是给 Dependabot 告警写 dismissal 说明（如同 CodeQL #2/#3/#4 的处理方式），
  把理由记进 `docs/requirements.md` §10。
- **验证方式**：
  `gh api repos/baiwumm/theme-switch-animation/dependabot/alerts --jq '[.[]|select(.state=="open")]|length'`
  目标为 0；加 override 后 `pnpm install --frozen-lockfile` + 四件套全绿。

---

## 4. 中等级（15 项）

### M-1 降级路径的 `finished` 缺 `.catch`，且同步抛错 / reject 语义与动画路径不对称

- **问题描述**：`runThemeTransition` 的降级分支（SSR / 无 `startViewTransition` /
  `prefers-reduced-motion`）直接 `Promise.resolve(domUpdate()).then(...)` 返回，既没挂静默 catch，
  也没包 try/catch。`domUpdate` 同步抛错会**同步冒泡**（而非返回 rejected promise），异步抛错则变成
  无人消费的 unhandled rejection。
- **影响范围**：SSR 渲染阶段、Firefox < 144、Safari < 18、开启「减少动态效果」的用户——所有走降级
  路径的场景。
- **触发条件或证据**：`packages/core/src/orchestrate.ts:167-169`；对照动画路径 `:286-288` 的三重
  `catch(() => {})`。
- **原因分析**：降级分支是后加的快捷路径，没复用动画路径的错误处理约定。
  `Promise.resolve(domUpdate())` 中的 `domUpdate()` 在 `Promise.resolve` **之前**求值，所以同步抛错
  直接穿透函数——调用方 `runThemeTransition(...)` 本身抛异常，拿不到 `{ animated: false, finished }`
  这个返回值。
- **非破坏性改进建议**：改为
  `const result = Promise.resolve().then(() => domUpdate()).then(() => undefined)`
  （把同步抛错转成 rejection，与动画路径语义一致），并补 `result.catch(() => {})`；或至少在返回前
  `try { ... } catch (e) { return { animated: false, finished: Promise.reject(e) } }`。
- **验证方式**：`pnpm vitest run packages/core/src/orchestrate.dom.test.ts`；新增一条「降级路径 +
  `domUpdate` 同步抛错」的用例，断言 `runThemeTransition` 不抛、`finished` reject。

### M-2 `easing` 与 `animationType` 未校验即插进注入的 `<style>`；`SECURITY.md` 的范围描述写反

- **问题描述**：`resolveAnimationOptions` 对 9 个选项都有 `isValid*` 守卫，唯独 `animationType` /
  `duration` / `easing` / `darkClassName` 直接 `??` 透传。其中 `easing` 与 `animationType` 会被**原样
  字符串插值**进注入 `<head>` 的 `<style>`，构成 CSS 注入面（可闭合声明、注入任意 CSS 规则）。
  `SECURITY.md:23` 把 `darkClassName` 列为注入面（它其实只进 `classList`、从不进 CSS），却漏了真正会进
  CSS 的 `animationType`。
- **影响范围**：任何把用户输入 / URL 参数 / 远端配置传给 `easing` 或 `animationType` 的应用
  （文档站与 playground 都是硬编码，实际风险在下游）。
- **触发条件或证据**：`packages/core/src/types.ts:177-180`（无守卫的四项）；
  `packages/core/src/styles.ts` 的 `${EASING_VAR}: ${easing};` 与
  `getAnimationName(type)` = `` `theme-switch-${type}` ``（均未转义）；`SECURITY.md:23`。
- **原因分析**：`isValid*` 家族是逐个选项补的（slatWidth → cellSize → cellShape → waveWidth →
  bladeCount → reverse），补到 `easing` 时停下了——因为 `easing` 语义上「任意合法 CSS
  timing-function」，作者选择信任调用方。但「任意合法 timing-function」与「任意字符串」不是一回事：
  前者可以用 `CSS.supports('transition-timing-function', v)` 校验。
- **非破坏性改进建议**：
  ① `easing` 加 `CSS.supports` 校验（浏览器端可用；SSR / Node 下 `CSS` 不存在时回落默认，与 `isValid*`
  的静默回落策略一致）；
  ② `animationType` 加 `Object.values(ThemeAnimationType).includes()` 守卫（与 `isValidDirection` 同款）;
  ③ 修正 `SECURITY.md:23`，把 `darkClassName` 移出、把 `animationType` / `easing` 写进。
- **验证方式**：`pnpm vitest run packages/core/src/types.test.ts packages/core/src/styles.test.ts`；
  新增用例断言
  `resolveAnimationOptions({ animationType: 'x}body{display:none' }).animationType === 'circle'`。

### M-3 `waitForThemeSync` 观察全部属性，任意 `data-*` 变更即判定「已同步」

- **问题描述**：受控模式的同步等待协议用 `MutationObserver` 观察 `<html>` 的**全部**属性，且判定条件是
  「任何 `data-*` 属性变更即 settle(true)」。如果外部主题系统（或页面上任何其他逻辑）在 300ms 窗口内
  改了任意 `data-*`（例如 `data-scroll-locked`、`data-state`），等待会**提前假成功**——
  `waitForThemeSync` 返回 `synced: true` 但暗色 class 还没落地，浏览器随即截图，播放一段「旧→旧」的
  空转动画。
- **影响范围**：所有受控模式用户（`next-themes` 走 class 不受影响，但 `data-theme` 型外部系统、
  以及页面上有其他 `data-*` 写入的框架会命中）。
- **触发条件或证据**：`packages/core/src/controlled-sync.ts` —
  `observer.observe(doc.documentElement, { attributes: true })`（无 `attributeFilter`）；
  `if (name !== null && name.startsWith('data-')) return settle(true)`。
- **原因分析**：协议设计时假设「`<html>` 上的 `data-*` 变更 = 主题系统写入」，这在单一职责页面成立，
  但 `<html>` 是全页共享节点——路由库、无障碍库、动画库都可能往它写 `data-*`。
- **非破坏性改进建议**：
  ① `attributeFilter` 精确到 `[resolved.darkClassName, 'data-theme', 'data-color-mode', 'data-mode']`
  （或至少加上 `attributeFilter` 收窄到主题相关属性）；
  ② 判定从「任意 `data-*` 变更」收紧为「目标属性变更 **且** 变更后的值与 `nextIsDark` 期望一致」——
  这样即使外部系统先写了别的主题值，也不会假成功。
- **验证方式**：`pnpm vitest run packages/core/src/controlled-sync.test.ts`；新增用例：观察期内先改
  `data-scroll-locked` 再改 `data-theme`，断言 `synced` 仍为 `false`（现状为 `true`）。

### M-4 React / Vue 适配层在模式由非受控转为受控后不停止 `observeThemeClass`

- **问题描述**：两个适配层在 mount 时用 `optionsRef.current` 决定模式并注册 `observeThemeClass`，
  effect 的依赖数组是 `[]`。若组件挂载时是非受控、之后父组件补上 `isDark` + `onChange` 变成受控，
  已注册的观察器**不会停止**——代码注释声称会停止，与实现不符。
- **影响范围**：动态切换受控 / 非受控的组件（罕见但真实：例如主题系统初始化后才注入 provider）。
- **触发条件或证据**：`packages/react/src/index.ts` 的 mount effect（`optionsRef.current` + `[]` deps，
  注释声称模式切换时停止观察器）；`packages/vue/src/index.ts` 的 `onMounted` 同款。
- **原因分析**：`[]` 依赖数组是「只跑一次」的刻意选择（避免每次 options 变化重注册观察器），但它同时把
  「模式变化」也排除在重跑条件之外，注释描述的清理逻辑没有对应的依赖项。
- **非破坏性改进建议**：把 effect 依赖改为 `[mode]`（`mode` 已在 Vue 侧是 `computed`、React 侧由
  `resolveMode` 派生），在 cleanup 里调用 `observeThemeClass` 返回的停止函数；或在注释里改为事实描述
  （「观察器在 unmount 时停止，模式切换不重注册」）——若后者，需评估双模式并存是否会互相覆盖主题。
- **验证方式**：`pnpm vitest run packages/react/src/index.test.tsx packages/vue/src/index.test.ts`；
  新增用例：先以非受控挂载，再 rerender 补上 `isDark` + `onChange`，断言观察器已被 disconnect。

### M-5 CI 有三处盲区：不跑 `verify:package`、不跑 `apps/docs lint`、不构建 `apps/docs`

- **问题描述**：`ci.yml` 只覆盖 Lint（根 eslint）/ Typecheck / Test / Build（根 tsup）/
  Typecheck docs & playgrounds。**产物校验、文档站 lint、文档站静态导出构建三项都不在 CI 里**——
  前两者只靠人工，第三者只在合并后由 EdgeOne 执行。
- **影响范围**：`files` / `exports` / `dist` 布局的破坏性改动要到打 tag 那一刻才暴露；文档站的构建期
  错误（静态导出与组件不兼容、HeroUI 客户端边界缺失、`optimizePackageImports` 解析失败、`metadata`
  序列化）不会让 PR 变红。
- **触发条件或证据**：`.github/workflows/ci.yml:39-65` 全部步骤；`verify:package` 只在
  `.github/workflows/release.yml:88-91`；`eslint.config.js:14-15` 明确把 `apps/docs/**` 排除在根
  eslint 外；`AGENTS.md:117-121` 把 `apps/docs` 的 biome 描述为「保持常绿」——是承诺而非机制。
- **原因分析**：`ci.yml:54-55` 的注释已记录过同类教训（「v1.15 该盲区已致两起文档站编译/运行错误」），
  当时只补了 typecheck，**没补 lint 与 build**，盲区从 typecheck 转移到了 build。
- **非破坏性改进建议**：在 `ci.yml` 的 Build 之后加两步——`pnpm verify:package`（纯
  `npm pack --dry-run`，无副作用）与 `pnpm -C apps/docs lint`（biome 纯静态检查）；再加一步
  `pnpm -C apps/docs build`（成本约 1–2 分钟，收益是把文档站构建失败从「合并后 EdgeOne 炸」提前到
  「PR 变红」）。若额度敏感，可用 `paths` 过滤只在命中 `apps/docs/**` / `packages/**` 时跑 build
  （与 `deploy-docs.yml:20-27` 的 paths 一致）。
- **验证方式**：本地先跑 `pnpm verify:package` 与 `pnpm -C apps/docs lint`（本次审计已确认两者当前
  均为绿），再加进 CI。

### M-6 `pnpm test:acceptance` 存在三处假绿，`cdp-measure.mjs` 恒返回 0

- **问题描述**：`test:acceptance` 串了 7 个 CDP 脚本，其中至少三处让「7 项全绿」具有误导性：
  ① `cdp-measure.mjs` 全程无断言，`timeouts` 只打印不判定，只要 CDP 连得上就 100% exit 0——而它恰恰是
  唯一量化「§5.4 协议超时兜底」的脚本；
  ② `cdp-nuxt93.mjs` 头部声称「脚本自动完成配置切换与重建 / 组二自动重启」，实际全文无
  `child_process` / `spawn` / `execSync`，且写的环境变量名 `NUXT_COLOR_MODE_SUFFIX` 在仓库里**只出现在
  它自己的注释里**，真实变量是 `ACCEPTANCE_DARK_CLASS_SUFFIX`——§9-3 组二（classSuffix 可配置性）
  从未被自动化覆盖；
  ③ `cdp-measure.mjs` 结束时把 `Emulation.setCPUThrottlingRate 6x` +
  `Network.emulateNetworkConditions`（Slow 3G，2000ms 延迟）留在 target 上且从不还原，污染后续
  vue-rapid / nuxt93 / nuxt-animtypes 三个脚本的固定 `sleep(5000/6000)`。
- **影响范围**：`pnpm test:acceptance` 的验收结论可信度；`docs/requirements.md` §9-3 组二的覆盖声明。
- **触发条件或证据**：
  - `scripts/cdp-measure.mjs:117` `if (delta > TIMEOUT_MS) timeouts++`；`:124-128` 只 `console.log`；
    `:132-135` 的 `process.exit(1)` 仅在 `main().catch` 异常路径
  - `scripts/cdp-measure.mjs:86-90` 循环内设仿真、`:126-130` 循环结束即 `close()`，无还原
  - `scripts/cdp-nuxt93.mjs:5-8` 头部声明 vs 全文
    `grep -c "child_process\|spawn\|execSync"` = **0**
  - `grep -rn NUXT_COLOR_MODE_SUFFIX` 全仓**仅**命中 `scripts/cdp-nuxt93.mjs:6`；真实变量见
    `playgrounds/nuxt/nuxt.config.ts:7` `process.env.ACCEPTANCE_DARK_CLASS_SUFFIX`
  - `package.json:58` 串行顺序：consistency → darkcycle → hydration → **measure** → **vue-rapid** →
    **nuxt93** → **nuxt-animtypes**
- **原因分析**：① 观测脚本与门禁脚本混在同一条命令里——`cdp-measure` 的定位是「测量并打印」，但被放进了
  门禁链；② 头部注释描述的是**设计意图**，实现从未跟上，环境变量名也在改名时漏改；③ CDP 的
  `Emulation` / `Network` 域是 target 级会话状态，跨 `Page.navigate` 持续生效，脚本作者按「每次
  navigate 重置」的直觉写的。
- **非破坏性改进建议**：
  ① 给 `cdp-measure.mjs` 加显式阈值断言（任一 profile `timeouts / samples > X%` 或
  `p95 > TIMEOUT_MS` → `process.exit(1)`），或提供 `--assert` 开关；
  ② 修正 `cdp-nuxt93.mjs` 头部注释为事实描述（组二需手动设 `ACCEPTANCE_DARK_CLASS_SUFFIX=-mode`
  重建重启后带 `ACCEPTANCE_DARK_CLASS=dark-mode` 单独运行），或补上真正的 `spawn` 自动化；
  ③ 每个脚本在 `finally` 里显式还原仿真状态（`Emulation.setCPUThrottlingRate {rate:1}` +
  `Network.emulateNetworkConditions {latency:0, downloadThroughput:-1, uploadThroughput:-1}` +
  `Page.removeScriptToEvaluateOnNewDocument`），或把会话生命周期下沉到 `cdp-lib.mjs` 统一管理。
- **验证方式**：需实机 Chrome + 三个 playground 服务。把 `TIMEOUT_MS` 临时改小跑一次 `cdp-measure` 应
  看到 exit 0（复现假绿）；连续跑两遍 `pnpm test:acceptance`，第二遍与第一遍结果不一致即复现 ③。

### M-7 `@nuxt/schema` 是 `dist/nuxt.d.ts` 的硬依赖，却未声明为 peerDependency

- **问题描述**：发布产物的类型入口第一行就 `import { NuxtModule } from '@nuxt/schema'`，但根
  `package.json` 的 `peerDependencies` 只有 `react` / `react-dom` / `vue` / `@nuxt/kit`。
- **影响范围**：Nuxt 消费者跑 `nuxt typecheck` / `tsc` 时可能 TS2307
  `Cannot find module '@nuxt/schema'`，或退化成 `any`（丢类型）。
- **触发条件或证据**：`dist/nuxt.d.ts:1` — `import { NuxtModule } from '@nuxt/schema';`；
  根 `package.json:33-38` 的 peer 列表；`tsup.config.ts:39` 的 `external: [..., '@nuxt/schema']`
  （刻意保持外部）；`packages/nuxt/package.json` 把 `@nuxt/schema` 放在 devDependencies（外部无人声明）。
- **原因分析**：pnpm 默认 isolated 布局下，`@nuxt/schema` 只在 `nuxt` 的虚拟存储里，不会在消费者项目根
  `node_modules` 可见。npm / yarn 的扁平化布局可能侥幸能解析，所以问题呈环境相关、难复现——这正是
  「零 peer 警告但类型丢失」的典型形态。
- **非破坏性改进建议**：在 `peerDependencies` + `peerDependenciesMeta` 里补
  `"@nuxt/schema": ">=3"` 且 `optional: true`（与 `@nuxt/kit` 同级同性质）。
- **验证方式**：仓库外新建 pnpm + Nuxt 4 最小项目，装发布包后
  `import mod from 'theme-switch-animation/nuxt'` 并跑 `nuxt typecheck`；或消费者根目录
  `node -e "console.log(require.resolve('@nuxt/schema'))"` 看是否可解析。

### M-8 `exports` 缺 `default` 条件且无 `main` / `types` 回退，CJS 与 node10 解析整条链失败

- **问题描述**：四个子路径的 exports 都只有 `{"types": …, "import": …}`，包根也没有 `main` / `module` /
  `types` / `typings` 顶层字段。Node 的 CJS 解析条件是 `node` + `require` + `default`，三者皆不匹配 →
  `ERR_PACKAGE_PATH_NOT_EXPORTED`；TS `moduleResolution: "node"`（node10）用户忽略 `exports`、
  只看 `types` / `main`，两者都没有 → 找不到声明文件。
- **影响范围**：Node ≥20.19 / 22.12 的 `require(esm)` 场景（主动放弃了双模能力）；jest / ts-jest、
  部分 SSR 运行时、老版 webpack 4 等走 node10 解析的工具链。
- **触发条件或证据**：`package.json:11-28`（四个子路径仅两个条件）、全文无 `main` / `types`；
  **仓库内自证**：`playgrounds/nuxt/scripts/prepare.mjs:14-19` 注释——「根包 exports 只声明了
  types/import，CJS 的 `require.resolve` 会因缺少 require 条件而误报不可解析」。
- **原因分析**：ESM-only 是刻意决策（`"type": "module"` + tsup `format: ['esm']`），但「ESM-only」与
  「exports 只有 import 条件」是两件事——补一个 `"default"` 不破坏 ESM-only（Node 的 `require(esm)`
  在 22.12+ 原生支持），却能让 CJS 侧解析成功。
- **非破坏性改进建议**：每个子路径补 `"default": "./dist/xxx.mjs"`（放最后）；包根补
  `"main": "./dist/index.mjs"` + `"types": "./dist/index.d.ts"` 作为 node10 回退（对 exports-aware
  解析器无副作用）；顺手加 `"./package.json": "./package.json"`。**注意联动**：
  `scripts/verify-package.mjs:19-22` 假定每个 entry 只有 `types` / `import` 两个键，补 `default` 后
  `entry.types.replace` 仍可用（`types` 键还在），但建议同步改成遍历 `Object.values(entry)`（见 L-3）。
- **验证方式**：`node -e "console.log(require.resolve('theme-switch-animation'))"`（Node 22.12+ 应能
  解析）；`node -e "require('theme-switch-animation')"`；用 `tsc --moduleResolution node` 的最小工程
  import 四个子路径看是否报 TS2307。

### M-9 Nuxt 自动导入面：d.ts 导出 134 个名字 vs mjs 6 个值；`packages/nuxt/src/runtime/composables/index.ts` 是构建死代码

- **问题描述**：两个问题同源。
  ① 生成的 `dist/nuxt-runtime/composables/index.d.ts` 把整个 core 共享类型块全部 `export` 化
  （134 行 `^export`），含 `Point` / `Size` / `RectProvider` 这类极常见名字，以及
  `export declare const SLAT_WIDTH_DEFAULT = 72` 这类**运行时并不存在**的值声明；而同目录的
  `index.mjs` 只是 `dist/vue.mjs` 的副本，只有 6 个值导出。
  ② `packages/nuxt/src/runtime/composables/index.ts`（声明了 6 值 + 5 类型，是「意图声明」）
  **从不参与构建**——`copy-nuxt-runtime.mjs:78-79` 复制的是 `dist/vue.mjs`，与该源文件无关。
- **影响范围**：Nuxt 消费项目的全局自动导入命名空间被污染（`Point` / `Size` 撞名会触发 TS 重复标识符）；
  `export declare const X` 会被 unimport 当作可自动导入的**值**，但 `index.mjs` 里没有该导出，
  用户一旦使用就是 Vite 运行时 `does not provide an export named`。
- **触发条件或证据**：`dist/nuxt-runtime/composables/index.d.ts` 的 `grep -c "^export"` = **134**；
  `dist/nuxt-runtime/composables/index.mjs:1123` 的值导出仅 6 个（`SKIP_TRANSITION` /
  `THEME_STORAGE_KEY` / `ThemeAnimationDirection` / `ThemeAnimationType` / `observeThemeClass` /
  `useThemeAnimation`）；`tsup.config.ts:11-16` 的 entry 只有 `packages/nuxt/src/index.ts`（不 import
  runtime 目录）；全仓 `grep "runtime/composables"` 仅命中 `docs/requirements.md` 与该文件自身，
  无任何构建期引用。
- **原因分析**：`copy-nuxt-runtime.mjs` 的策略是「把所有顶层声明加 `export`」（为了自包含），没有白名单。
  源文件的存在本身是对的（它记录了意图），但没有任何机制保证产物与它一致——已经出现偏差。
- **非破坏性改进建议**：让 `copy-nuxt-runtime.mjs` 改为**白名单导出**——只保留
  `packages/nuxt/src/runtime/composables/index.ts` 声明的那组名字（值 6 个 + 类型 5 个），其余内联
  声明去掉 `export` 前缀。这样产物与源码意图单一来源对齐，同时解决 S-1 的别名泄漏（白名单外的转发行
  直接丢弃）。
- **验证方式**：`pnpm build` 后比对 `grep -c "^export" dist/nuxt-runtime/composables/index.d.ts` 与
  源文件导出清单；在 `playgrounds/nuxt` 里写一行 `const x = SLAT_WIDTH_DEFAULT` 观察是否报错
  （当前预期会炸）。

### M-10 文档与实现脱节：`docs/animation-roadmap.md` 内部矛盾、`masks.ts` 注释与实现矛盾、两处 "jsdom 30" 过期

- **问题描述**：三组文档 / 注释与当前实现不符。
- **影响范围**：未来维护者按这些文档做决策会走错方向；`docs/animation-roadmap.md` 是「类型冻结后的
  存档与重启门槛」，其内部矛盾会削弱冻结决策的可信度。
- **触发条件或证据**：
  - `docs/animation-roadmap.md:49` — 「`direction` 对它静默无效（与 RIPPLE / CLOCK_SWEEP 一致）」，
    但 CURTAIN 自 v1.15 起**已消费** `direction`（`packages/core/src/types.ts:74` 明确写「CURTAIN
    控制开合轴（v1.15 起）」，且 `orchestrate.ts:209` 的 `getRevealMaskSpec` 传入 `resolved.direction`）
  - `docs/animation-roadmap.md:108` — 「一个三态选项，实际接入 **5 个类型**」，实际已接入 **11 个**
    （`orchestrate.ts:182-191` 的 `reverseCapable` 名单；文档站 `constants/site.ts:18` 与
    `hero.tsx:16` 都是 11）
  - `packages/core/src/masks.ts:1088-1089` 注释结尾「…违反"末帧必须完全覆盖"，所以 CURTAIN 不接入
    reverse（见 docs/animation-roadmap.md §4）」——**同一文件**的 `getCurtainReverseRevealSpec`
    （`:465-482`）就在实现 CURTAIN 反向
  - `docs/requirements.md:101` 与 `.github/workflows/ci.yml:23` 都写 "jsdom 30"，根 `package.json` 是
    `"jsdom": "^31.0.1"`（`docs/requirements.md:324` 的 §10 修订记录已记 30→31，但正文与 CI 注释没同步）
  - `docs/requirements.md:262`「options 里"仅某类型生效"的局部参数已占 5 个」vs `:328`
    「6 个类型专属参数」（`slatWidth` / `cellSize` / `cellShape` / `waveWidth` / `bladeCount` /
    `blurAmount` = 6）
- **原因分析**：`docs/animation-roadmap.md` 是「存档」文档，按 `AGENTS.md` 约定「历史报告是事实记录，
  绝不改写」——但 §4 / §6 是**活文档性质的现状描述**而非历史记录，冻结决策后 reverse 接入从 5 个扩到
  11 个时没同步。`masks.ts` 那条注释是 P3-11 接入 CURTAIN 反向时留在原地的旧结论。
- **非破坏性改进建议**：
  ① `docs/animation-roadmap.md` 的 :49 与 :108 属于「现状描述」，按 `AGENTS.md`「活文档长期更新」
  更新为 11 个类型 + CURTAIN 消费 direction，并在 `docs/requirements.md` §10 加一条修订记录说明为何
  改动存档文档；
  ② `masks.ts:1088-1089` 注释改为事实描述；
  ③ `docs/requirements.md:101` 与 `ci.yml:23` 的 "jsdom 30" → 31；
  ④ `:262` 与 `:328` 的参数计数统一为 6。
- **验证方式**：读上述行号即可确认；`grep -rn "jsdom 30" docs/ .github/` 应零命中。

### M-11 文档站 `tsconfig.json` 关闭 `strict`，让唯一类型门禁形同虚设

- **问题描述**：`apps/docs/tsconfig.json:7` 是 `"strict": false`，意味着 `strictNullChecks` /
  `noImplicitAny` / `strictFunctionTypes` 全关。而 `pnpm -C apps/docs typecheck` 是文档站在 CI 中的
  **唯一**类型门禁。
- **影响范围**：文档站 26 个 `.tsx` 的可空引用、隐式 any 全部不受检查——而文档站恰恰直接消费
  `theme-switch-animation/react` 的类型，是最需要 null 检查的地方（`resolvedTheme` 服务端为
  `undefined`）。
- **触发条件或证据**：`apps/docs/tsconfig.json:7` `"strict": false`；对照根 `tsconfig.json:13`
  `"strict": true`、`playgrounds/next/tsconfig.json:11` `"strict": true`；`ci.yml:59-65` 的
  「Typecheck docs & playgrounds」步。
- **原因分析**：Next.js 官方模板默认 `strict: true`，这里被显式关掉了——很可能是早期为了绕过 HeroUI /
  next-themes 的类型噪音。
- **非破坏性改进建议**：分步开启——先单独开 `"strictNullChecks": true`，跑一次
  `pnpm -C apps/docs typecheck` 看诊断量；再考虑整体 `strict: true`。若存量诊断过多，可先
  `"strict": true` + `"strictNullChecks": false` 过渡。同时把 `".next"` 加入 `exclude`（`include` 里
  已有显式的 `.next/types/**/*.ts`，exclude 不会误伤），避免本地与 CI 覆盖面不一致（见 L-6）。
- **验证方式**：`pnpm -C apps/docs typecheck`（只读，不需要 dev server）。

### M-12 1.77MB 字体未 preload，且 sans / mono 两个字体栈都指向它

- **问题描述**：`maple-mono-cn-regular.woff2`（1,772,496 字节）只通过 CSS `@font-face` 声明，没有任何
  `<link rel="preload">`；而 `--font-sans-stack` 与 `--font-mono-stack` **都以它开头**，导致全站每一个
  字（含 h1、导航、代码块）都依赖这 1.77MB。
- **影响范围**：文档站首屏 LCP / FOUT——在 4G / 弱网下首屏文字会经历一次明显闪烁
  （`font-display: swap` 意味着先显示回退字体再换）。
- **触发条件或证据**：`apps/docs/app/globals.css:14-23`（`@font-face` + `unicode-range` 覆盖
  `U+4E00-9FFF` 全部 CJK）；`:51-56`（两个栈都指向 `"Maple Mono CN"`）；
  `apps/docs/public/fonts/maple-mono-cn-regular.woff2` = 1,772,496 字节；实测
  `apps/docs/out/index.html` 的 `<link rel="preload">` 只有 `logo-light.svg` / `logo-dark.svg` /
  `cover.jpg` / 一个 script，**无任何字体 preload**。
- **原因分析**：字体声明在 CSS 里，浏览器要等 CSS 下载 + 解析、且确定有文字用到该 `unicode-range` 后才
  发起请求——1.77MB 的请求被推迟到了首屏渲染的关键路径上。这是文档站最大的单项性能风险。
- **非破坏性改进建议**：
  ① 在 `app/layout.tsx` 加
  `<link rel="preload" href="/fonts/maple-mono-cn-regular.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />`
  （React 19 会自动 hoist 到 `<head>`）；
  ② 中期按 `unicode-range` 拆成 2–3 个子集（ASCII / GB2312 常用 / 罕见），让只读英文 + 常用汉字的页面
  少下载；
  ③ 补充 `font-weight: 600` 的独立字重（当前只声明 400，`.eyebrow` 与大量 HeroUI
  `weight="semibold"` 走浏览器合成伪粗体，在等宽字体上尤其明显）。
- **验证方式**：Chrome DevTools → Network 看字体请求的发起时机与耗时；Lighthouse 看 LCP。静态可先
  `grep -o '<link rel="preload"[^>]*>' apps/docs/out/index.html` 确认当前无字体 preload。

### M-13 文档站两处 JS 平滑滚动绕过 `prefers-reduced-motion`，与库自身严格遵守相矛盾

- **问题描述**：`navbar.tsx` 的 Logo 点击与 `hero.tsx` 的「在下方试玩」按钮都用显式
  `behavior: 'smooth'` 调 `scrollTo` / `scrollIntoView`，没有 `prefers-reduced-motion` 判定。
- **影响范围**：系统开启「减少动态效果」的用户，点这两个入口仍会播放平滑滚动。
- **触发条件或证据**：`apps/docs/components/landing/navbar.tsx:41` —
  `window.scrollTo({ top: 0, behavior: 'smooth' })`；`apps/docs/components/landing/hero.tsx:109-112` —
  `document.getElementById('gallery')?.scrollIntoView({ behavior: 'smooth' })`；**对照**
  `apps/docs/components/back-to-top.tsx:43` —
  `const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches` /
  `behavior: reduce ? 'auto' : 'smooth'`。
- **原因分析**：CSSOM View 规范规定**显式传入的 `behavior: 'smooth'` 优先于 CSS `scroll-behavior`
  属性**，因此 `globals.css:255` 的 reduced-motion 全局兜底（`scroll-behavior: auto !important`）管不到
  这两处 JS 调用。在一个本身就是动画库、且 `orchestrate.ts:94-96` 严格跳过动画的文档站上，
  这是自相矛盾。
- **非破坏性改进建议**：最省事且自动正确的做法是**删掉显式 `behavior`**，让 CSS 的
  `html { scroll-behavior: smooth }`（`globals.css:129`）+ reduced-motion override（`:149,255`）
  统一接管；或抽一个共用工具（`back-to-top.tsx:43` 已有逻辑），两处各改一行。
- **验证方式**：浏览器实测——DevTools → Rendering → Emulate CSS media feature
  `prefers-reduced-motion: reduce`，点击 Logo 与「试玩」按钮观察是否仍有平滑滚动。

### M-14 画廊 22 个 `role="radiogroup"` 无 accessible name

- **问题描述**：画廊的参数选择组渲染为 `role="radiogroup"`，但既无 `aria-label` 也无 `aria-labelledby`——
  `{label}` 只是一个视觉兄弟 `<span>`。22 个组里有 4 个 direction 组共享 `LTR/RTL/TTB/BTT` 文本、
  11 个 reverse 组共享 `off/on/auto` 文本。
- **影响范围**：屏幕阅读器用户——播报为「radio group」+ 三个无名 radio，无法知道这组是 duration 还是
  easing；同名 radio 在页面上重复 11 次且无上下文。
- **触发条件或证据**：`apps/docs/components/landing/gallery.tsx:452-460`（`ParamGroup` 内的
  `ToggleButtonGroup`，无 `aria-label`）；`:628-678` 的 Cell / CellSize 两个内联组同样只有 `<span>`；
  `grep -n "aria-label" gallery.tsx` 仅命中 `:582`（播放按钮）；实测
  `apps/docs/out/index.html` 中 `data-slot="toggle-button-group"` 出现 22 次，每处均为
  `role="radiogroup" aria-orientation="horizontal"`，无 name。
- **原因分析**：HeroUI 的 `ToggleButtonGroup` 不自动从视觉 label 推导 accessible name，需要显式传；
  `ParamGroup` 抽出来时只搬了视觉结构。
- **非破坏性改进建议**：给 `ParamGroup` 的 `ToggleButtonGroup` 加 `aria-label={label}`（一行改动），
  两处内联组同理加 `aria-label="Cell shape"` / `aria-label="Cell size"`；或用 `useId()` +
  `aria-labelledby` 关联 `<span>`，语义更准。
- **验证方式**：无需 dev server——`grep -o 'role="radiogroup"[^>]*' apps/docs/out/index.html` 确认当前
  无 name；改动后重新构建再 grep。屏幕阅读器实测（NVDA / VoiceOver）需浏览器。

### M-15 依赖与配置：optional peer 被装成根依赖造成双版本、`engines.pnpm` 与实际配置矛盾、两条 exclude 已过期且父开关不在仓库内

- **问题描述**：三处 pnpm workspace 配置与事实脱节。
- **影响范围**：CI 安装时间与缓存体积；`--frozen-lockfile` 的稳定性；后来者按注释做决策会走错。
- **触发条件或证据**：
  - **optional peer → 根依赖**：`pnpm-lock.yaml:2-3` `settings: autoInstallPeers: true`；`:13-22` 根
    importer 的 `dependencies` 出现 `@nuxt/kit`（specifier `>=3` → **4.5.2**）与 `vue`
    （`>=3` → **3.5.42**）；而 `packages/nuxt` 用 `^4.6.4` → 4.6.4、`packages/vue` 用 `^3.5.46` →
    3.5.46。包条目确实双份（`pnpm-lock.yaml:1227` vs `:1231`；`:5195` vs `:5203`）。根装的
    `@nuxt/kit@4.5.2` 比仓库其它地方**更旧**。
  - **`engines.pnpm` 矛盾**：`package.json:7-10`
    `"engines": { "node": ">=18", "pnpm": ">=9" }` + `:6` `"packageManager": "pnpm@11.24.0"`；而
    `pnpm-workspace.yaml:11-14`（`allowBuilds`）、`:16-17`（`minimumReleaseAgeExclude`）、`:35-37`
    （`trustPolicyExclude`）都是 pnpm 10 / 11 才认识的键——pnpm 9 会**静默忽略**它们，导致 esbuild /
    sharp 不构建，tsup 与 Next 图片处理以「找不到二进制」的形态炸掉，报错完全不指向配置。
  - **两条 exclude 已过期**：`trustPolicyExclude: ['chokidar@4.0.3', 'semver@6.3.1']`——lockfile 里
    **没有 chokidar@4.0.3**（只有 `chokidar@5.0.0` / `6.0.0`），而 `:30-32` 的注释说它是「tsup 的依赖」；
    `minimumReleaseAgeExclude: [vite@8.3.0]`——lockfile 解析的是 `vite@8.3.8`。且仓库根**没有
    `.npmrc`**，`pnpm-workspace.yaml` 里也没有 `minimumReleaseAge` / `trustPolicy` 这两个父设置——
    排除列表没有可排除的对象。
- **原因分析**：① `autoInstallPeers` 是 pnpm 的默认行为，optional peer 被隐式装进根 importer，意图没有
  落在 `package.json` 里；② `engines.pnpm` 是给「消费发布包的环境」写的，但 pnpm 自身也读它来警告；
  ③ exclude 列表是针对具体版本写的，依赖升级后没清理。
- **非破坏性改进建议**：
  ① 在 `pnpm-workspace.yaml` 显式 `autoInstallPeers: false` 后重生成 lockfile，或反过来把
  `@nuxt/kit` / `vue` 显式写成根 `devDependencies` 并对齐到 `^4.6.4` / `^3.5.46`；
  ② 把 `engines.pnpm` 提到 `">=11"`（或至少 `">=10.16"`），并在 `pnpm-workspace.yaml` 注释里注明这些键
  需要 pnpm ≥X；
  ③ 删掉 `chokidar@4.0.3` 与 `vite@8.3.0` 两条并同步注释，把 `minimumReleaseAge` / `trustPolicy` 的
  父设置显式写进仓库（否则 exclude 列表是空转）。
- **验证方式**：`pnpm install --frozen-lockfile --lockfile-only` 看根 importer 是否还出现这两条；
  `pnpm why -w @nuxt/kit` 看双版本来源；`grep -n "chokidar@4.0.3\|vite@8.3.0" pnpm-lock.yaml` 应无命中；
  `pnpm config get trustPolicy` / `pnpm config get minimumReleaseAge` 确认父开关来源。

---

## 5. 低级（12 项）

| # | 问题 | 证据 | 建议 / 验证 |
|---|---|---|---|
| L-1 | `isDevEnvironment` 三处重复实现，且 core 的版本未从 index 导出 | `packages/core/src/types.ts:203`、`packages/react/src/index.ts:57`、`packages/vue/src/index.ts`（用 `import.meta.env?.DEV`）；`packages/core/src/index.ts` 未导出它 | 三处收敛到一处（core 导出、适配层 re-export）。注意 `packages/core/src/index.test.ts:7-134` 精确钉住导出面，加导出需同步该测试 |
| L-2 | `blurMaskCache` 是无上限的模块级 `Map<string,string>` | `packages/core/src/masks.ts` 的 `blurMaskCache` | 加 LRU 上限（如 64 条）或按 `blurAmount` 归一化键（当前键含视口尺寸，视口变化会产生新条目）。`pnpm vitest run packages/core/src/masks.test.ts` 验证 |
| L-3 | `verify-package.mjs` 强耦合 exports 结构且不校验 d.ts 自包含性 | `scripts/verify-package.mjs:19-27`（只取 `entry.types` / `entry.import`）、`:29-39`（`ALLOWED_PREFIXES = ['dist/']` 放行一切） | 改成遍历 `Object.values(entry)`；增加两条断言——「nuxt-runtime d.ts 不得含 `export type {` 与单/双字母导出名」「d.ts 的 `export declare const/function` 名 ⊆ mjs 导出名 ∪ 类型名」。这正是 S-1 / M-9 的漏网 |
| L-4 | `duration` 在 CSS 侧做了 sanitize，但 `scheduleCleanup` 用的是原始值 | `packages/core/src/styles.ts` 的 `safeDuration`；`packages/core/src/orchestrate.ts:114-124` 的 `scheduleCleanup(doc, resolved.duration, node)` | 统一用 sanitize 后的值，避免 `duration: NaN` / 负数让定时器立即或永不触发 |
| L-5 | `QR_GRID_CELL_PX = 64` 与 `CELL_SIZE_DEFAULT = 64` 重复定义 | `packages/core/src/masks.ts`（`QR_GRID_CELL_PX`）；`packages/core/src/types.ts:122`（`CELL_SIZE_DEFAULT`） | 单一来源（masks 从 types 导入） |
| L-6 | `apps/docs/tsconfig.json` 的 `include` 未排除 `.next`，本地与 CI 覆盖面不同 | `apps/docs/tsconfig.json:25-32`（`include` 含 `**/*.ts` / `**/*.tsx`，`exclude` 只有 `node_modules` / `out`）；`ci.yml:56-57` 注释说 CI 干净环境下可过 | `exclude` 补 `".next"`（`include` 里已有显式 `.next/types/**/*.ts`，不误伤）。在有 / 无 `.next` 两种状态下各跑一次 `pnpm -C apps/docs typecheck` 对比 |
| L-7 | `apps/docs/package.json` 两个依赖零引用；`components.json` 别名指向不存在的目录 | `apps/docs/package.json:42` `clsx`、`:49` `tailwind-merge`（源码 0 引用）；`apps/docs/components.json` 的 `aliases.utils: "@/lib/utils"` / `hooks: "@/hooks"`，磁盘上 `apps/docs/lib`、`apps/docs/hooks` 均不存在 | 移除两个死依赖（会持续触发 Dependabot PR）；`components.json` 的 `utils` / `hooks` 别名改为实际路径或删掉（本站已完全不用 shadcn 生成流程） |
| L-8 | `.gitignore` 无 `.env*`；`.freebuff/` 仅本地 exclude；`.screenshots/` 完全未忽略 | `.gitignore` 全文 17 行无 `.env`；`apps/docs/.env.example` **已入库**（`git ls-files` 命中），`constants/site.ts:6,29,30` 读 `NEXT_PUBLIC_SITE_URL` / `NEXT_PUBLIC_ICP` / `NEXT_PUBLIC_POLICE`；`git check-ignore -v .freebuff` → `.git/info/exclude:8`；`.screenshots` 未命中任何忽略规则（当前为空目录所以 status 干净） | `.gitignore` 补 `.env`、`.env*.local`（保留 `!.env.example`）、`.freebuff/`、`.screenshots/`。`git check-ignore -v apps/docs/.env.local .freebuff .screenshots` 全部应命中 `.gitignore` |
| L-9 | 根 `tsc --noEmit` 不覆盖任何工程配置文件；`eslint.config.js` 的 `@ts-check` 是死注释 | `tsconfig.json:21` `"include": ["packages/*/src"]`；根 `package.json` devDeps **无 `@types/node`**（当前靠「不检查」规避） | 新增 `tsconfig.node.json`（`include: ["tsup.config.ts","vitest.config.ts","vitest.setup.ts"]` + `types: ["node"]`）并让 `typecheck` 串跑两个 project；根补 `@types/node`（与 docs / playgrounds 的 `^26` 对齐）。`tsup.config.ts` 的 entry / `dts.resolve` / `external` 是发布产物的直接决定因素（见 M-7 / M-8），却无类型保护 |
| L-10 | 根 eslint 不覆盖 `.vue`，且末尾 rules 块无 `files` 限定 | `eslint.config.js:7-16` ignores + `:35-43`（最后一个 `{ rules: {...} }` 无 `files`，会套用到所有被 lint 的文件含 `.mjs`）；无 `vue-eslint-parser` / `eslint-plugin-vue` | 给最后的 rules 块加 `files: ['**/*.ts','**/*.tsx','**/*.mts']`；`.vue` 要么引入 vue parser，要么显式 ignore 并注明「由 `vue-tsc` 覆盖」。`pnpm exec eslint . --print-config playgrounds/vue/src/App.vue` 确认当前是否被纳入 |
| L-11 | 三个内置 HTTP server 的路径校验用 `startsWith(ROOT)`，可被同级兄弟目录绕过 | `scripts/verify-engine.mjs:68-69`、`scripts/verify-firefox-video.mjs:56-57`、`scripts/jitter-lab/run.mjs:59-61`（`ROOT` 无尾分隔符，`/../<ROOT名>-evil/x` 归一化后仍 `startsWith` 为 true） | 改用 `const rel = relative(ROOT, filePath); if (rel.startsWith('..') \|\| isAbsolute(rel)) 403`。纯路径逻辑，构造请求即可验证 |
| L-12 | `cdp-lib.mjs` 的 `send` 无超时、无 `onclose`；`connectPage` 无重试（与 `cdp-measure.mjs` 的私有重试版不一致） | `scripts/cdp-lib.mjs:26-43`（`pending` 里的 resolver 永不 reject）；`:14-18`（无重试）vs `scripts/cdp-measure.mjs:21-55`（30×500ms 重试） | `ws.onclose` 里 reject 所有 pending；`send` 加默认超时（`Promise.race` + `setTimeout`，拒绝时带 method 名）；重试逻辑统一进 `cdp-lib.mjs`。跑 `cdp-measure` 期间 `taskkill /F /IM chrome.exe`，脚本应报错退出而非挂住 |

---

## 6. 建议级（10 项）

| # | 建议 | 证据 / 依据 |
|---|---|---|
| A-1 | `docs/README.zh-CN.md:171` 的零参函数签名改为带参数 | `:171`「`supportsViewTransition()` / `prefersReducedMotion()` / `shouldSkipTransition()`」——实际都是带 `doc` / `win` 参数的函数，零参写法会误导调用方 |
| A-2 | EN / zh README 的不对称项对齐 | 逐项核对差异：`cellShape` 默认值描述、`blurAmount` 合法性说明、`ThemeAnimationDirection` 是否提及、安装命令（npm vs pnpm）、Node 版本要求、core 导出清单完整度。`AGENTS.md` 已规定「改行为时两份都要改」，但存量差异未清 |
| A-3 | `AGENTS.md:14-15` 与自身 §46-53 矛盾 | `:14-15`「push main 由腾讯云 EdgeOne 自动构建发布」，但 `:46-53` 详细说明「生产环境关联专用分支 `docs-release`，由 `deploy-docs.yml` 强推，EdgeOne 只在那时构建」。建议把 :14-15 改为「push main 命中 docs / packages 路径时由 `deploy-docs.yml` 强推 `docs-release` 触发 EdgeOne 构建」 |
| A-4 | `CONTRIBUTING.md:23` 的 "exactly what CI runs" 措辞 | CI 实际不跑 `verify:package` / `apps/docs lint` / `apps/docs build`（见 M-5），措辞会让人以为本地跑完就等于 CI 绿 |
| A-5 | `docs/reverse-option-design.md` §2 的死引用与 §5 的非导出名 | §2 引用 `orchestrate.ts:170`（行号已漂移）；§5 列出 `buildHoleAnimationCSS`——该函数在 `packages/core/src/styles.ts` 中存在但**未从 index 导出**，读者按文档 import 会失败 |
| A-6 | `pnpm-workspace.yaml` 的 `overrides` 上游是否已放开范围 | 当前 `minimatch@10: ^11.0.1` / `glob@13: ^14.0.2` 已核实生效（lockfile 中只有 `minimatch@11.0.9` / `glob@14.0.6`，无 10.x / 13.x 残留）。建议定期查上游 `@eslint/config-array` / `js-beautify` 是否已改依赖范围，以便移除 override |
| A-7 | `playgrounds/{react,vue}` 的 `build` script 缺 `pnpm -w run build` | `playgrounds/react/package.json:7-10`、`playgrounds/vue/package.json:6-10`（`dev` / `preview` 都有，只有 `build` 没有）。干净克隆下 `pnpm -C playgrounds/react build` 会因 `dist/` 缺失失败 |
| A-8 | `playgrounds/next/tsconfig.json` 的 `paths` 指向不存在的 `src/` | `playgrounds/next/tsconfig.json:25-29` `"@/*": ["./src/*"]`，实际文件都在 `app/`；全项目无 `@/` 引用。删除或改为 `["./*"]`（与 `apps/docs` 对齐） |
| A-9 | `apps/docs` 的 `preview: "npx serve@latest out"` 未固定版本 | `apps/docs/package.json:34`——每次联网拉 latest。改为 devDependency + 固定版本，或 `pnpm dlx serve@14 out` |
| A-10 | `.gitattributes` 补常见二进制后缀 | `.gitattributes:6-9` 只锁 `png/jpg/mp4/woff2`——当前仓库二进制恰好只有这四类（13 png / 1 jpg / 1 mp4 / 1 woff2），**无遗漏**；但缺 `*.ico` / `*.webp` / `*.gif` / `*.woff` / `*.ttf` 的前瞻条目 |

---

## 7. 已解决问题（无需再动）

| 项 | 证据 |
|---|---|
| **CodeQL 5 条告警全部处置完毕** | `state: configured`，4 语言（actions / javascript / javascript-typescript / typescript），weekly。#1 `actions/missing-workflow-permissions`（ci.yml）= fixed；#5 `js/bad-tag-filter` high（`apps/docs/components/code-block.tsx:65`，现为 `/<script[\s\S]*?<\/script[^>]*>/i`）= fixed 2026-11-23；#2/#3/#4 `js/bad-code-sanitization`（`scripts/jitter-lab/run.mjs:484/516`）= dismissed "false positive" by baiwumm 2026-11-23。与 `docs/requirements.md` §10 v1.25 第 1 条一致 |
| **门禁四件套 + 文档站 / playground typecheck + 文档站 biome 全绿** | 见 §1 |
| **仓库状态同步** | 工作树干净；`HEAD == origin/main == 9d4205a`；最新 tag `v0.7.0` 与 `package.json` version 一致；`.changeset/` 仅 `README.md` + `config.json`（发版门禁可通过） |
| **lockfile 与全部 `package.json` 逐字同步** | 逐个核对根 / `apps/docs` / `packages/*` / `playgrounds/*` 的 importer specifier；`lockfileVersion: '9.0'`；**无任何 git / tarball / file: 依赖** |
| **`overrides` 与 `allowBuilds` 已核实生效** | `node_modules/.modules.yaml:2614-2617` 的 `allowBuilds: {esbuild, sharp}` 与 workspace 一致，`pendingBuilds: []`；lockfile 中只有 `minimatch@11.0.9` / `glob@14.0.6` |
| **发布产物与 `exports` 一一对应** | `dist/{index,react,vue,nuxt}` 的 `.mjs` + `.d.ts` + `.map` 齐备；`dist/*.mjs` 与 `dist/*.d.ts` **零内部包引用**（`dts.resolve` + `noExternal` 生效）；`dist/react.mjs:1` 保留 `"use client";`（`treeshake: false` 达到目的）；`dist` 时间戳（2026-11-24 13:43）晚于全部源码，**不是过期产物** |
| **文档站与库实现的 API 逐字一致（零脱节）** | 15 个 `ThemeAnimationType` 键、4 个 `ThemeAnimationDirection` 键、14 个 option 名、`'square' \| 'dot'` 字面量、hook 名、返回值名（React `ref` / Vue `triggerRef`）、Nuxt 模块名与 `configKey`——在 docs + 4 个 playground 共 5 个消费方逐字核对全部对齐 |
| **「15 种 / 11 种 reverse」计数在 8 处硬编码位置全部正确** | `constants/site.ts:18` / `hero.tsx:15-16` / `features.tsx:23,25` / `gallery.tsx:374-375` / 4 个 playground；交叉验证 `masks.ts` 中存在 reverse spec 的类型正好 11 个，STAR / BLINDS / SCAN / QR_GRID 正确地不给 reverse 选择器 |
| **主题切换链路无 XSS 面、无 FOUC、无水合不匹配** | `theme-provider.tsx` 零 localStorage / 零 DOM 注入；库自身路径严格白名单（`uncontrolled.ts:19`）；`mounted` 守卫消除 `resolvedTheme` 服务端 `undefined` 的水合差异；实测 `out/index.html` 存在 next-themes 注入脚本（`classList.add` / `colorScheme` / `"theme"` 命中）；`attribute="class"` + `darkClassName: 'dark'` + `waitForThemeSync` 三者一致 |
| **视频加载策略正确（实测）** | `IntersectionObserver threshold 0.5` + 无 `autoPlay` + `preload="none"` + 有 poster；**实测 `out/index.html` 无 `<video>` 标签**，8.8MB 成片不进首屏；poster 被 Next 自动 preload；`aspect-video` 固定比例无 CLS |
| **`biome.json` 未整体放宽** | `linter.rules.preset: "recommended"` 经 Biome 2.6.8 schema 核验合法；仅 `noExplicitAny` 降 warn + 一条 `globals.css` 的 `noImportantStyles` override（与 `globals.css:246-248` 的刻意注释自洽）；`vcs.useIgnoreFile: true` + `root: "../.."` 正确复用根 `.gitignore` |
| **`next.config.ts` 无静态导出下的无效配置** | 未配置 `trailingSlash` / `basePath` / `headers` / `redirects` / `rewrites`——这些在 `output: 'export'` 下会报错或静默失效，**缺失是正确做法** |
| **playgrounds 的 Nuxt 接入无 srcDir 误判风险** | `@nuxt/schema@4.6.4` 的 `srcDir.$resolve` 会回查根 `app.vue`（`playgrounds/nuxt/app.vue` 存在）→ `srcDir = rootDir`；且空 `app/` 目录未被 git 跟踪 |
| **`scripts/` 无 shell 注入面** | 全仓仅 3 处子进程调用，全部无注入面：`verify-package.mjs:33-35` 的 `execSync('npm pack --dry-run --json')` 是固定字面量；`verify-firefox-video.mjs:105` 的 `execFileSync(ffmpeg, [数组])` 无 shell；`run.mjs:112` 的 `spawn(findChrome(), args)` 数组参数、无 `shell: true` |
| **AGENTS.md 的四条引擎矩阵约定经代码逐条核实属实** | 「verify-engine 启动即清空共享 `scripts/.verify-engine-out`」（`verify-engine.mjs:134` 的 `rm` + firefox 侧 `mkdir(recursive)` 补偿）；「`FF_WORK_DIR` 必须绝对路径」（`verify-firefox-video.mjs:105` 的 `execFileSync(..., { cwd: work })` 二次解析根因）；「`PW_DIR` 按 `<PW_DIR>/node_modules/playwright` 导入」（两脚本均用 `pathToFileURL`）；「Git Bash 下要 `MSYS2_ARG_CONV_EXCL='*'`」（`run.mjs:288-290` 的失败提示明确写了） |

### 刻意保留项（**不要**当作缺陷修）

- **`docs/reverse-option-design.md:170`「门面截图 `assets/screen.jpg` … 必须重拍」**：
  `docs/requirements.md:414` 明确记录为刻意不改写——「**不改写的两处**：本文件 v1.7 第 5 条、
  `docs/reverse-option-design.md` §7 的『门面截图…必须重拍』——分别是历史修订记录与 PR4 迁移面记录，
  按归档规则保留原文」。任何未来审计都不应再报这条。
- **提交 `9634b7d`「docs(requirements): 页脚校准——npm latest 0.7.0」**：`git show --stat` 证明它只改了
  `docs/requirements.md`（+3 −2），未触碰 `footer.tsx`；文档站全站（含 `out/index.html`）除 FAQ 文本里的
  `0.2.0` / `0.5.0` 外**没有任何版本号展示**。提交名里的「页脚」指 requirements 文档的「当前状态」
  段落，不是站点页脚——不存在版本号过期问题。

---

## 8. 未解决问题

### 8.1 仓库端扫描 / CI 报告

| 项 | 状态 | 说明 |
|---|---|---|
| Dependabot 10 条 open 告警（8 high） | ❌ 未解决 | 全为 `tar@7.5.22`；PR #22 只修 1 条，另 9 条需 tar@8.0.0（`@mapbox/node-pre-gyp@2.0.3` 的 `"tar": "^7.4.0"` 挡住，需 pnpm override）。详见 S-6 |
| 8 次「Dependabot Updates」运行失败 | ❌ 未解决 | 2026-12-03 ~ 12-04，错误均为 `pull_request_exists_for_security_update`（PR #22 已存在）。合并 #22 即可停止 |
| Open PR #21（npm-minor-patch 组 12 项） | ⏳ 待合 | MERGEABLE |
| Open PR #22（tar 7.5.24） | ⏳ 待合 | MERGEABLE，CI 双矩阵绿 / CodeQL NEUTRAL / GitGuardian SUCCESS |
| CodeQL | ✅ 全部处置 | 5/5，0 open |
| Secret scanning + push protection | ✅ 已启用，无告警 | |
| Open issues | ✅ 0 | |

### 8.2 `docs/next-steps.md` 的开着的待办

- **P2-2 LOGO_MASK 启动期**：需先产出 `docs/logo-mask-design.md` 消毒规则设计稿（白名单只收 `<path d>` /
  `<polygon points>` / `viewBox`，内切半径取 `getBBox` 实测），讨论过再立项。本项不排代码，属解冻项。
  **未开始**。
- **系统缩放 125% / 150% 真机肉眼观感**：等使用者反馈。**注意**：其规定的排查命令
  （`docs/next-steps.md:25`）因 S-5 的 `--direction` 语义冲突当前**必然崩溃**，该待办实际上无法按文档执行。
- **Safari / iOS 真机**：已覆盖 Playwright WebKit（webkit-2359，逐类型 15/15 + CIRCLE 收起洞半径逐帧
  插值），未覆盖设备端合成器与触控路径。等使用者反馈。

### 8.3 本次审计未能验证的项（明确标注，不猜测）

| 项 | 原因 |
|---|---|
| `pnpm build` / `pnpm verify:package` 的实际结果 | 只读约束未执行。`dist/` 是 2026-11-24 的历史产物，本次对它的分析不能证明当前源码能重建出等价产物 |
| `playgrounds/nuxt typecheck` | 其 script 内含 `pnpm -w run build && nuxt prepare`，**必然写盘**，未执行 |
| `pnpm test:acceptance` 7 个 CDP 脚本的实机结果 | 需本机 Chrome + 3 个 playground 服务（5222 / 5224 / 3000），未执行 |
| 引擎矩阵（WebKit / Blink / Firefox 实机取证） | 需仓库外 playwright@1.63 + 浏览器本体，未执行 |
| Nuxt 自动导入对 minified 别名与 `export declare const` 的实际处理 | 文件层面的泄漏与不一致是确证事实（134 导出 vs 6 值、TS2484 已实测），但「会不会炸用户项目」取决于 unimport 实现 |
| `@nuxt/schema` 在 pnpm + Nuxt 消费者项目中的可解析性 | 需外部最小工程实测 |
| tar 8.x 与 `@mapbox/node-pre-gyp@2.0.3` 的 API 兼容性 | 需在分支上 `pnpm install` + 四件套实测 |
| 1.77MB 字体的实际 FOUT / LCP 数值 | 需浏览器 + DevTools / Lighthouse。已确认的只有「无 preload 标签」这一静态事实 |
| `trustPolicy` / `minimumReleaseAge` 的父设置是否存在于全局 pnpm 配置 | 仓库无 `.npmrc`、`pnpm-workspace.yaml` 也无这两个键，需在 CI 与维护者机器上 `pnpm config get` |
| Dependabot 是否覆盖 pnpm workspace 子包 | `.github/dependabot.yml` 只有 `directory: "/"` 的 npm entry；是否读 `pnpm-workspace.yaml` 需联网查文档或看 PR 历史 |
| FAQ 中「Chrome/Edge 111+、Safari 18+、Firefox 144+」的浏览器支持声明 | 属外部事实，仓库内无源码可证（库的 `supportsViewTransition` 只做特性探测、不硬编码版本） |
| `hero.tsx:18` / `features.tsx:64` 的「95% 框架无关」 | 仓库内无可核对口径（无 LOC 快照、无统计脚本）——已列为建议而非错误 |

---

## 9. 整体风险结论

### 9.1 风险画像

**这是一个成熟度明显高于平均水平、但「门面与产物边界」存在系统性欠账的仓库。**

核心库（`packages/core`）的代码质量、注释密度与测试覆盖是本次审计最扎实的部分：308 个测试全绿，
硬约束（末帧完全覆盖）用像素取证而非肉眼截图判定，引擎矩阵的四条约定经代码逐条核实全部属实，
`scripts/` 的 shell 注入面为零、退出码语义除一处外全部正确。文档站与库实现的 API 逐字核对
（15 类型键 / 4 方向键 / 14 option 名 / hook 与返回值名 / Nuxt configKey）在 5 个消费方全部对齐——
这是最容易脱节的地方，结果是干净的。

**风险集中在三条边界上：**

1. **发布产物的边界**（S-1 / M-7 / M-8 / M-9）：`copy-nuxt-runtime.mjs` 用行级正则处理 rollup 输出的
   d.ts，漏掉 `export type {`，导致已发布的 `0.7.0` 里带着一个 TS2484 与 10 个 minified 别名；
   `@nuxt/schema` 是类型入口的硬依赖却未声明为 peer；`exports` 缺 `default` 条件让 CJS / node10 解析
   整条链失败——而 `verify-package.mjs` 只查「文件存在 + 不越界」，三处都拦不住。
   **这四项是唯一会直接影响 npm 消费者的**，建议优先处理。

2. **验收工具链的可信度**（S-5 / M-6）：`pnpm test:acceptance` 的「7 项全绿」有三重折扣——
   `cdp-measure` 无断言恒 exit 0、`cdp-nuxt93` 的组二从未被自动覆盖（且头部环境变量名是错的）、
   跨脚本 CDP 仿真状态未还原。更关键的是 S-5：jitter-lab 作为硬约束 #2 唯一的像素取证实验台，
   其 `--direction` flag 语义冲突让**仓库内全部 3 处文档用法必然崩溃**，包括 `docs/next-steps.md` 里
   那个待排查项的规定命令。**这意味着「末帧必须完全覆盖」这条硬约束的验证能力目前是打折的。**

3. **文档作为契约的边界**（S-2 / S-3 / S-4 / M-10）：`finished` 的 reject 语义被四处文档承诺为
   「不会 reject」（实现与测试都证明会）；中文 README 教用户从主入口 import 一个不存在的导出；
   文档站的 Vue / Nuxt 快速开始样例 `triggerRef = el` 写错、用户复制即失败；roadmap 存档文档内部
   自相矛盾（reverse 从 5 个扩到 11 个没同步）。**这四项的共同点是「不需要任何触发条件，读者已经会
   遇到」**——它们不体现在任何 CI 红灯上。

### 9.2 建议的处理顺序

| 优先级 | 项 | 理由 | 成本 |
|---|---|---|---|
| **P0** | S-1 + M-9 + L-3（一起做） | 已发布产物缺陷；改 `copy-nuxt-runtime.mjs` 为白名单导出可同时解决重复导出、别名泄漏、134 vs 6 不一致；补 `verify-package.mjs` 断言防回归 | 中（需 `pnpm build` 验证） |
| **P0** | S-2 / S-3 / S-4 | 纯文档 / 样例改动，零行为变更，用户立即受益 | 低 |
| **P0** | S-5 | 恢复硬约束 #2 的验证能力；拆 flag 或加白名单 | 低 |
| **P1** | S-6（先合 PR #22，再评估 tar 8 override） | 消 1 条告警 + 停止 8 次失败运行；override 需实测 node-pre-gyp 兼容性 | 低 / 中 |
| **P1** | M-5（CI 补 `verify:package` + `apps/docs lint` + `apps/docs build`） | 堵住三处盲区；`ci.yml:54-55` 已记录过同类盲区导致两起事故 | 低 |
| **P1** | M-1 / M-2 / M-3 / M-4 | core 的错误处理、输入校验、同步协议、观察器生命周期 | 中 |
| **P2** | M-6（CDP 假绿三处） | 恢复 `test:acceptance` 的结论可信度 | 中（需实机） |
| **P2** | M-7 / M-8 | 消费者解析兼容性 | 低 |
| **P2** | M-10 / M-11 / M-12 / M-13 / M-14 | 文档一致性、文档站类型门禁、性能、无障碍 | 低 ~ 中 |
| **P3** | M-15 + L 级 + A 级 | 配置清理与一致性维护 | 低 |

### 9.3 一句话结论

**仓库功能行为健康、门禁全绿、无阻断级问题，可以继续正常发版**；但已发布的 `0.7.0` 带着一个 Nuxt
类型声明缺陷（S-1）、三处会误导用户的文档 / 样例错误（S-2 / S-3 / S-4），且硬约束 #2 的像素取证
工具链当前无法按自己的文档运行（S-5）——这四项建议在下一次发版前处理完，其中前三项是零行为变更的
纯文档 / 产物修复。

---

## 10. 复现与复查

- **门禁复跑**：`pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm -C apps/docs typecheck` /
  `pnpm -C apps/docs lint` / `pnpm -C playgrounds/{react,vue,next} typecheck`（全部只读）
- **S-1 复现**（只读）：
  `./node_modules/.bin/tsc --noEmit --target es2020 --moduleResolution bundler --module esnext --strict dist/nuxt-runtime/composables/index.d.ts`
  → 两条 TS2484。**注意不要加 `--skipLibCheck`**（会完全跳过 `.d.ts` 自身检查）
- **仓库端扫描**：
  - `gh api repos/baiwumm/theme-switch-animation/code-scanning/alerts` → 5 条全非 open
  - `gh api repos/baiwumm/theme-switch-animation/dependabot/alerts` → 10 条 open
  - `gh pr list` → #21 / #22
- **后续动作**：按 [`docs/archive/audit-remediation-plan.md`](./audit-remediation-plan.md) 逐项执行；
  本报告是一次性事实记录，**不随后续修复改写**（修复进度记在计划文档里）。
