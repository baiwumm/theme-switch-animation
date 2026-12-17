# Svelte 接入评估与立项建议

> 评估日期：2026-12-17 · 状态：**已立项，实现完成待合并发版**（2026-12-17 需求方拍板，分支 `feat/svelte-adapter` 实施）。
> 决策：D1 = A（store + action 纯 ESM）；D2 = `svelte >=4`；D3 = 懒读 options + 兼容 `Readable<boolean>`；
> D4 = 配 playground + CDP 连点脚本。
> 依据：只读调研仓库现状 + Svelte 5 官方文档与包源码（版本与链接见 §8）。
> 立项后本文档转为活文档，随决策结论与实现偏差更新；需求规格与决策日志按仓库约定落入
> `requirements.md`（§4 / §5 / §6 / §9 / §10；§8 按 2026-09-24 注保持规划原貌，不再更新）。
> **生命周期（2026-12-17 需求方定）**：本文档是评估期临时文档——Svelte 接入**验收通过并发版后删除本文档**，
> 评估结论、决策与验收结果迁入 `requirements.md` §10（全仓唯一决策日志），并同步 `AGENTS.md` 的 docs 清单
> （五 → 四）。

## 1. 结论

**可以接入，成本不高。**

- 技术可行性与 Vue 适配层同级：core 框架无关（约 95% 代码），Svelte 适配层预计 ~150 行
  （对照 `packages/vue/src/index.ts` 172 行 / 7.5 KB、`packages/react/src/index.ts` 168 行 / 7.1 KB）。
- 完整达到仓库现行质量标准（适配层 + 单测 + 构建/发布 + 文档 + playground + 实机验收）约 **2.5–4 人日**；
  最小可用（适配层 + 构建 + 文档）约 **1–1.5 人日**。
- `packages/core/**` 零改动；现有 react / vue / nuxt 入口、引擎矩阵脚本、发版 workflow 均不动。
- 推荐路线：**store + action 的纯 ESM 适配层，不发布 runes 源码**；peer `svelte >=4`
  （覆盖 Svelte 4 / 5 与 SvelteKit）。
- 立项前置决策 2 个（§6）：**D1 路线**（store + action vs runes 源码）、**D2 peer 范围**（`>=4` vs 仅 5）。

## 2. 为什么成本低（代码依据）

### 2.1 core 完全复用

`packages/core/src/index.ts` 暴露的全部能力与框架无关，Svelte 适配层直接复用：

- `orchestrate.ts`：`runThemeTransition`（`startViewTransition` 编排 + 降级 + 样式清理 + `SKIP_TRANSITION`）
- `controlled-sync.ts`：`waitForThemeSync`（受控模式 300ms 同步协议）
- `uncontrolled.ts`：`syncThemeOnMount` / `observeThemeClass` / `applyThemeClass` / `writeStoredTheme`
- `masks.ts` / `styles.ts` / `types.ts`：15 种动画、11 类 `reverse`、参数校验与样式注入

### 2.2 适配层只做四件事（对照 React / Vue）

| 关注点 | React（`packages/react/src/index.ts`） | Vue（`packages/vue/src/index.ts`） | Svelte（拟） |
| --- | --- | --- | --- |
| 状态容器 | `useState` / `useRef` | `ref` / `computed` / `shallowRef` | `writable` / `readable` + `get`（`svelte/store`） |
| 生命周期 | `useEffect` | `onMounted` / `onUnmounted` + `watch` | `onMount` 返回值做清理（服务端 no-op） |
| 转场回调内等 DOM 更新 | `flushSync()` | `await nextTick()` | `await tick()` |
| 触发元素绑定 | `ref` | `triggerRef` | `use:trigger`（action） |

模式判定（`resolveMode`）、受控协议、降级、多实例 / 跨标签页同步与 React / Vue 版完全同构，只是
换成 Svelte 的状态容器与生命周期原语。

### 2.3 构建与门禁基本自动覆盖

- `tsup.config.ts`：`candidateEntries` 加 `svelte: 'packages/svelte/src/index.ts'`；`external` 加 svelte
  （esbuild 的 `external` 对子路径 `svelte/store` 的匹配要留意，建议 `/^svelte(\/|$)/` 或同时列出）；
  `dts.resolve` 已负责内联 workspace 类型。
- 根 `package.json`：`exports` 加 `./svelte`（`types` / `import` / `default`）；`peerDependencies` +
  `peerDependenciesMeta` 加 optional `svelte`；`devDependencies` 加对齐版本 `svelte`（仓库惯例：
  optional peer 由对齐 devDep 显式管理，见 `pnpm-workspace.yaml` 注释）。
- `scripts/verify-package.mjs`：必备文件清单从 `pkg.exports` 自动推导，**逻辑无需改动**；仅结尾日志
  「四子路径」文案改「五子路径」。
- `eslint.config.js`（覆盖 `packages/`）、`tsconfig.json`（`include: ["packages/*/src"]`）、
  `vitest.config.ts`（`include: ['packages/*/src/**/*.test.{ts,tsx}']`）的 glob 自动覆盖新包。
- **不需要 SvelteKit 专用子路径**：SvelteKit 没有 Nuxt 那套模块 / 自动导入体系，直接
  `import ... from 'theme-switch-animation/svelte'` 即可——对比 `/nuxt` 的 `addImportsDir`、类型模板、
  `postbuild` 复制 runtime 等特例，Svelte 侧一个都没有。
- **SSR 同构**：渲染阶段不碰 DOM；`onMount` 在 Svelte 服务端构建里是 no-op（见 §3 事实核对），
  SvelteKit SSR / prerender 安全，与 Vue composable 一致。

## 3. 推荐技术路线：store + action 的纯 ESM 适配层

| 维度 | A. store + action 纯 ESM（推荐） | B. 发布 runes `.svelte.js` / `.svelte.ts` |
| --- | --- | --- |
| 发布产物 | `dist/svelte.mjs` + `dist/svelte.d.ts`，走现有 tsup 管线 | runes 必须由 Svelte 编译器处理，tsup / esbuild 不识别；需原样发布 `.svelte.ts` 或改用 `svelte-package` |
| 消费方要求 | 无额外要求；Svelte 4 / 5 通用 | 必须 Svelte 5，且依赖消费方构建链编译依赖模块 |
| exports 条件 | `types` / `import` / `default` | 需要 `svelte` 条件；`verify-package` 与 dts 内联模型要改 |
| API 观感 | `$isDark` store 自动订阅；`use:trigger`（Svelte 5.29+ 推荐 `{@attach}`，同一函数形状可兼容） | 最贴近 Svelte 5 原生（`$state` / `$derived`） |
| 成本 | 低 | 中高（构建链改造 + 限定 5 + 测试 / 文档 / 发布校验全要适配） |

**结论：选 A。** 若将来一定要 runes 原生体验，可增量补 runes 子入口，不影响 A 的既有形态。

### 3.1 事实核对（2026-12-17 查 Svelte 官方文档与包源码）

- 当前 `svelte` 最新 **5.61.1**，`engines.node >= 18`。
- **store 仍正式支持**：官方 Stores 文档明说 runes 时代 store 的使用场景减少，但仍支持；`$store`
  自动订阅在 runes 模式与 legacy 模式都可用（`svelte/store` 同时提供 client / server 构建）。
- **纯 store 库不需要 `svelte` export 条件**：SvelteKit 打包文档明确写「不导出 Svelte 组件、可跨非
  Svelte 项目使用的库（例如 Svelte store 库）可用 `default` 条件替代 `svelte` 条件」；
  `svelte-package` 对非 Svelte / TS 文件原样复制——即 `.svelte.js` 里的 runes 由消费方编译器处理，
  这正是路线 B 的额外成本来源。
- **`tick()`**：Svelte 5 客户端正常模式实现为 `await Promise.resolve(); flushSync()`（源码
  `src/internal/client/runtime.js`）；服务端入口导出 `async function tick() {}`（no-op）；Svelte 4 同样导出
  `tick`。Svelte 5 实验性 async 模式（`async_mode_flag`）下 `tick()` 走 rAF / setTimeout 竞速，见 §5 风险 2。
- **`flushSync()`** 是 Svelte 5 新增（服务端为 noop）；Svelte 4 无此导出——兼容 4 / 5 的静态 import
  不能依赖它，转场等待只能用 `tick`；仅支持 5 时才可直接用 `flushSync`。
- **`onMount`** 在服务端入口是 noop；`onDestroy` 服务端会访问 `ssr_context`，因此适配层用
  `onMount(() => { ...; return cleanup })` 的清理返回值更稳，不必引 `onDestroy`。
- **`use:` action** 在 Svelte 5 仍支持（5.29+ 推荐 attachments，但不废弃 actions）；实现用返回
  `{ destroy }` 的经典 action 形态，Svelte 4 / 5 通用（attachment 的清理函数形态 Svelte 4 不支持）。

## 4. 建议 API 形态

```svelte
<script lang="ts">
  import { createThemeAnimation, ThemeAnimationType } from 'theme-switch-animation/svelte'

  const { trigger, toggleTheme, isDark, finished } = createThemeAnimation({
    animationType: ThemeAnimationType.CIRCLE,
    duration: 750,
    reverse: 'auto',
  })
</script>

<button use:trigger onclick={toggleTheme}>{$isDark ? '🌙' : '☀️'}</button>
```

- 返回值：`trigger`（action，挂到触发元素；`CIRCLE` 等以它为中心）、`toggleTheme()`、
  `isDark`（`Readable<boolean>` store，模板里 `$isDark`）、`finished`（`Readable<Promise<void>>` store，
  每次切换更新为最新一轮 Promise）。
- Svelte 4 写法：`on:click={toggleTheme}`；Svelte 5 写法：`onclick={toggleTheme}`。
- **受控模式 options 读取**：适配层保留 options 引用并在每次 `toggleTheme` 时读取（不 setup 期快照）——
  getter 对象（`get isDark() { return dark }`）、可变 options 对象、Svelte 5 `$props()` / `$state`
  对象都能拿到最新值；普通对象字面量是快照（与 Vue 版普通对象字面量的注意点同构，需在文档写明）。
- 受控模式下返回的 `isDark` 如何跟随外部状态是唯一需要定的小设计点（§6 D3）。

## 5. 成本拆解

| 工作项 | 内容 | 估算 |
| --- | --- | --- |
| 适配层 | `packages/svelte/src/index.ts`（~150 行）+ `packages/svelte/package.json` | 0.5–1 天 |
| 构建 / 发布 | `tsup.config.ts` entry + external；根 `package.json` exports / peer / peerMeta / keywords / description / devDeps；`verify-package.mjs` 文案；锁文件更新 | 0.5 天 |
| 单测 | `packages/svelte/src/createThemeAnimation.test.ts`（平移 Vue 版 15 个用例）+ `ssr.test.ts`；根 devDeps 加 `svelte` / `@sveltejs/vite-plugin-svelte` / `@testing-library/svelte`；`vitest.config.ts` 加 Svelte 插件（或独立 vitest project 隔离） | 0.5–1 天 |
| Playground + 实机 | `playgrounds/svelte`（Vite + Svelte 5，规模同 `playgrounds/vue` 约 500 行）；`svelte-check` typecheck；CI「Typecheck docs & playgrounds」加一行；可选 `scripts/cdp-svelte-rapid.mjs`（仿 `cdp-vue-rapid.mjs`：3 秒 10 连击 + CPU 4x）并接入 `test:acceptance` | 0.5–1 天 |
| 文档 / 门面 | `README.md`、`docs/README.zh-CN.md`、`apps/docs`（quick-start 第 4 个 tab + `framework-icons.tsx` + hero / features / faq + `constants/site.ts`）、`AGENTS.md`、`package.json` description / keywords、`requirements.md` §4 / §5 / §6 / §9 / §10 | 0.5 天 |
| **合计** | 完整达标 **2.5–4 人日**；最小可用（适配层 + 构建 + 文档）**1–1.5 人日** | |

### 风险与注意点（都不高）

1. **受控模式 options 响应式**：Svelte 没有 React「每次渲染新 options 对象」，也没有 Vue 的 reactive
   proxy 自动追踪。靠「按引用保留 options + 切换时读取」可覆盖 getter / 可变对象 / `$props()` 对象；
   返回的 `isDark` 在受控模式下若要跟随外部状态，见 §6 D3。约半天设计 + 少量代码。
2. **`tick()` 与 View Transition 截图时序需实机验证**：Vue 当年为 `await nextTick()` 设了硬性连点验收
   （§9-1）。Svelte 5 正常模式 `tick()` 末尾即 `flushSync()`，理论上成立；但实验性 async 模式下
   `tick()` 走 rAF / setTimeout，与转场截图时序有潜在交互。兜底：仅 Svelte 5 时改 `flushSync()`；
   Svelte 4 无 `flushSync`，只能 `tick`。实机连点验收不能省。
3. **store API 在 Svelte 5 的观感**：官方支持但文档明说 runes 时代使用场景减少；属观感取舍非技术风险，
   后续可增量补 runes 入口。
4. **SSR / hydration**：初始 `false` → `onMount` 恢复 localStorage 可能有一次文案闪动，与 Vue 版既有
   行为一致，不是 Svelte 新增缺陷。
5. **根 vitest 引入 Svelte 插件**：用 `svelte({ include: ... })` 限定范围或独立 project 隔离，避免影响
   其它包的 node 环境测试；成本可控。
6. **生态兼容**：core 的 `waitForThemeSync` 监听 `class` + `data-theme` / `data-color-mode` / `data-mode`，
   与写 `<html>` 暗色 class 的 Svelte 主题库（如 mode-watcher）兼容。

## 6. 待拍板决策

| # | 决策 | 选项 | 结论（2026-12-17 拍板） |
| --- | --- | --- | --- |
| D1 | 适配层路线（必答） | A. store + action 纯 ESM；B. 发布 runes `.svelte.ts` | **A**（§3） |
| D2 | peer 范围（必答） | `svelte >=4`（4 / 5 通用，转场等待用 `tick`）；仅 `>=5`（可用 `flushSync`，少双语法说明） | **`>=4`**，文档以 Svelte 5 语法为主、注一句 Svelte 4 用 `on:click` |
| D3 | 受控模式 `isDark` 响应式（实现期可定） | A. 懒读 options + 文档约定「受控模式以外部状态为准」；B. 额外接受 `boolean \| Readable<boolean>` 并 derived 返回 | **A + B 兼容**：布尔按懒读 options（getter / `$props()` / 可变对象），额外接受 `Readable<boolean>` store（`$isDark` 自动跟随） |
| D4 | 是否配 playground + CDP 连点脚本（可选） | 配 / 不配 | **配**（对齐 Vue §9-1 的硬性验收） |

## 7. 立项方案

### 7.1 拍板后的文档落点

1. 需求方拍板 D1 / D2（可连同 D3 / D4）。
2. `docs/requirements.md`：
   - 顶部表「支持框架」加 Svelte 4+ / SvelteKit；§1 概述「跨框架」加 Svelte；
   - §4 包结构加 `packages/svelte/`、exports `./svelte`、peer 清单；
   - §5 增补 Svelte 返回值差异（`trigger` / `isDark` store / `finished` store）；
   - §6 增补 Svelte 接入示例（非受控 + 受控）；
   - §9 增补验收条款（见 7.3）；
   - §10 新增修订记录（v1.28：立项决策、路线选型、peer 范围与里程碑；§8 按 2026-09-24 注保持规划原貌，不再更新）。
3. 本文档状态改为「已立项」并记录决策结论；实现偏差继续回写本文档或 requirements §10。
4. `docs/next-steps.md` 的待拍板条目转为执行项。
5. 建聚合分支 + 单个 PR（仓库惯例：攒批省 `docs-release` 构建；发版 commit 同批并入，
   见 AGENTS.md「发布链路」）。
6. 验收发版后的收尾（需求方 2026-12-17 定的生命周期）：**删除本文档**，把评估结论、决策结论与验收结果
   记入 `requirements.md` §10；`AGENTS.md` 的 docs 清单改回四个；`docs/next-steps.md` 删掉本条。

### 7.2 里程碑（建议 4 个批次，可按需合并）

| 批次 | 内容 | 完成判据 |
| --- | --- | --- |
| M1 适配层 + 单测 | `packages/svelte/{package.json,src/index.ts,src/createThemeAnimation.test.ts,src/ssr.test.ts}`；`tsup.config.ts`、`vitest.config.ts`、根 devDeps | `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build` 全绿 |
| M2 发布面 | 根 `package.json` exports `./svelte` + optional peer + peerMeta + keywords / description；`verify-package.mjs` 文案；changeset（minor） | `pnpm verify:package` 通过（pack 清单含 `dist/svelte.mjs` + `dist/svelte.d.ts`，五子路径可解析） |
| M3 Playground + 实机 | `playgrounds/svelte`（Vite + Svelte 5，15 类型按钮）；scripts `dev/build/preview/typecheck`（`svelte-check`）；CI 加 `pnpm -C playgrounds/svelte typecheck`；可选 `scripts/cdp-svelte-rapid.mjs` + 根 `test:acceptance` 串联（端口约定如 5225） | 连点验收与引擎矩阵不受影响；实机通过 |
| M4 文档 / 门面 + 发版 | README 双语、apps/docs（quick-start 第 4 tab + icons + hero / features / faq / site.ts）、AGENTS.md；changeset version → 0.8.0；合并后打 `v0.8.0` tag；**发版验收通过后删除本文档，结论 / 决策 / 验收结果迁入 requirements §10** | 门禁四件套 + docs typecheck / lint / build + 五 playground typecheck 全绿；tag 触发 release 全绿；文档已按生命周期删除并归档结论 |

### 7.3 拟增验收标准（对齐 requirements §9）

- **Svelte 连点实测**（对齐 §9-1 口径）：playground 3 秒 10 连击 + CPU 4x 档，无状态不同步、无未捕获
  错误、最终 `<html>` class / 按钮文案 / localStorage 三者一致；失败按 §5 风险 2 兜底后复测。
- **SSR**（对齐 §9-5）：SvelteKit SSR（或 `svelte/server` render）无 hydration 报错、服务端无
  `document` / `localStorage` 访问。
- **单测**（对齐 §9-10）：平移 Vue 版 15 个用例（初始恢复 / 降级 / 转场时序 / 15 类型 keyframes / 连点 /
  可配置 / 多实例 / 受控 / 契约不完整告警 / `finished`）+ SSR 测试。
- **发布清单**（对齐 §9-11）：五子路径 exports 均可解析（`verify:package` 自动覆盖）。
- **门禁**：四件套 + docs typecheck / lint + 五个 playground typecheck（CI Node 22 / 24 双矩阵）。

### 7.4 涉及文件清单

- **新增**：`packages/svelte/package.json`、`packages/svelte/src/index.ts`、
  `packages/svelte/src/createThemeAnimation.test.ts`、`packages/svelte/src/ssr.test.ts`、
  `playgrounds/svelte/*`（`package.json` / `vite.config.ts` / `svelte.config.js` / `tsconfig.json` /
  `index.html` / `src/main.ts` / `src/App.svelte` / `src/ThemeButton.svelte` / `src/playground.css`）、
  `scripts/cdp-svelte-rapid.mjs`（可选）。
- **修改**：根 `package.json`、`tsup.config.ts`、`vitest.config.ts`、`pnpm-lock.yaml`、`README.md`、
  `docs/README.zh-CN.md`、`docs/requirements.md`、`docs/next-steps.md`、`AGENTS.md`、
  `apps/docs/components/landing/quick-start.tsx`、`apps/docs/components/ui/framework-icons.tsx`、
  `apps/docs/components/landing/{hero,features,faq}.tsx`、`apps/docs/constants/site.ts`、
  `.github/workflows/ci.yml`、根 `package.json` 的 `test:acceptance`（可选）。
- **不动**：`packages/core/**`、`packages/react/**`、`packages/vue/**`、`packages/nuxt/**`、
  `scripts/verify-package.mjs` 校验逻辑（仅日志文案）、`.github/workflows/release.yml`。

### 7.5 估时与发版口径

- 估算：完整达标 2.5–4 人日；最小可用 1–1.5 人日（见 §5）。
- 发版：新框架入口属新增功能 → **minor（0.8.0）**；changeset 随聚合分支，发版 commit 同批并入，
  一次合并只触发一次 `docs-release` 镜像（AGENTS.md「发布链路」）。

## 8. 依据与参考

- 本地代码：`packages/core/src/{orchestrate,controlled-sync,uncontrolled,types}.ts`、
  `packages/{react,vue}/src/index.ts`、`tsup.config.ts`、根 `package.json`、
  `scripts/verify-package.mjs`、`.github/workflows/ci.yml`、`vitest.config.ts`、`tsconfig.json`、
  `eslint.config.js`、`apps/docs/components/landing/*`、`apps/docs/components/ui/framework-icons.tsx`、
  `apps/docs/constants/site.ts`。
- Svelte 官方（2026-12-17 查）：
  - `https://svelte.dev/docs/svelte/svelte`（`tick` / `flushSync` / `onMount` / `onDestroy`）
  - `https://svelte.dev/docs/svelte/stores`（store 在 Svelte 5 的支持口径）
  - `https://svelte.dev/docs/svelte/use`（`use:` action 与 attachments）
  - `https://svelte.dev/docs/kit/packaging`（`svelte` export 条件与纯 store 库用 `default` 的说明）
  - `https://unpkg.com/svelte/package.json`（5.61.1，`engines.node >= 18`）
  - `https://unpkg.com/svelte/src/index-server.js`（服务端 `tick` / `onMount` / `flushSync` 均为 no-op）
  - `https://unpkg.com/svelte/src/internal/client/runtime.js`（客户端 `tick()` 实现）
  - `https://testing-library.com/docs/svelte-testing-library/setup`（Vitest + 插件配置）
- 说明：本次评估只读，未运行构建 / 测试，也未改动任何代码；版本与文档事实以 2026-12-17 查询为准。

## 9. 实施记录（2026-12-17，分支 `feat/svelte-adapter`）

- **落地范围**：`packages/svelte/src/index.ts`（`createThemeAnimation`，约 220 行含注释）、
  `packages/svelte/src/createThemeAnimation.test.ts`（32 例）+ `ssr.test.ts`（2 例）、
  `packages/svelte/src/__tests__/{ThemeButton,ControlledToggle,FinishedProbe}.svelte`、
  `playgrounds/svelte/*`、`scripts/cdp-svelte-rapid.mjs`、`packages/svelte/package.json`。
- **与评估稿的实现偏差 / 落地细节**：
  1. 测试文件命名为 `createThemeAnimation.test.ts`（函数名即 `createThemeAnimation`），未沿用
     `useThemeAnimation.test.ts`。
  2. `vitest.config.ts` 改用 `test.projects` 拆出 `svelte` / `svelte-ssr` 两个 project：`svelteTesting()`
     会往 `resolve.conditions` 插入 `browser`，全局生效时实测 React 受控 3 例转红；SSR project 不带
     browser 条件以解析 `svelte` 服务端构建（`onMount` / `tick` 为 no-op）。
  3. D3 落地为「懒读 options + 接受 `Readable<boolean>` store」：store 在 `onMount` 里订阅并镜像到内部
     `isDark`，卸载退订；布尔按每次切换读取 options（getter / 可变对象 / Svelte 5 `$props()` 对象均可）。
  4. `trigger` action 返回 `{ destroy }` 并在卸载时清空引用（避免残留节点 `getBoundingClientRect()` 全 0
     把圆心算到左上角）；不追求兼容 Svelte 5.29+ `{@attach}`。
  5. `pnpm-workspace.yaml` 的 `trustPolicyExclude` 新增 `chokidar@4.0.3`：`svelte-check@4.8.1` 的传递依赖，
     无 provenance 而 4.0.1 有，触发 `no-downgrade`（仅本地 typecheck 工具链，不进发布包）。
  6. 实机验收：`cdp-svelte-rapid.mjs` 在无头 Chrome 跑通基线 + CPU 4x 两轮（15 按钮、状态一致、0 报错）；
     单次点击探针确认样式注入 + `document.getAnimations()` 有 2 个 View Transition 动画活跃。
  7. `requirements.md` §8 按 2026-09-24 注保持规划原貌未更新，里程碑记在 §10 v1.28。
  8. **文档漂移复核（2026-12-17）**：发现并修复 `scripts/copy-nuxt-runtime.mjs` 的 `entryChunks` 手写清单
     漏列 `svelte.d.ts`——Svelte 入口声明被当作共享类型块内联进 `dist/nuxt-runtime/composables/index.d.ts`
     （连同被剥掉 import 的 `Action` / `Readable` 类型）；改为从 `package.json` exports 推导入口集合，
     并在 `verify-package.mjs` 增加「声明不含 svelte 入口泄漏」断言。同步修复门面计数（hero 框架适配
     4 → 5）、`layout.tsx` keywords、GitHub issue/discussion 模板、`SECURITY.md`、CI 注释、requirements
     §2/§4/§7 当前态描述；README 双语 Svelte 小节顺序对齐。
