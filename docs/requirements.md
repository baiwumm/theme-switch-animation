# theme-switch-animation 需求文档

| 项目 | 内容 |
|---|---|
| 版本 | v1.38（2026-12-30 全面审计整改，未发版；见 §10 修订记录） |
| 日期 | 2026-09-21 |
| 状态 | 已评审通过，持续开发中（进展见 §10 修订记录） |
| 仓库 / npm 包名 | `theme-switch-animation`（npm 已注册并发布） |
| 支持框架 | React 18+、Vue 3+、Next.js（App Router）、Nuxt 3+、Svelte 4+（含 SvelteKit） |

---

## 1. 项目概述

做一个**主题切换动画库**：用户点击按钮切换 light / dark 主题时，新主题以指定形状"揭开"覆盖旧主题，而不是生硬跳变。定位参考 `react-theme-switch-animation`（React-only），差异点：

1. **跨框架**：同时支持 React、Vue、Next.js、Nuxt.js、Svelte（参考库仅 React）。
2. **自定义图案**：15 种动画类型（`CIRCLE` / `CIRCLE_BLUR` / `SQUARE` / `DIAMOND` / `RECTANGLE` / `HEXAGON` / `TRIANGLE` / `STAR` / `BLINDS` / `SCAN` / `QR_GRID` / `RIPPLE` / `CLOCK_SWEEP` / `FAN` / `CURTAIN`，形状观感对齐 magicui 的 animated-theme-toggler，技术路线仅用 mask；`BLINDS` / `SCAN` / `QR_GRID` 由 `direction` 选项控制四方向，v1.6；`RIPPLE` 由 `waveWidth` 控制环带波长，v1.7；`CLOCK_SWEEP` / `FAN` 为角度驱动族、`FAN` 由 `bladeCount` 控制扇叶数，v1.8；`CURTAIN` 中线对开、无参数，v1.9（v1.15 起接入 `direction`：`ttb` / `btt` 为垂直幕布）；`QR_GRID` 由 `cellSize` 控制格距、`cellShape` 切换方块 / 圆点格，v1.15）。另有跨类型选项 `reverse`（三态 `boolean | 'auto'`，反向揭开；`CIRCLE` / `FAN` / `RIPPLE` / `CLOCK_SWEEP` / `CURTAIN` 五个生效，v1.10 起；v1.13 起独立的 `CIRCLE_REVERT` 类型移除，收起形态即 `CIRCLE + reverse`，故类型数 16 → 15；v1.14 补接 `SQUARE` / `RECTANGLE` / `CIRCLE_BLUR`，v1.16 补接 `DIAMOND`，v1.23 补接 `TRIANGLE`，v1.24 补接 `HEXAGON`，接入面 5 → 11）。其余 4 个类型**不接入 `reverse`**：`BLINDS` / `SCAN` / `QR_GRID` 是 `direction` 已占那根轴（接入会留下重复组合），`STAR` 是形状族唯一不接的：动 `mask-size` / `mask-position` 那条路经实测判定做不到无副作用（重新引入已修完的像素对齐抖动）；静止盒子绕路的分界是**凸 vs 凹**（v1.23 预检修正了 v1.14 / v1.16 时「只对轴对齐与菱形成立」的口径）——凸多边形的洞 = 半平面/条带的交集、构造全部可通（`TRIANGLE` / `HEXAGON` 已落地），真凹的 `STAR` 在 add / intersect / subtract 三种合成下的构造空间已穷举（交集恒凸；过中心扇区并集 = FAN@5 撞车；subtract 近似伤中腔），维持不接，理由见 §7 与 `docs/animation-roadmap.md` §4。
3. **受控模式**：不独占主题状态管理，`next-themes`、`@nuxtjs/color-mode` 用户可直接接入复用动画能力。

## 2. 可行性评估（调研结论复述）

> 技术风险低，结论已随 0.1.0 发布实证。原始逐条调研记录见 git 历史（本文档早期版本），要点存档：

- **核心机制**：View Transitions API（`document.startViewTransition`）+ 对 `::view-transition-new(root)` 做 **mask 动画**，约 95% 代码与框架无关。
- **框架差异仅三处**：React 转场回调内 `flushSync` 强制同步渲染；Vue 回调写 `async () => { ...; await nextTick() }`；Svelte 回调写 `async () => { ...; await tick() }`（v1.28）。
- **兼容**：View Transitions 已 Baseline 2025（Chrome/Edge 111+、Safari 18+、Firefox 144+），不支持或 `prefers-reduced-motion: reduce` 时降级直切。
- **WebKit 硬约束**：忽略转场伪元素上的 clip-path 与 WAAPI，只能用 mask 动画；`linear()` 缓动需双 `animation:` 声明降级；主题 class 必须在转场回调内同步生效，否则截图捕获旧主题。

## 3. 命名

仓库与 npm 包**统一为 `theme-switch-animation`**，所有代码、文档、示例中的引用一致，不使用任何备选名。

## 4. 包结构与发布形态

**源码用 pnpm workspace 组织，最终只发布一个包**，通过 `exports` 子路径暴露各框架入口：

```
theme-switch-animation/                  # 仓库名 = 包名
├── packages/
│   ├── core/                           # 私有包（不发布），框架无关核心
│   │   └── src/
│   │       ├── types.ts                # ThemeAnimationType、options、返回值类型
│   │       ├── masks.ts                # 蒙版几何与规格（circle/多边形 SVG、BLINDS/SCAN/QR_GRID/RIPPLE/CLOCK_SWEEP/FAN/CURTAIN 渐变模板）
│   │       ├── styles.ts               # 样式注入/清理，CSS 变量化声明
│   │       ├── orchestrate.ts          # startViewTransition 编排 + 降级判断
│   │       ├── uncontrolled.ts         # 非受控状态：localStorage 读写 + darkClassName 同步（v1.3 补，React / Vue / Svelte 适配层共用）
│   │       └── controlled-sync.ts      # 受控模式同步协议（§5.4）
│   ├── react/                          # useThemeAnimation（flushSync）
│   ├── vue/                            # useThemeAnimation（nextTick / flush:'sync'）
│   ├── svelte/                         # createThemeAnimation（store + action，await tick；v1.28）
│   └── nuxt/                           # Nuxt Module（§6.3）
│       └── src/
│           ├── index.ts                # defineNuxtModule + addImportsDir + addTypeTemplate
│           └── runtime/composables/
│               └── index.ts            # 从 core/vue 重新导出，供自动导入扫描
├── playgrounds/                        # react / vue / svelte / next（next-themes）/ nuxt（color-mode）
├── apps/docs/                          # 文档站（Next.js 静态导出；main 命中 apps/docs/**、packages/** 或根构建配置时由 deploy-docs.yml 强推 docs-release，EdgeOne 仅此时构建发布）
├── docs/                               # 项目活文档（requirements / next-steps / roadmap / reverse 设计 / logo-mask 设计 / README 双语 + archive/）
├── package.json                        # 根包 = 发布包 theme-switch-animation
└── tsup.config.ts / vitest / changesets / CI
```

发布清单（根 `package.json`）：

```json
{
  "name": "theme-switch-animation",
  "packageManager": "pnpm@11.24.0",
  "engines": {
    "node": ">=18",
    "pnpm": ">=11"
  },
  "main": "./dist/index.mjs",
  "types": "./dist/index.d.ts",
  "exports": {
    ".":        { "types": "./dist/index.d.ts",  "import": "./dist/index.mjs",  "default": "./dist/index.mjs" },
    "./react":  { "types": "./dist/react.d.ts",  "import": "./dist/react.mjs",  "default": "./dist/react.mjs" },
    "./vue":    { "types": "./dist/vue.d.ts",    "import": "./dist/vue.mjs",    "default": "./dist/vue.mjs" },
    "./svelte": { "types": "./dist/svelte.d.ts", "import": "./dist/svelte.mjs", "default": "./dist/svelte.mjs" },
    "./nuxt":   { "types": "./dist/nuxt.d.ts",   "import": "./dist/nuxt.mjs",   "default": "./dist/nuxt.mjs" },
    "./package.json": "./package.json"
  },
  "peerDependencies": {
    "react": ">=18",
    "react-dom": ">=18",
    "vue": ">=3",
    "@nuxt/kit": ">=3",
    "@nuxt/schema": ">=3",
    "svelte": ">=4"
  },
  "peerDependenciesMeta": {
    "react":     { "optional": true },
    "react-dom": { "optional": true },
    "vue":       { "optional": true },
    "@nuxt/kit": { "optional": true },
    "@nuxt/schema": { "optional": true },
    "svelte":    { "optional": true }
  },
  "files": ["dist"],
  "sideEffects": false
}
```

要点：

- **Next.js 不单独出子包**：复用 `theme-switch-animation/react`，组件顶部加 `'use client'`。
- **Nuxt 需要独立 `/nuxt` 子路径**：模块入口 `dist/nuxt.mjs`，旁边保留 `dist/nuxt-runtime/composables/` 目录（`addImportsDir` 指向目录，不是单文件）。
- **Svelte 不需要额外的 SvelteKit 子路径**（v1.28）：直接 `import … from 'theme-switch-animation/svelte'`，SvelteKit 复用同一入口（无自动导入模块体系）；发布产物走现有 tsup 管线，纯 store 库按 Svelte 官方打包口径用 `default` export 条件即可，不需要 `svelte` 条件、不发布 runes 源码。
- **解析兜底（v0.7.1）**：顶层 `main` / `types` 与各子路径的 `default` 条件为 CJS / node10 解析兜底，框架子路径仍是五个；另导出 `./package.json` 供工具读元数据。
- **Nuxt 模块声明 `@nuxt/schema` optional peer（v0.7.1）**：`import type { NuxtModule } from '@nuxt/schema'` 需要它在消费侧存在，与 `@nuxt/kit` 一样标 optional。
- `ThemeAnimationType` 用 `const` 对象 + `as const`，不用 TS `enum`（Nuxt 自动导入扫描命名导出，`const` 对象对打包和 `isolatedModules` 更稳）。
- 技术栈：pnpm workspace + tsup（构建）+ vitest（单测）+ 真实浏览器验收（`scripts/cdp-*.mjs`，`pnpm test:acceptance`；引擎取证另用仓库外的 Playwright `PW_DIR`）+ changesets（版本发布）。
- `engines` 字段（v1.2 新增，v1.3 澄清）：面向**发布产物的消费环境**——`engines.node >= 18`、`engines.pnpm >= 11`（构建产物为 es2020 ESM，Node 18 消费者可正常使用）。**参与本仓库开发**（跑测试与构建）需要 Node >= 22.13，这是 pnpm 11 / vitest 5 / jsdom 31 工具链的最低要求，在 `AGENTS.md` 注明，不写进 `engines`。

## 5. API 设计

### 5.1 参数

| 参数 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `animationType` | `ThemeAnimationType` | `CIRCLE` | 动画类型：`CIRCLE` \| `CIRCLE_BLUR` \| `SQUARE` \| `DIAMOND` \| `RECTANGLE` \| `HEXAGON` \| `TRIANGLE` \| `STAR` \| `BLINDS` \| `SCAN` \| `QR_GRID` \| `RIPPLE` \| `CLOCK_SWEEP` \| `FAN` \| `CURTAIN`（v1.6：四向类型 `LTR`/`RTL`/`TTB`/`BTT` 移除，改由 `direction` 承接；v1.13：`CIRCLE_REVERT` 移除，改由 `CIRCLE` + `reverse` 承接） |
| `darkClassName` | `string` | `'dark'` | 暗色类名，可配置 |
| `duration` | `number` | `750` | 动画时长 ms |
| `easing` | `string` | `'ease-in-out'` | 任意合法 CSS timing-function |
| `blurAmount` | `number` | `2` | 模糊强度（仅 `CIRCLE_BLUR` 生效，v1.5 新增） |
| `direction` | `ThemeAnimationDirection` | `'ltr'` | 扫描方向（`BLINDS` / `SCAN` / `QR_GRID` 控制扫开方向与锚定；v1.15 起 `CURTAIN` 亦生效——`ltr`/`rtl` 水平幕布、`ttb`/`btt` 垂直幕布，其余类型忽略；非法值回落默认，v1.6 新增） |
| `slatWidth` | `number` | `72` | 百叶窗叶片宽度 px，合法区间 `[16, 200]`（仅 `BLINDS` 生效；越界静默回落默认，v1.6 新增） |
| `cellSize` | `number` | `64` | QR_GRID 格距 px（每格方块/圆点的边长与平铺周期），合法区间 `[16, 200]`（仅 `QR_GRID` 生效；越界静默回落默认，v1.15 新增） |
| `cellShape` | `'square' \| 'dot'` | `'square'` | QR_GRID 格子形状：`'square'` 双层 intersect 方块格；`'dot'` 单层平铺圆点格（免 `@supports`，圆点直径终值 ≥ 格距 × √2 保证末帧无缝；`direction` 对圆点格静默）。非法值静默回落默认（v1.15 新增） |
| `waveWidth` | `number` | `18` | 涟漪波长 px（相邻两圈波峰间距），合法区间 `[8, 60]`（仅 `RIPPLE` 生效；越界静默回落默认，v1.7 新增） |
| `bladeCount` | `number` | `8` | 扇叶数，合法区间 `[4, 16]` 的**整数**（仅 `FAN` 生效；非整数或越界静默回落默认，v1.8 新增） |
| `reverse` | `boolean \| 'auto'` | `false` | 反向揭开：`true` 恒反向、`'auto'` 切暗正向 / 切亮收起。与 `direction` 正交（后者定推进轴、前者定从内还是从外揭开）。`CIRCLE` / `FAN` / `RIPPLE` / `CLOCK_SWEEP` / `CURTAIN` / `SQUARE` / `RECTANGLE` / `CIRCLE_BLUR` / `DIAMOND` / `TRIANGLE` / `HEXAGON` 生效（v1.10–v1.12 前五个、v1.14 补接后三个、v1.16 补接 DIAMOND、v1.23 补接 TRIANGLE、v1.24 补接 HEXAGON），其余静默忽略（`STAR` 真凹、平面合成构造表达不了凹轮廓，`BLINDS` / `SCAN` / `QR_GRID` 由 `direction` 占那根轴，见 §7）；非法值静默回落 `false`（v1.10 新增） |
| `isDark` | `boolean`（Svelte 版另接受 `Readable<boolean>`） | 可选 | 受控模式：外部暗色状态（v1.28：Svelte 版额外接受 `Readable<boolean>` store，`$isDark` 自动跟随外部状态） |
| `onChange` | `(next: boolean) => void` | 可选 | 受控模式：状态变更回调 |

前四项两种模式共用；`blurAmount` / `direction` / `slatWidth` / `cellSize` / `cellShape` / `waveWidth` / `bladeCount` / `reverse` 亦为普通动画参数（非法值回落默认）；后两项仅受控模式出现。

### 5.2 模式判定

- `isDark` 与 `onChange` **同时提供** → 受控模式。
- 两者**都缺省** → 非受控模式（默认）。
- 只提供其一 → 按非受控处理，dev 环境 `console.warn`（契约不完整）。

### 5.3 行为契约

- **非受控（默认）**：库内部管理状态——读写 `localStorage`（key 为 `'theme-switch-animation'`），并在转场回调内同步 toggle `documentElement` 上的 `darkClassName`。开箱即用。同页多实例与跨标签页共享 `<html>` class 事实源：同页靠 `MutationObserver` 镜像；跨标签页靠 `storage` 事件——校验 `storageArea`（本页 `localStorage` 或空）与 `key`（本 key 或 `clear()` 的 `null`）后，把合法 `event.newValue`（`'dark'` / `'light'`）应用到本页 class，**不回写 localStorage**（杜绝跨标签回环）；`removeItem`、`clear()`、非法值与未知主题值保持本页当前主题不变（v1.29 修正，此前只回读本页 class 未应用 `newValue`）。
- **受控**：库**不碰 localStorage、不自己改 class**，只做两件事：注入动画样式；在 `startViewTransition` 回调里调用 `onChange(next)` 并等 DOM 真实变化（class 与已知主题属性无冲突地到达目标，§5.4）后让浏览器截图。
- **返回值**：React 版 `{ ref, toggleTheme, isDark, finished }`；Vue 版 `{ triggerRef, toggleTheme, isDark, finished }`（`triggerRef` 避免与 Vue 的 `ref` 解构冲突；Vue 的 `isDark` / `finished` 是 Ref）；Svelte 版 `createThemeAnimation` 返回 `{ trigger, toggleTheme, isDark, finished }`（`trigger` 为 `Action`：Svelte 4 挂 `use:trigger`，Svelte 5.29+ 经 `fromAction(trigger)` 转 `{@attach}` attachment；`isDark` / `finished` 为 `Readable` store，模板里 `$isDark` / `$finished`）。**Svelte 受控模式下 `$isDark` 恒由外部 `isDark` / store 派生**：点击只调用 `onChange`、不乐观覆盖；`onChange` 空操作或抛错时保持外部真值；boolean↔store / store↔新 store 换绑与受控↔非受控切换均重新建立订阅并退订旧源（v1.29 修正）。`finished` 是最近一次切换动画的结束 Promise：除转场被跳过（AbortError）外错误会令其 reject；库内已挂静默 catch 避免触发全局 `unhandledrejection`，显式 `await` 者仍需自行捕获处理 rejection（v1.36 修正表述，与源码注释及 README 一致）。

### 5.4 受控模式同步协议（v1.1 修订 #1）

**背景**：next-themes / color-mode 都是**异步**把 class 写到 `<html>`（React passive effect / Nuxt 插件 watch），直接 `onChange()` 后立刻返回会截到旧主题。受控模式下类名归属外部，库只能**等**而不是替它写。

**协议**（core 层实现，React / Vue / Svelte 三个适配层复用；v1.29 修正事实源判定）：

```
startViewTransition 回调返回的 Promise 内：
  1. 调用 onChange(next)
  2. 建立 MutationObserver 监听 documentElement 的 class 与已知主题属性
     （data-theme / data-color-mode / data-mode，不含任意 data-*）
  3. 满足全部条件 → resolve(true)：
     - 所有已存在的已知主题属性值都与目标相符（dark → 'dark' / darkClassName，light → 'light'）；
       任一已知属性存在且与目标冲突（如切亮时 data-theme 仍是 'dark'）即视为未同步，
       不允许因"缺 dark class"而提前成功（纯属性暗→亮假同步修复，P0-02）；
     - 切亮目标下不存在 dark class（属性已到 light 但 class 仍是 dark 时继续等）；
     - 且（class 符合目标 或 至少一个已知主题属性在场）。
  4. 兜底：300ms 超时再复查一次，仍未达成 → resolve(false)（调用方返回 SKIP_TRANSITION
     跳过转场直切，不播放"旧→旧"空转）；无 MutationObserver 且未立即达成 → 立即 resolve(false)
```

**v1.1 修订内容**：

1. 超时兜底值从 150ms **调整为 300ms**。理由：MutationObserver 是 DOM 变更后触发的微任务，理论上 resolve 后浏览器下一帧截图时序成立，但浏览器实现可能有差异；且 next-themes 用 `useEffect` 写 class、color-mode 用插件 watch，通常很快但并非绝对，300ms 提供更充足的余量。
2. **实现顺序**：Phase 2b 先按 MutationObserver 方案实现，跑通后再评估是否需要换方案。备选方案（仅在超时频繁触发时启用）：**混合模式**——库在转场回调内直接改 class，但同步通知外部状态（`onChange` 仍被调用，外部状态源保持同步）。
3. 新增验收项（见 §9 验收 7）：低性能设备 / 慢网络下实测 next-themes / color-mode 的超时触发频率，据此决定是否切换混合模式。

### 5.5 降级策略

`!document.startViewTransition`、`prefers-reduced-motion: reduce`、SSR 环境 → 跳过 `startViewTransition`，**状态照常更新**（非受控：更新 class + localStorage；受控：正常调用 `onChange(next)`），只是没有动画。状态永远正确。

## 6. 第三方库接入示例

### 6.1 next-themes（Next.js App Router，受控模式）

```tsx
'use client'
import { useTheme } from 'next-themes'
import { useThemeAnimation, ThemeAnimationType } from 'theme-switch-animation/react'

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const { ref, toggleTheme, isDark } = useThemeAnimation({
    animationType: ThemeAnimationType.CIRCLE,
    darkClassName: 'dark',          // next-themes attribute="class" 的默认值
    duration: 600,
    easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
    isDark: resolvedTheme === 'dark',
    onChange: (next) => setTheme(next ? 'dark' : 'light'),
  })

  return (
    <button ref={ref} onClick={toggleTheme}>
      {isDark ? '🌙' : '☀️'}
    </button>
  )
}
```

### 6.2 @nuxtjs/color-mode（Nuxt，受控模式 + 自动导入）

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@nuxtjs/color-mode', 'theme-switch-animation/nuxt'],
})
```

```vue
<script setup lang="ts">
const colorMode = useColorMode()   // @nuxtjs/color-mode

// useThemeAnimation / ThemeAnimationType / ThemeAnimationDirection 由本库 nuxt 模块自动导入，无需 import
const { triggerRef, toggleTheme, isDark } = useThemeAnimation({
  animationType: ThemeAnimationType.SCAN,
  direction: ThemeAnimationDirection.TTB,   // 仅 BLINDS / SCAN / QR_GRID 消费
  // @nuxtjs/color-mode 的暗色类名取决于 classPrefix 和 classSuffix 配置，
  // 默认两者都是空串，所以是 dark。如果你的项目配置了 classSuffix: '-mode'，
  // 请把 darkClassName 改成 'dark-mode'。
  darkClassName: 'dark',
  isDark: colorMode.value === 'dark',
  onChange: (next) => { colorMode.preference = next ? 'dark' : 'light' },
})
</script>

<template>
  <button ref="triggerRef" @click="toggleTheme">
    {{ isDark ? '🌙' : '☀️' }}
  </button>
</template>
```

（v1.1 修订 #3：文档与示例注释统一使用上述表述，不写"color-mode v4 默认类名就是 dark"这类依赖版本号假设的话。）

### 6.3 Nuxt 模块本体（packages/nuxt/src/index.ts）

```ts
import type { NuxtModule } from '@nuxt/schema'
import { addImportsDir, addTypeTemplate, createResolver, defineNuxtModule } from '@nuxt/kit'

const module: NuxtModule = defineNuxtModule({
  meta: { name: 'theme-switch-animation', configKey: 'themeSwitchAnimation' },
  setup() {
    const { resolve } = createResolver(import.meta.url)
    addImportsDir(resolve('./nuxt-runtime/composables'))
    // ThemeAnimationType 等既是值又是同名类型：unimport 对自动导入的值只生成值含义，
    // 用全局类型别名补类型含义（addImports({ type: true }) 会反过来变成仅类型含义，TS1362）
    addTypeTemplate({
      filename: 'types/theme-switch-animation.d.ts',
      getContents: () => 'declare global { … }\nexport {}\n',
    })
  },
})

export default module
```

（`addImportsDir` 签名已对照 `@nuxt/kit@4.7.1` 类型声明核实：`addImportsDir(dirs: string | string[], opts?: { prepend?: boolean }): void`；`addTypeTemplate` 的模板为 `{ filename, getContents, write? }`。模块只处理**运行时命名导出**，`ThemeAnimationType` 一类同名值的类型含义由类型模板补；此处显式标注 `NuxtModule` 返回类型，避免 dts 引用 pnpm 虚拟路径下的 `@nuxt/schema` 而不可移植（TS2742）。注：上方代码块画的是 kit ≥3.5.4 主路径示意；实际 `packages/nuxt/src/index.ts` 因 `addTypeTemplate` 自 kit 3.5.4 才导出，改用 `import * as kit from '@nuxt/kit'` 命名空间访问加运行时分支——kit ≥3.5.4 走 `addTypeTemplate`，kit 3.0.0–3.5.3 走同一份 `getGlobalTypesContents` 经 `addTemplate` + `nuxt.hook('prepare:types')`（去重 push `payload.references`）+ 合并 `vite.vue.script.globalTypeFiles` 兼容注册，使 3 个全局类型在 peer 声明的 `@nuxt/kit >=3` 全区间可用。）

**v1.1 修订 #2 —— 自动导入范围**：`addImportsDir` 扫描的是目录下文件的**命名导出**。`ThemeAnimationType` 等定义在 core 包，必须在 `packages/nuxt/src/runtime/composables/index.ts` 中**从 core 重新导出**，确保可被扫描到：

```ts
// packages/nuxt/src/runtime/composables/index.ts
export { useThemeAnimation } from '@theme-switch-animation/vue'   // vue 适配层的 composable
export { ThemeAnimationType, ThemeAnimationDirection } from '@theme-switch-animation/core'
export type { ThemeAnimationOptions, ... } from '@theme-switch-animation/core'
```

当前白名单（`packages/nuxt/src/runtime/composables/index.ts`）：值 `useThemeAnimation` / `THEME_STORAGE_KEY` / `ThemeAnimationType` / `ThemeAnimationDirection` / `SKIP_TRANSITION` / `observeThemeClass`；类型 `UseThemeAnimationOptions` / `UseThemeAnimationResult` / `ResolvedAnimationOptions` / `ThemeAnimationOptions`。

构建产物 `dist/nuxt-runtime/composables/index.mjs` 与 `index.d.ts` 需保留同样的命名导出（`.mjs` 供运行时扫描、`.d.ts` 是构建期生成的自包含声明）。

### 6.4 Svelte 4+ / SvelteKit（v1.28）

Svelte 5.29+（`svelte/attachments` attachment，推荐）：

<!-- svelte-doc-sample: 5 -->
```svelte
<script lang="ts">
  import { fromAction } from 'svelte/attachments'
  import { ThemeAnimationType, createThemeAnimation } from 'theme-switch-animation/svelte'

  const { trigger, toggleTheme, isDark } = createThemeAnimation<HTMLButtonElement>({
    animationType: ThemeAnimationType.CIRCLE,
    reverse: 'auto',
  })

  const attachTrigger = fromAction(trigger)
</script>

<button {@attach attachTrigger} onclick={toggleTheme}>
  {$isDark ? '🌙' : '☀️'}
</button>
```

Svelte 4（及 Svelte 5.0–5.28）：

<!-- svelte-doc-sample: 4 -->
```svelte
<script lang="ts">
  import { ThemeAnimationType, createThemeAnimation } from 'theme-switch-animation/svelte'

  const { trigger, toggleTheme, isDark } = createThemeAnimation({
    animationType: ThemeAnimationType.CIRCLE,
    reverse: 'auto',
  })
</script>

<button use:trigger on:click={toggleTheme}>
  {$isDark ? '🌙' : '☀️'}
</button>
```

- 两代语法必须自洽：Svelte 4 用 `use:trigger` + `on:click`；Svelte 5.29+ 用 `fromAction(trigger)` + `{@attach}` + `onclick`。不可写 `<button use:trigger onclick={...}>`——Svelte 4 下于 `<script lang="ts">` 中触发 `TS2322`，编译后是把函数转字符串的 HTML 属性（点击不执行闭包；纯 `<script>` 无 TS 检查时 `svelte-check` 也不拦，见 §9-18）。Svelte 入口导出 `createThemeAnimation`（无 `useThemeAnimation` 导出）。
- 受控模式（接入写 `<html>` 暗色 class 的 Svelte 主题库，如 mode-watcher）：同时提供 `isDark` + `onChange`；`isDark` 传布尔时按懒读 options 取最新值（getter 对象 / 可变 options 对象 / Svelte 5 `$props()` 对象均可，普通对象字面量是快照），也可直接传 `Readable<boolean>` store（`$isDark` 自动跟随外部状态）。
- 转场路线：`startViewTransition` 回调内 `await tick()`，浏览器等 Svelte DOM 更新后截图；SSR 下 `onMount` 为 no-op，渲染期不触碰浏览器 API。

## 7. 实现要点

- **CIRCLE**：`getBoundingClientRect` 取触发元素中心，`Math.hypot` 算到视口四角最大距离定蒙版终值；SVG data-URI 圆形蒙版从 `mask-size: 0` 长到 `2.1 × maxRadius`（留余量防角落锯齿）。
- **形状家族（v1.5：SQUARE / DIAMOND / RECTANGLE / HEXAGON / TRIANGLE / STAR）**：与 CIRCLE 同构（SVG data-URI 多边形蒙版从触发点 0 长到终尺寸），形状观感对齐 magicui（六边形/三角形/星形顶点朝上、星形内顶点半径比 0.42）。终尺寸按各形状**内切半径盖住视口最远角**计算：SQUARE/RECTANGLE 用轴对齐半边界 × 1.05；DIAMOND/HEXAGON 用 `√2 × 1.05 × maxRadius` 外接圆；TRIANGLE 外接圆 `2.2 × maxRadius`（内切半径 1.1×）；STAR 外接圆 `2.5 × maxRadius`（内凹谷半径 0.42 × 2.5 = 1.05×）——**有意大于 magicui**：它的星形凹谷盖不住视口角落（clip-path 随转场组销毁所以它可接受），本库 mask 在样式移除前持续生效（fill both），必须保证完全覆盖。RECTANGLE 贴合视口宽高比（实心矩形蒙版 `preserveAspectRatio="none"`）。
- **CIRCLE_BLUR（v1.5，桌面真机反馈后修正）**：`feGaussianBlur` **烘焙进 SVG data-URI 蒙版本身**（非 CSS filter，Safari 兼容性同其余类型）；模糊蒙版**只挂新截图层**，旧截图层完整垫底——蒙版外是旧主题，直到模糊圆扫过（若两层同蒙版，透明区露出的是已翻转的实时页面，主题会瞬间全变）。强度由 `blurAmount`（默认 2，×1.2 得 stdDeviation）控制；末帧终尺寸按**最远角距离 + 3σ 模糊实心余量**反推（`solidRadius = endSize × (25 − 3σ) / 100 ≥ maxRadius + 2px`），与观感下限 `min(4 × (长边+200), 8000)` 取大；尺寸预算上限 `BLUR_MAX_MASK_SIZE` 调整为 16384px，且**不再静默截断覆盖**——覆盖尺寸超上限时先降有效模糊强度保住实心核，连不模糊纯圆都放不下（视口对角半径 > 4096px 的极端角落触发）才突破尺寸上限，极端模糊（`σ` 占名义半径过大、3σ 后无实心核，如 blurAmount ≥ 7）退化为 `blur=0` 纯圆。公式统一收口在 `getBlurCircleEndState`（正向与反向羽化共用，反向羽化 = 有效 `stdDeviation × endSize / 100`）。（v1.29 修订，审计 P0-01）技术参考 `useBlurCircleTheme`（next-daily-hot；其 old 层的 maskScale 动画无 mask-image，实为无效代码，勿照抄"双层同蒙版"的误读）。
- **BLINDS / SCAN / QR_GRID（v1.6，属性驱动揭开）**：仓库首批"注册属性驱动"的常规类型，与 `CIRCLE + reverse` 的洞式蒙版同一机制——`@property --theme-switch-reveal`（`REVEAL_VAR`，`syntax: "<length>"`、`inherits: false`）注册后，蒙版盒子完全静止、keyframes 只动该属性，引用它的 `mask-image` 渐变逐帧重新解析（`mask-image` 本身不可动画）。三者均**无触发点、不消费 `ref` 中心**；旧截图层完整垫底、蒙版挂新层。v1.15 起 `QR_GRID` 的格距由 `cellSize`（区间 `[16, 200]`，默认 64）控制、格子形状由 `cellShape` 选择：`'square'`（默认）维持双层 `intersect` 方块格；`'dot'` 切换为**单层平铺 `radial-gradient` 圆点格**——圆从每格中心同步生长，`radial-gradient(circle, #000 0 var, transparent calc(var + 软边))`、`mask-size` = 格距、`repeat` 平铺，**免 `@supports`**（不需要 intersect，完全复用 `buildRevealAnimationCSS`，styles.ts 零改动）。末帧覆盖数学：相邻圆心距 = 格距，圆要盖住整格需半径 ≥ 半对角线，故 `to = ceil(格距 × √2 / 2)`（**直径终值 ≥ 格距 × √2**）；`from = -软边` 首帧圆半径为负被 stop 单调化夹成零宽。**`direction` 对圆点格静默**：单层平铺没有推进轴，四向的圆都是同步生长（方块格的方向感来自 lead 层起始边生长，圆点格没有这一层）——探针四向注入 CSS 逐字节一致；静默正是不撞约束 4 的原因（它是既有类型的参数变体而非新类型）。
- **BLINDS**：叶片宽 `slatWidth`（默认 72）的条带平铺（`mask-repeat: repeat`），每根叶片的不透明段从 `-feather` 长到 `slatWidth`；软边 `feather = min(20, round(slatWidth × 0.28))`（`BLINDS_FEATHER_RATIO` / `BLINDS_MAX_FEATHER_PX`），超出叶片边界的部分被平铺裁掉，形成相邻叶片硬边相接的百叶窗观感。`direction` 决定渐变角与平铺轴（LTR/RTL 竖条沿 x、TTB/BTT 横条沿 y）。
- **SCAN**：单层满铺（`no-repeat`），实心段之后跟一条 12px、α=0.4 的前缘光束 + 4px 渐隐尾（`SCAN_BAND_WIDTH_PX` / `SCAN_BAND_ALPHA` / `SCAN_FADE_WIDTH_PX`）；`to = 推进轴全长 + 光束总宽`，保证末帧实心段盖满视口、光束整体扫出画面（覆盖余量同 CIRCLE 的哲学）。
- **QR_GRID**：百叶窗的二维版——"列约束 ∩ 行约束"两条渐变以 `mask-composite: intersect` 求交，交集即每格一个方块（格距 `QR_GRID_CELL_PX` = 64，软边比例同 BLINDS）；推进轴层从格子起始边生长、垂直轴层从格子中心对称生长，`direction` 决定锚定方位（LTR 左上 / RTL 右上 / TTB 顶边中点 / BTT 底边中点）。双层交集写在 `@supports (mask-composite: intersect)` 内，不支持的引擎落回基线的推进轴单层条带（观感同百叶窗），状态始终正确；**不写 `-webkit-mask-composite`**——仅支持旧语法的引擎落入基线即可，避免新旧两套 composite 关键字的级联歧义。
- **RIPPLE（v1.7，环带前缘）**：属性驱动揭开族的第四个成员，复用 `REVEAL_VAR` 与 `buildRevealAnimationCSS` 的静止蒙版盒子（`styles.ts` 零改动），差别只在渐变换成 `radial-gradient` 且**波源中心写进 `mask-image` 串**（同 `CIRCLE + reverse` 洞式的写法）——它是该族里唯一消费 `ref` 几何的类型。环带以波长 `waveWidth`（默认 18，合法区间 `[8, 60]`）为格：实心水面止于 `R − 1×W`，其后波峰落在整数格、波谷落在半整数格，主峰 α = `RIPPLE_CREST_ALPHA`(0.5)，余波按 0.55 逐圈相乘共 `RIPPLE_TRAIL_COUNT`(2) 圈（α 0.275 / 0.151）。波峰用部分 α 而非 >1：蒙版 α 就是新截图层的不透明度，半幅环带叠在完整垫底的旧层上即透亮的水线。`to = 2.1 × maxRadius + (TRAIL + 0.5) × W`，末帧实心段仍远超视口最远角（覆盖约束同其余类型）。`from = 0` 时实心段落在负半径，靠渐变规范的 stop 单调化夹成 0 长度——起始帧只剩中心一圈极淡水纹，不提前漏出新主题（无头 Chrome 冻结半径截图已核）。
- **CLOCK_SWEEP / FAN（v1.8，角度驱动族）**：与 RIPPLE 同一套静止蒙版盒子，只是动画量从 `<length>` 换成 `<angle>`、渐变换成 conic。**注册属性必须另起一名** `SWEEP_VAR`（`--theme-switch-sweep`）——`@property` 的 syntax 一经注册不可改，与 `<length>` 的 `REVEAL_VAR` 同名属非法注册；为此 `buildRevealAnimationCSS` 不再把 px / `<length>` 写死，改按 `RevealMaskSpec.varName` / `unit` 出 syntax 与值后缀（px 族输出逐字节不变）。**conic 覆盖的是角度而不是面积**：从轴心出发的任意射线都有颜色，扫满一周即盖住整平面，不需要 CIRCLE 家族"终半径够到视口最远角"的那套计算；CSS conic 的 `0deg` 就是 12 点方向、顺时针为正，做时钟擦除不需要角度偏移。`CLOCK_SWEEP` 是单层 conic + 12° 前缘软尾（`CLOCK_SWEEP_TAIL_DEG`），`to = 360 + 12`。`FAN` 用 `repeating-conic-gradient`，周期 `step = 360 / bladeCount`、`to = step`；**叶片是硬边**——软尾会在每个周期末留下渐变淡出，末帧必留一条永不闭合的缝，违反覆盖约束，`bladeCount` 限整数同理。命名：观感是"扇叶从各自起始边旋开"，不是相机光圈的"中央孔径收缩"（后者要半径维度，conic 表达不了），故定名 `FAN` 而非 `IRIS`。旋转方向（顺 / 逆）本轮**有意未开放**：options 里"仅某类型生效"的局部参数已占 6 个（`blurAmount` / `slatWidth` / `cellSize` / `cellShape` / `waveWidth` / `bladeCount`），再加新参数性价比低；真要加，首选让方向跟随 `toDark`（复用 `reverse: 'auto'` 的编排、零新参数），次选复用 `direction` 的 `ltr`/`rtl`，最差才是新选项。
- **CURTAIN（v1.9，中线对开；v1.15 接入 `direction`）**：px 驱动族的第四个成员，落在现成的 `isRevealAnimationType` / `getRevealMaskSpec` 分发里。蒙版是单层满铺的"从中心向两侧对称生长"三段渐变（`transparent calc(50% - r/2 - f)` / `#000 calc(50% - r/2) calc(50% + r/2)` / `transparent calc(50% + r/2 + f)`），与 QR_GRID 的垂直轴层同构（共用 `centerBandGradient`）。软边固定 `CURTAIN_FEATHER_PX` = 24，`to = 开合轴全长 + 2 × 软边`——两条软边都要推出画面才算盖满。**v1.15 起 `direction` 映射开合轴**：`ltr`/`rtl` → 90deg 水平（`to` = 视口宽 + 2f，观感一致——中线对称没有左右之分）；`ttb`/`btt` → 180deg **垂直幕布**（`to` = 视口高 + 2f）。默认 `ltr` 下注入 CSS 与 v1.14 逐字节一致。`reverse` 的两层板随轴切换（垂直轴 = 上板 180deg + 下板 0deg，`to` = 半高 + f）。**消费触发点仍然为否**。起始帧 `r = 0` 时实心段零宽、两侧各留一条软边，表现为中缝先透出一道光，是幕布观感的一部分而非缺陷（同 RIPPLE 起始帧的中心淡纹；探针取证口径 = 带外零漏光 + 透光点全部落在中缝带内）。
- **`reverse` 选项（v1.10，跨类型；v1.13 起 `CIRCLE` 的收起形态也由它承担）**：语义是**蒙版求补 + 动画反向**，不是新写一套动画——正向是"实心段长到盖满"，反向是"洞收缩到 0"，两者都必须在末帧达到"新层完全不透明"，只是证明方向相反（约束 2 换了一道验证）。`CIRCLE` 复用洞式生成器 `buildHoleAnimationCSS`（`HOLE_RADIUS_VAR` + 静止蒙版盒子），`orchestrate.ts` 里一个 `collapse` 判定决定是否走反向：`reverse: true` 恒收起，`reverse: 'auto'` 在 `!toDark` 时收起（`toDark` 取显式传入的 `nextIsDark`，缺省时从转场前 `<html>` 类名推导——toggle 后必为取反；无点击奇偶等隐藏状态）。**必须是三态而不是布尔**：0.3.x 的 `CIRCLE_REVERT` 语义是"跟随切换方向"，布尔的两个值都不等于它，用布尔就删不掉那个类型、只会多出一个语义重叠的选项。v1.13 按此把 `CIRCLE_REVERT` 删除（连带 `styles.ts` 里 V1.5 那条"挂旧截图层 + `z-index: 1`"的路径——V1.6 起已被洞式取代、当时就不再是默认）。**单次点击内"收起 → 扩散"两段不可行**：收起结束时屏幕已是新主题，紧随的扩散圆与背景重合不可见（transform 整页缩放与双层蒙版两种实现试错后，与需求方确认本方案）。`BLINDS` / `SCAN` / `QR_GRID` **有意不接入**：`direction` 已占那根轴，两轴表达同一件事会留下重复组合。逐类型接入判据与分期见 `docs/reverse-option-design.md`。
- **`reverse` 的接入面：`CIRCLE` / `FAN` / `RIPPLE` / `CLOCK_SWEEP` / `CURTAIN`（v1.10–v1.12）+ `SQUARE` / `RECTANGLE` / `CIRCLE_BLUR`（v1.14）+ `DIAMOND`（v1.16）+ `TRIANGLE`（v1.23）+ `HEXAGON`（v1.24）共 11 个，为什么不是全部**：设计阶段写过"形状族反色成本≈0"，实现前反证，**不成立**；v1.23 预检又把 v1.14 / v1.16 时记的「斜线轮廓无静止盒子绕路」修正为**凸 vs 凹**分界（见下第三条）。
  - **`TRIANGLE`（v1.23，P3-11）= 三个半平面默认 `add`**：顶点朝上等边三角形的三条边取内法向 0° / 120° / 240°，每层 `linear-gradient(Adeg, #000 0 calc(S−v×0.5−0.5px), transparent calc(S−v×0.5+0.5px))`（边界靠视口外一侧实心、洞内一侧透明），透明区取交集 = 三角形洞；内切半径 `a = v×0.5`（外接圆 = 2a）。几何：`S = L/2 + (触发点 − 视口中心)·u` 烘进 px 常量（`L = |W·sinA| + |H·cosA|`）；**`from` 走 needed 推导**——`needed = max over (视口角 p, 内法向 u) of −(p−c)·u`（洞盖满视口的充要条件）、`from = 1.05 × needed / 0.5`、`to = 0`，不复用正向欧氏外接圆余量（多留 ~12%，起手空转 125ms → 240ms）。预检：18 帧 × 两档 dsf 洞轮廓 0.000% 不一致、末帧零残留；与 DIAMOND reverse 同帧区分度 17.65% / 42.06（基线 DIAMOND vs CIRCLE 7.06% / 16.84）。三内法向之和为零向量 ⇒ v=0 透明交集为空，触发点交叉处亚像素斜坡与 DIAMOND / CIRCLE reverse 同类容忍。
  - **`HEXAGON`（v1.24，P3-11 补全）= 三条透明芯条带默认 `add`**：与 DIAMOND 条带同类（每轴成一对平行边，三轴共 6 条边）。轴 **90° / 150° / 210°**——90° 法向水平 ⇒ 左右两条竖直边、上下出顶点 = 尖顶朝上，与正向 `HEXAGON_MASK_IMAGE`（顶点极角 −90 + 60k）一致；**改 0/60/120 会得平顶**，且逐像素判据是自洽的（预测跟着轴走），这个错只能对照正向蒙版顶点抓（预检坑 #2）。边心距 `a = ceil4(cos30°) × v = 0.8661v`，**必须向上取整**：round2 的 0.87 让内切半径小 0.4%（预检坑 #3，第一版量到边界整体偏内 3~5px）。条带是**双侧**约束——`needed = max over (视口角 p, 轴法向 u) of |(p−c)·u|`（与 TRIANGLE 半平面的单侧 `−(p−c)·u` 不同），`from = 1.05 × needed / 0.8661`（预检样本 865.01px → 1048.76px；欧氏判据多留 14.7%）。预检 18 帧 × 两档 dsf 洞轮廓 0.000% 不一致、末帧零残留；与 `CIRCLE` reverse 同帧区分度 6.75% / 15.87（t=375 时两者尺寸几乎相同、纯形状差），略高于基线 7.06% / 16.84——首轮范围决策「只接 TRIANGLE」即因此，**2026-11-23 需求方改判都接、连同发版**（知悉量级仍接入，免单独观感验收轮）。
  - **形状族剩余 1 个（`STAR`）**：`mask-size` / `mask-position` 那条路依旧是死的（SVG data-URI 反向要"洞收缩到 0"就必须动它，正是 phase-6 附录四/五排查过的**蒙版层设备像素对齐抖动**病根，当初正是为此才造了静止盒子的洞式方案）。静止盒子绕路对凸多边形已全部打通（v1.23 / v1.24），`STAR` 是唯一**真凹**，平面合成下的构造空间已穷举：`add` 下洞 = 各层透明区**交集**（恒凸）；`intersect` 下洞 = **并集**，但每层只能放单个渐变原语——点三角是 3 约束交集、过中心 5 扇区并集 = **FAN@5**（`bladeCount` 覆盖 4..16，零身份）、外顶点楔形并集会填掉对面凹口；`subtract`（圆盘挖凹口）的凹口是 flank 楔形、用过中心扇区近似会多切中央五边形。根因：凹边是**不过中心**的 flank 直线，linear / conic / radial 原语都过中心或各向同性，拟合不了。维持不接。
  - **`DIAMOND`（v1.16）= 两条对角「洞式条带」默认 `add`**：菱形洞 |dx|+|dy| < v 可写成两条对角条带透明芯的**交集**（max(|dx+dy|, |dx−dy|) = |dx|+|dy|），每条 = `#000 0 calc(S−v−0.5px), transparent …, #000 calc(S+v+0.5px)` 的透明芯条带，add 下透明区 = 两芯交集 = 菱形洞。**roadmap 原猜的 intersect + `@supports` 门控被预检证伪**（intersect 给的是两芯并集 = 八角星洞；add 是默认合成，免门控，"基线降级 = 径向洞"一说作废）。几何：`S = L/2 + (触发点 − 视口中心)·u` 烘进 px 常量（`L = (宽+高)×√2/2`）；`v0 = 四角 (|dx|+|dy|)/√2 的最大值`（菱形盖住视口的充要条件）；`from = 1.05 × v0`、`to = 0`。探针帧证据：菱形洞左顶点精确落在预测位置、四条 45° 直边围绕触发点收缩；与 CIRCLE-reverse 的区分度（5.0–6.4%）与家族自身量级（SQUARE-vs-CIRCLE 正向 1.1–7.2%）相同。
  - **`CURTAIN` 曾被判"做不到"，那是错判，PR3 后翻案**：错在**只试了单渐变**。正向串取补得到的居中透明带被钉在 50%，无论 `r` 收到多负都消不掉（末帧实测 40 全透 + 150 半透 / 6400；过冲与"单渐变两侧板"两种改法都只减小不消除）。换**两层 + 默认 `mask-composite: add`（取最大 alpha）**就干净了：左板 `90deg`、右板 `270deg`，软边都朝内，两板在中央重叠时取 max 而不是相互抵消。`from = -软边`（首帧两板整体在屏外）/ `to = 半屏 + 软边`（两板都越过中线），探针实测首帧 6400/6400 全隐、末帧 0 残留、推进近似线性。**教训：证伪一个方案之前要先穷举构造空间**，"单渐变取补"只是其中一类。
  - **`FAN` 能做的根本原因**：它是**硬边**（`getFanRevealSpec` 的注释就写明软尾会留下永不闭合的淡缝）。透明带 `transparent 0 var` 与实心段 `#000 var step` 共用同一个 var，var→0 时两组 stop 同时归位到 0deg，带子塌成零宽而不留缝。对照实验（三位置探针）：start 6400/6400 全透、mid 3272 半揭、end **0 全透 0 半透** —— 末帧的干净由 start/mid 证明蒙版确实在生效，不是解析失败的假阳性。
  - **`RIPPLE` 反向的两端都不能照抄正向（PR3 实测）**：① 终点必须过冲到 `-前缘宽度`（`(TRAIL + 0.5) × waveWidth`）而不是 0——主峰 α=0.5 取补后仍是 0.5，收到 0 会在中心留一个约半透明圆点（末帧实测 18 个半透明采样点）；只过冲 `-1W` 仍剩 4，过冲整个前缘才归零。② 起点必须去掉正向那个 `2.1 ×` 系数（取 `maxRadius + 前缘` 而非 `2.1 × maxRadius + 前缘`）——那个 2.1 是为**正向**覆盖留的余量，反向用不上；照抄会让透明核先空收掉视口最远角以外那一大段，实测**前 60% 的时间里屏幕毫无变化**。与 SPIRAL 那轮「照抄 CIRCLE 的 2.1」是同一类错误，这次踩的是它的镜像。
  - **`CLOCK_SWEEP` 反向的观感就是当初搁置的「逆时针扫开」**：补集扇形 `[v, 360]` 的边界随 v 从 372 收到 0 是逆时针回退的，所以不必再单开顺/逆参数。它的 `from` 可以直接沿用正向 `to`——conic 覆盖角度不是面积，没有半径余量那段时间要浪费（推进分布 0→7→20→39→49→59→71→91→100%）。12° 软尾镜像到内缘后末帧仍零残留。
  - 正向与反向**共用同一份 stop 生成器**（`rippleStops(waveWidth, invert)`），补集靠 `alpha → 1 - alpha` 落在同一批位置上，单测锁「两串 stop 位置一格不差」，避免两条波带结构各自演化后失配。
  - **`BLINDS` / `SCAN` / `QR_GRID`** 是另一类理由：不是做不到，是 `direction` 已占那根轴，接入会留下重复组合。
- **`reverse` 补接 `SQUARE` / `RECTANGLE` / `CIRCLE_BLUR`（v1.14，P3-7）——「形状族做不到」收窄为「动 `mask-size` / `mask-position` 这条路做不到」**：三个都改用**静止盒子 + 渐变补集**（蒙版盒子完全静止、只动 `REVEAL_VAR`，与 CURTAIN 反向同路数），完全不碰 SVG 蒙版的 `mask-size` / `mask-position`，抖动病根不出现。
  - **SQUARE / RECTANGLE = 四块边缘板 `add`**（默认合成，免 `@supports`）：左 `90deg` / 右 `270deg` / 上 `180deg` / 下 `0deg`，中心掏「触发点 ± 半宽」的洞，触发点偏移烘进 stop 的 px 常量（同 RIPPLE 圆心写法）。端值不照抄任何正向余量：`from = max(halfW, halfH) + 软边`（每块板的斜坡外端恰好出屏，首帧全隐；正向的 1.05 覆盖余量是给末帧 mask-size 的，照抄只会空转）、`to = 0`（相邻板实心段相接、重叠处 `add` 取最大，末帧零残留）。软边 `SHAPE_REVERSE_FEATHER_PX = 24`，与 `CURTAIN_FEATHER_PX` 同值但独立定义（语义一个是幕布、一个是洞边斜坡）。RECTANGLE 的洞按轴归一保持视口比例（不然两轴共用一个 v 会退化成正方形洞、撞 SQUARE 的身份）：归一因子 = (半边 + 软边) / 基准，且**向上舍入**（ceil 到 4 位）——四舍五入偏小时首帧在窄轴漏 0.01px 级淡边（实测踩到，单测穷举锁住）；软边必须留在因子内一起归一，否则 k < 1 的轴漏一段淡边。
  - **CIRCLE_BLUR = 径向洞 + 宽羽化**（机制同 `CIRCLE` reverse 洞式）：羽化半宽取正向 feGaussianBlur 的像素 σ（`blurAmount × 1.2 × 正向终尺寸 / 100`，终尺寸公式与正向几何共用同一函数防漂移；1280 视口默认参数下 ≈142px），让收拢的软边与正向扩散的模糊边观感一致。端值同样两端都不照抄：`from = maxRadius + 羽化`（首帧全透明段恰好盖住视口最远角；正向 `4 × (长边 + 200)` 是 mask-size 的覆盖余量，照抄成起点只会空转）、`to = −羽化`——软边残留用 RIPPLE 反向已验证的**过冲技巧**：主斜坡中点归零时中心 α 仍 < 1（羽化越宽越明显），必须过冲一整段羽化宽让 #000 段从 0 起盖满全屏。
  - 探针取证（jitter-lab，seek 模式 80×80 = 6400 采样点）：三类型首帧 6400/6400 全隐、末帧 6400/6400 零残留、推进单调。引擎矩阵 WebKit（截图判据，`verify-engine.mjs --reverse-types`）与 Firefox（录像取证，`verify-firefox-video.mjs --reverse-types` D 阶段）三类型全绿。
- **Safari 兼容**：只用 mask 动画，不碰 view-transition 伪元素上的 clip-path 和 WAAPI；`will-change: mask-size, mask-position`。
- **duration / easing 变量化注入**：注入的临时 `<style>` 中动画声明一律写
  `animation: <name> var(--theme-switch-duration, 750ms) var(--theme-switch-easing, ease-in-out) both;`
  两个变量定义在同一份样式表的 `:root` 规则里。用户传任意合法 timing-function（`cubic-bezier(...)`、`linear(...)`、`steps(...)`）直接生效，零字符串拼接。说明：点击坐标和蒙版终尺寸是逐次计算的运行时值，仍需插值进 keyframes——变量化只覆盖 duration / easing 两项。
- **样式生命周期**：固定 styleId，注入前先移除旧节点（防快速连点叠加样式），转场结束后 `setTimeout(duration)` 清理。
- **CSP（v1.31，审计 P2-03）**：注入的 `<style>` 是内联样式，严格策略下需要 `style-src 'unsafe-inline'`；页面上已有 `script` / `style` 节点的 `nonce` 属性会被原样复制到注入节点（`resolveStyleNonce`，零配置），因此基于 nonce 的策略可用。每个蒙版是 `mask-image` 引用的内联 SVG data URI，`img-src` 需允许 `data:`。两类被拦下的表现不同：样式被拦只是不播动画（主题照切），`data:` 图片被拦会让该帧蒙版不可用。
- **SSR 安全**：core 全部入口有 `typeof window/document` 守卫；React 侧要求 `'use client'`，Vue composable 天然客户端安全；Svelte 适配仅在 `onMount` 内触碰浏览器 API（服务端 no-op），SvelteKit SSR 安全。
- **非受控持久化**：`localStorage` key 为 `'theme-switch-animation'`（v1.2 修订 #1）。

## 8. 里程碑（v1.1 修订 #4：Phase 2 拆分）

> 2026-09-24 注：Phase 0–6 已全部交付，0.4.0 已发布，本节保留作规划原貌，不再更新。

- **Phase 0**：脚手架——pnpm workspace、tsup、vitest、changesets、CI（lint + typecheck + test + build），theme-switch-animation 包名、exports 与 engines 字段就位。
- **Phase 1**：core——5 种动画类型、CSS 变量化样式注入、降级逻辑；mask 几何计算（四角距离、终尺寸）单测。
- **Phase 2a**：React 适配 + **非受控模式**——先跑通基本动画、localStorage/class 管理、flushSync 渲染。**不含受控协议**。
- **Phase 2b**：**受控模式**——MutationObserver 同步协议（§5.4）+ 与 next-themes 联调。**单独成阶段**：受控同步协议是核心难点，若遇阻不影响 core 与非受控模式的发布；先按 MutationObserver 方案跑通，再评估是否换混合模式。
- **Phase 3**：Vue 适配——转场回调 `async () => { ...; await nextTick() }` 路线，`flush: 'sync'` 作为备案；Vue playground。
- **Phase 4**：Nuxt 模块（`/nuxt` 子路径、`addImportsDir` 自动导入含 core 重导出、`@nuxt/kit` optional peer）+ Next playground 接 next-themes、Nuxt playground 接 @nuxtjs/color-mode 联调 + Vue Promise 回调实测（见 §9 验收 1）。
- **Phase 5**：文档站（每种动画 live demo、双模式说明、两个第三方库接入指南，Firefox 手测说明见 §9 验收 8）→ 发布 0.1.0。

## 9. 验收标准

1. **Vue Promise 回调实测**（Phase 4 硬性）：Vue playground 中 3 秒内连续快击 10 次——无动画错位、无状态不同步、无 skipped-transition 报错、最终 class 与 `isDark` 一致；若失败，切换 `flush: 'sync'` 或手动等待渲染完成后再 resolve 回调，重测通过。
2. **受控 × next-themes 联调**：Next playground 中每次切换的蒙版下都是目标主题截图（不允许"新蒙版展开但底下是旧主题"或白闪）；快速连点后 `resolvedTheme`、`isDark`、`<html>` class 三者一致。
3. **受控 × @nuxtjs/color-mode 联调**：Nuxt playground 默认配置（类名 `dark`）通过；再配一组 `classSuffix: '-mode'` + `darkClassName: 'dark-mode'` 验证可配置性。
4. **降级**：不支持 View Transitions 的环境 → 瞬切且受控/非受控状态均正确；`prefers-reduced-motion: reduce` → 无动画。
5. **SSR**：Next RSC + Nuxt SSR 下无 hydration 报错、无服务端 localStorage 访问。
6. **变量化**：分别传 `cubic-bezier(...)` 与 `linear(...)`，DevTools computed style 确认生效；自定义 duration 生效。
7. **受控协议超时压力测试**（v1.1 修订 #1、v1.2 微调 #2）：在 Chrome DevTools 中开启 CPU 4x/6x throttling + Slow 3G 网络节流，实测 next-themes / color-mode 的 300ms 超时触发频率；若频繁触发，按 §5.4 备选方案改混合模式（库回调内直接改 class + 同步通知外部状态），并重测。
8. **Playwright e2e 矩阵**（v1.1 修订 #5）：**只跑 Chromium 和 WebKit**。理由：Playwright 的 WebKit 引擎与 Safari 存在差异；Firefox 的 View Transitions 自 144 才支持，Playwright 自带的 Firefox 版本可能未默认启用。Firefox 用**真机手动测试**，暂时跳过，并在文档（README + 文档站）注明。（**口径已演进，本条按当时规划保留原文**：Firefox 144+ 支持 View Transitions 后，现行验收走录像取证矩阵——`AGENTS.md`「引擎矩阵」，v1.14–v1.16 各轮均记录「Firefox 录像全绿」。）
9. **Nuxt 自动导入完整性**（v1.1 修订 #2 新增，v1.36 校准）：全新 Nuxt 项目仅加 `modules: ['theme-switch-animation/nuxt']`，6 个自动导入值（`useThemeAnimation` / `ThemeAnimationType` / `ThemeAnimationDirection` / `SKIP_TRANSITION` / `observeThemeClass` / `THEME_STORAGE_KEY`）与 3 个全局类型（`ThemeAnimationType` / `ThemeAnimationDirection` / `ThemeAnimationCellShape`）**无需 import 即可使用且有完整类型提示**。`@nuxt/kit >=3` 全区间提供全局类型：kit ≥3.5.4 走 `addTypeTemplate`（本仓库 playground Nuxt 4 typecheck / `nuxt prepare` 实机覆盖），kit 3.0.0–3.5.3 走 `addTemplate` + `prepare:types` + `vite.vue.script.globalTypeFiles` 兼容注册（由模块单测双分支与最低版本矩阵 kit 3.0.0 真实 `setup` + `tsc` 正反断言覆盖；不宣称 kit 3.0 跑过完整 `nuxt prepare`）。
10. **单测**：mask 几何（四角最大距离、终尺寸）与 v1.6 的属性驱动规格（BLINDS / SCAN / QR_GRID 的起止值、渐变角、平铺尺寸、`@supports` 双层与降级基线）、v1.7 的 RIPPLE 环带（stop 序列与衰减 alpha、波长缩放、末帧实心段覆盖最远角、波源取自触发点）、v1.8 的角度族（conic 串与软尾、`to = 360 + 尾宽` 与视口无关、扇叶周期随 bladeCount 缩放及非整除精度、注册属性分名、守卫互斥）、v1.9 的 CURTAIN（三段对称渐变串、`to = 视口宽 + 2×软边`、四个 direction 取值结果一致、分发命中与守卫互斥）、v1.10 的 reverse（三态校验与非法值回落、`CIRCLE + true` 的洞式 CSS 结构基线（注册属性声明、渐变两侧 stop、静止蒙版盒子、末帧半径收零、无 `z-index`）、`'auto'` 两态分别等于 `false` / `true`、`FAN` / `RIPPLE` / `CLOCK_SWEEP` 反向取补串与端点（RIPPLE 起点去掉 2.1 余量、终点过冲整个前缘）、`CURTAIN` 反向的两层 add 结构与两端软边、补集与正向的 stop 位置一格不差、分发 reverse 位对已接入类型都生效、未接入类型传 `true` 输出不变）、v1.14 的三类型反向（`SQUARE` / `RECTANGLE` 四板 add 串结构与四条 extent、首帧全隐不等式对中心与四角穷举、末帧四板相接覆盖全屏、RECTANGLE 归一因子向上舍入与软边归一、`CIRCLE_BLUR` 径向洞宽羽化串与两端值（起点 = maxRadius + 羽化、终点过冲一整段羽化宽）、羽化随 blurAmount 缩放、未接入的形状族 4 个传 `true` 输出不变）、v1.15 的参数化（`CURTAIN` 的 direction 两轴映射与 reverse 随轴、`QR_GRID` cellSize 缩放平铺周期与软边、圆点格串结构与 `to = ceil(格距 × √2 / 2)` 覆盖数学、`from = -软边` 首帧全隐、direction 静默的结构保证、cellSize / cellShape 非法值回落）、v1.16 的 DIAMOND 反向（对角透明芯条带 add 串结构与两条 S 常量、`from = 1.05 × v0` 端值（v0 = 四角 (|dx|+|dy|)/√2 最大值，不照抄正向 √2×1.05 外接圆余量）、首帧全隐不等式对中心与四角穷举、末帧零残留的结构保证、免 `@supports` / 无 mask-composite、未接入的形状族 3 个传 `true` 输出不变）全覆盖；TS strict 通过。
11. **发布清单**：`npm pack` 内容 = dist（含 nuxt-runtime 目录）+ LICENSE + README；五个子路径（`.` / `./react` / `./vue` / `./nuxt` / `./svelte`）exports 均可解析。
12. **Svelte 适配（v1.28）**：
    - **连点实测**（对齐 §9-1 口径）：Svelte playground 中 3 秒内连续快击 10 次（含 CPU 4x 档位），无状态不同步、无 skipped-transition 未捕获报错，最终 `<html>` class / 按钮文案 / localStorage 三者一致；失败则按 §9-1 同款兜底（仅 Svelte 5 时改用 `flushSync()`）后复测。
    - **SSR**：SvelteKit SSR（或 `svelte/server` render）下无 hydration 报错、服务端无 `localStorage` / `document` 访问。
    - **单测**：`packages/svelte/src/createThemeAnimation.test.ts`（44 例，v1.36 校准）覆盖初始恢复 / 降级 / 转场时序 / 15 类型 keyframes / 连点 / 可配置 / 多实例 / 受控 / 契约不完整告警 / `finished` 等用例（含后补用例，原 v1.28 基线为 43 例）+ `packages/svelte/src/ssr.test.ts`（2 例），共 2 文件 46 例；TS strict 通过。
    - **受控模式**：`isDark` 同时支持布尔（懒读 options）与 `Readable<boolean>` store；`onChange` 与 DOM 同步协议复用 core 的 `waitForThemeSync`。
13. **changeset 完整性（v1.30，P1-01；v1.36 改为增量判定；v1.38 收紧条目内容与分支来源）**：PR 含用户可见改动（触碰 npm 产物或构建：`packages/**`、根 `package.json`、`README.md`、`tsup.config.ts`、`scripts/copy-nuxt-runtime.mjs` 等）时，本 PR 必须相对 merge-base **新增（git 状态 `A`）顶层 `.changeset/*.md` 条目**，且至少一条用 `@changesets/parse` 从 `HEAD` 解析后明确声明根包 `theme-switch-animation` 的 major / minor / patch 发布；私有包条目、`none`、空 frontmatter 与格式错误都不抵扣。从 main 继承的存量 changeset 不抵扣本 PR 的新增要求（同时修复「官方 `changeset status` 按最长路径前缀把 `packages/**` 归给私有内部包、`privatePackages.version: false` 跳过而不 bump 根包」的盲区）。判据按序豁免：① `changeset:skip` 标签（发版 PR、依赖升级 PR 等使用，理由写进 PR 描述）；② **同仓库** `changeset-release/` 分支（由 `PR_SAME_REPOSITORY` 显式提供来源，缺失按 false 处理，fork 不能靠同名分支绕过）；③ `version-consumed` 版本消费（存在顶层 changeset 删除 `D` 且根 `package.json` 版本严格提升，发版 `changeset version` 自动满足，无需打标签）；④ 纯豁免路径（`docs/`、`.github/`、`apps/docs/`、`playgrounds/`、`scripts/`、`assets/` 等，注意 `tsup.config.ts` 与经 postbuild 进入发布目录的 `scripts/copy-nuxt-runtime.mjs` 已移出豁免、属可见构建配置）；⑤ 无豁免且无新增条目时拒绝并列出可见改动文件；⑥ 新增条目存在但未声明根包发布时以 `missing-root-changeset` 拒绝，无法解析时以 `invalid-changeset` 拒绝。仅 `covered` 分支再执行 `changeset status --since=<merge-base>` 校验新增条目 frontmatter 可解析（`changeset status` 在零条目时也 exit 0，不能单独当门禁）。`ci.yml` `pull_request.types` 含 `labeled` / `unlabeled`，打/撤 `changeset:skip` 标签自动重跑门禁；未订阅 `edited`（避免改描述触发全 CI 矩阵重跑），仅改 PR 描述后需手动 rerun job 或推 commit 刷新结果。门禁纯函数层在 `scripts/lib/changeset-coverage.mjs`（单测 `changeset-coverage.test.mjs`），CLI 壳为 `scripts/check-changeset-coverage.mjs`。
14. **真实浏览器证据进 CI（v1.30，P2-01；v1.38 校准清单）**：`ci.yml` 的 `browser-evidence` job 在 Chromium 上跑 `pnpm verify:blur-coverage`、`pnpm verify:reverse-terminal`、`pnpm verify:cross-tab` 与 `node scripts/verify-controlled-attribute.mjs`——blur 要求 15 个视口 / 模糊组合在 t=1 与结算后的整屏 `minAlpha === 1` 且四角 24×24 区块残留为 0；reverse 要求 26 个场景 t=0 整屏 `minAlpha === 0`、t=1 与结算后 `minAlpha === 1`；cross-tab 要求两个独立 Page 的 storage 同步 8 条检查全过（含 `removeItem` / 非法值 / `clear()` 不改主题、无回环）；controlled-attribute 覆盖异步写入、同步写入与永不写入三条路径。判定层（`scripts/lib/frame-metrics.mjs`、`evidence-judge.mjs`、`reverse-terminal-scenario.mjs`、`cross-tab-scenario.mjs`、`controlled-attribute-scenario.mjs`）由 `scripts/**/*.test.mjs` 单测覆盖，CI 只负责真实引擎；Playwright 固定 1.63.0 装在 runner 临时目录。
15. **运行时边界（v1.30，P1-04）**：`domUpdate` 抛错时 `finished` reject 用户异常（浏览器掩盖成 `AbortError` 也一样）；`startViewTransition` 同步抛错时 `runThemeTransition` 不抛同步异常，`domUpdate` 二次失败用 `AggregateError.errors === [引擎错误, domUpdate 错误]`；`duration` 传 2^31 量级时 CSS 变量与清理定时器都截断到 60000ms；`darkClassName` 传含空白 / 空串回落 `dark`，且适配层挂载后改 `darkClassName` 仍按旧 token 切换（React / Vue / Svelte 各有回归测试）；`pnpm build` 的 `dist/index.d.ts` 能看到 `RunThemeTransitionParams` / `RunThemeTransitionResult` / `WaitForThemeSyncOptions`。
16. **CSP nonce（v1.31，P2-03）**：页面里存在 `script[nonce]` / `style[nonce]` 时，转场注入的 `<style>` 带同一 `nonce`；没有凭据时不写空 `nonce` 属性；`resolveStyleNonce` 对空串返回 `undefined`。CI 所有 `uses:` 固定到 40 位 commit SHA（`actions/checkout` / `setup-node` / `pnpm/action-setup` / `upload-artifact`），`release.yml` 的 npm 固定为精确版本而非 `^`。
17. **受控属性暗→亮真实浏览器证据（v1.31，P2-01）**：`ci.yml` 的 `browser-evidence` job 追加 `node scripts/verify-controlled-attribute.mjs`——真实 Chromium 里外部系统只写 `data-theme`（不挂 `dark` class），分三条路径：120ms 后异步写 `light` → 属性真正到位前不得判同步，到位后转场真实播放（`animated=true`、`skipTransition` 0 次、出现 `::view-transition` 动画）；永不写 → 300ms 超时 `synced=false` 并真正跳过（`skipTransition` 被调用、无伪元素动画残留、属性保持 `dark`）；`onChange` 内同步写 → 立即判同步、不白等超时。全程库不改 `class` / `localStorage`。判定层 `scripts/lib/controlled-attribute-scenario.mjs` 由 `scripts/**/*.test.mjs` 单测覆盖（15 例），真实浏览器脚本为 `scripts/verify-controlled-attribute.mjs`（9 条断言）。
18. **最低支持版本矩阵与真实浏览器复验（v1.31，P2-02；v1.36 补强 Nuxt/Svelte 断言）**：新增 `scripts/verify-minimum-versions.mjs`，用 `npm pack` 产出的真实 tarball 在 gitignored `scripts/.verify-evidence/compat-*` 建四个最小工程，实际安装各框架声明的下界而非最新版——React 18.0.0（配 `react-dom` 18.0.0）、Vue 3.0.0、Svelte 4.0.0、`@nuxt/kit` / `@nuxt/schema` 3.0.0。React / Vue / Svelte 做 jsdom 挂载后断言初始标签与 `<html>` class 一致、点击翻转、`localStorage` 持久化、标签跟随状态；**Svelte 4 额外追加真实编译门禁**：在项目内用 Svelte 4 `svelte-check` 对 Svelte 4 文档快速开始 fixture（`playgrounds/svelte/examples-svelte4/quick-start.svelte`，`<script lang="ts">`）断言正例 exit 0、对故意混用 `use:trigger` 与 `onclick={toggleTheme}` 的负例断言 exit ≠0 且诊断指向 `onclick`，并用 `svelte/compiler` `compile()` 断言产物不含 `onclick` 字符串事件属性绑定（实测教训：纯 `<script>` 无 `lang="ts"` 时 Svelte 4 `svelte-check` 不拦 `onclick` 字符串属性，必须 `<script lang="ts">` 才能触发 TS2322）；Markdown 代码块与 fixture 的逐字符一致性另由 `scripts/lib/doc-code-samples.test.mjs` 单测锁定（README 英文/中文与 §6.4 同步）。**Nuxt 3.0.0** 除模块加载与 `getMeta` 外，实际调用模块 `setup({}, mockNuxt)`（用 `@nuxt/kit` 的 `nuxtCtx.set/unset` 注入 mock nuxt），断言 `build.templates` 写入 3 个全局类型模板、`prepare:types` hook 正确注册 `references`、`vite.vue.script.globalTypeFiles` 合并到位、`addImportsDir` 指向 composables，并在最小工程内用项目内 `tsc --strict` 跑「消费 3 个全局类型正例 exit 0 / 错误类型赋值负例 exit ≠0 且含 TS2322」双向断言；**不跑完整 `nuxt prepare` 构建**。CI 复用既有的 Node 22 / 24 双矩阵 `ci` job，在 `Verify package` 后运行该脚本并上传 `compat-minimum-node-<node>` 证据 artifact，不另起单节点 job。矩阵历史实测：WebKit 26.6、Chromium:chrome 159.0.8154.113、Chromium:msedge 159.0.4402.78 各 15 种类型全部推进并结算 ok、报错 0 条；Firefox 155.0 走录像取证全类型通过；证据日志留在 gitignored `scripts/.verify-evidence/`。

19. **字体子集内容哈希 URL 与防残留门禁（v1.37）**：文档站自托管子集字体文件名固定采用内容寻址 `maple-mono-cn-regular.<实际 woff2 字节 SHA-256 前 12 位>.woff2`（输出在 `apps/docs/public/fonts/`），`globals.css` 的 `@font-face src: url(...)` 引用同一哈希 URL——字体字节一变 URL 即变，杜绝固定路径在 `max-age=31536000` 下让回访浏览器把新 `unicode-range` 配到旧缓存 cmap。`pnpm font:subset`（`scripts/build-font-subset.mjs`）在原子写入新哈希字体与新 CSS（`replaceFontSubsetUrl` 只接受 `/fonts/maple-mono-cn-regular.<12位小写hex>.woff2`）后，自动删除同目录下除目标外匹配 `^maple-mono-cn-regular(?:\.[0-9a-f]{12})?\.woff2$` 的旧字体（**不触碰 `OFL.txt` 与其他文件**），重裁确定性且连续两次运行幂等；`BASELINE_FONT.pathInRepo` 保留历史未哈希路径仅供 `git show` 取基线 blob。`pnpm verify:font-subset`（`scripts/verify-font-subset.mjs`）默认从 CSS `src` 提取唯一受管字体 URL 反推字体路径，强制校验「文件名 12 位哈希 == 实际字体 SHA-256 前 12 位」（拒绝未哈希旧名、伪造/不符哈希及 `--font` 与 CSS 文件名不一致），并同时执行原有汉字覆盖、`unicode-range` 与 `cmap` 双向相等、注释统计核对；`checkOutFont !== false`（CLI 与 `apps/docs build` 默认）还须 `out/fonts/<fileName>` 存在且字节与源字体一致、`out/fonts` 无其他受管旧字体残留、`out` 内构建后 `.css` 确实引用该哈希 URL。规则与正负向覆盖在 `scripts/lib/font-subset.test.mjs`（21 例，含临时沙箱 `buildFontSubset` 端到端清理与幂等测试），`apps/docs` `build` 末尾自动全量执行，CI 与 EdgeOne 同源拦截。

20. **reverse 首尾帧真实像素取证（v1.38）**：`pnpm verify:reverse-terminal` 用 Playwright Chromium 对 11 类 reverse 与对应正向各跑一次，并为 CIRCLE / DIAMOND 补大视口四角与偏心触发点，共 26 个场景；取证模式把旧/新层固定为纯黑白，暂停 `::view-transition-new(root)` 的 mask 动画并分别 seek 到 0 与 duration，逐像素要求 t=0 整屏 `minAlpha === 0`（旧主题全可见）、t=1 与结算后整屏 `minAlpha === 1`（任何单像素旧层残留都失败），同时校验 `animated`、`outcome === 'ok'` 与无 pageerror。场景矩阵与像素统计纯函数在 `scripts/lib/reverse-terminal-scenario.mjs`（6 例单测，含非灰度像素与稀疏/非字节缓冲不得假通过），`evidence-judge.mjs` 的 reverse 专用入口强制要求首帧统计，避免未来漏传时静默跳过。浏览器证据落 gitignored `scripts/.verify-evidence/reverse-terminal-<label>.json`，CI `browser-evidence` job 自动执行并上传。

## 10. 修订记录

### v1.38（2026-12-31 全面审计整改，未发版）

1. **审计结论与分批修复边界**：2026-12-30 对发布产物、core/适配层、CI/发布链路、依赖与实机验收做全面审计，确认 5 项需修复问题：M1 开发/构建链 `pnpm audit` 的 15 个 high 依赖告警；M2 reverse 终帧像素证据未覆盖首帧、CLOCK_SWEEP reverse 首帧方向错误且判定层只读红色通道；M3 `test:acceptance` 可由固定端口上的静态假页面骗过全部 8 支脚本。按“先复现、再独立分支修复、PR 检查通过后合并”执行；不新增动画类型、不改公开 API、不发版。

2. **M1 依赖 override 收敛与双口径审计**：`pnpm-workspace.yaml` 将 `tar@7` 收敛到 `^8.2.3`、`node-forge@1` 收敛到 `^1.5.0`、`minimatch@11` 收敛到 `^11.0.25`，锁文件实际解析为 tar 8.2.3 / node-forge 1.6.0 / minimatch 11.0.30。修复前 `pnpm audit --json` 为 15 high / 0 critical，覆盖 esbuild、flat-cache、glob、ip、js-yaml、minimatch、node-forge、tar 等开发/构建链；发布 tarball 依赖口径 `pnpm audit --prod --json` 为 0。修复后完整审计与 `--prod` 审计均为 0。保留最小改动 override 而非无依据全量升级，避免扩大回归面。

3. **M2 五类 reverse 的理论终帧在真实浏览器仍残留旧主题**：审计先用临时 Chromium 探针复现，再修复 `packages/core/src/masks.ts` / `styles.ts`。CIRCLE 的径向洞在 `v=0` 时仍留 0.5px 羽化，改为 `min(var(--theme-switch-radius), 0.5px)`；DIAMOND / HEXAGON 的透明芯条带同步收窄羽化，终帧为零宽；CLOCK_SWEEP 的反向 conic 先补回 `#000 v 360deg` 的完整实心周消除 12 点方向接缝，随后在独立复核中又发现并修正首帧方向——完整梯度改为 `transparent 0 calc(v - min(v,12deg)), #000 calc(v - min(v,12deg)) v, #000 v 360deg`，确保 `v=372` 时新层全隐藏而不是全可见、`v=0` 时新层全可见；TRIANGLE 的三半平面交集在触发点交叉处仍留约 0.58 alpha，透明 stop 再内缩 `TRIANGLE_REVERSE_TERMINAL_BIAS_PX = 1`。正向几何与动画类型不变。

4. **M2 回归取证入库并接入 CI**：新增 `scripts/verify-reverse-terminal.mjs` 与判定层 `scripts/lib/reverse-terminal-scenario.mjs`，把临时探针固化为 26 场景 CI 门禁（11 类 reverse + 11 类正向对照，CIRCLE / DIAMOND 补大视口与偏心触发点），同时覆盖 t=0 首帧与 t=1/结算后终帧；`package.json` 新增 `verify:reverse-terminal`，`.github/workflows/ci.yml` 的 `browser-evidence` 在 CIRCLE_BLUR 后执行并上传证据。每个场景强制检查 t=0 整屏 `minAlpha===0`、t=1 与结算后 `minAlpha===1`，同时校验 `animated`、`outcome === 'ok'` 与无 pageerror。像素判定从单红色通道改为三通道极值（`fromDark=false` 取 `max(R,G,B)`，`fromDark=true` 取 `255-min(R,G,B)`），并补青色/红色非灰度反例；像素缓冲必须是等长 `Uint8Array`，reverse 判定入口强制要求首帧统计，避免异常颜色、稀疏缓冲或未来漏传时假通过。Playwright 导入、Chrome 关闭与 HTTP server 清理纳入 `try/finally`。本机 Chromium 26 场景全过，WebKit 仍以仓库既有 `PW_DIR` 矩阵为准，不把本机缺少可执行文件记成通过。

5. **M3 CDP 验收 fail-closed 与一键自包含 runner**：修复前用静态假页面伪造 `.switch-button`、`data-theme-state`、主题按钮、localStorage 与 `document.startViewTransition`，8 支 CDP 脚本全部假绿，证明固定端口 + DOM 探针不能证明真实 playground。新增 `scripts/run-cdp-acceptance.mjs` 与 `scripts/lib/acceptance-target.mjs`：每轮生成随机 `ACCEPTANCE_BUILD_ID`，构建前向四个 playground 的 `public` 写入临时 marker，动态端口构建/启动 Next、Vue、Svelte、Nuxt 与本机 headless Chrome，按序执行 8 支脚本并可靠清理进程树、profile 与 marker；Windows 下显式 `cmd.exe /d /s /c` 调用 pnpm，避免 `shell:true + args` 的 DEP0190。`scripts/cdp-lib.mjs` 新增 `waitForRuntimeValue` / `assertAcceptanceTarget` / `waitForAcceptanceReady`，要求页面 origin、marker 的 app/buildId 与 DOM readiness 同时匹配；缺少 marker、旧 buildId 或静态假页面一律失败。CDP `send` 对 error/超时拒绝，空 `WebSocket` 不再产生 `undefined.result` 二次异常；`navigatePage` / `reloadPage` 必须等待主 frame 的 `loaderId` 变化，避免导航失败或同页刷新后立刻读到旧 document 而假红/假绿。playgrounds 只新增稳定 `data-theme-state` 状态属性，不改变视觉结构。

6. **验收口径**：根门禁 `pnpm lint` / `typecheck` / `test` / `build`、`pnpm verify:package`、四 playground typecheck、M1 双口径 audit、M2 26 场景首尾帧证据与 M3 完整 `pnpm test:acceptance` 均须通过后合并；历史 `docs/archive/` 报告与既有修订条目不改写。WebKit 实机仍以仓库既有 `PW_DIR` 矩阵为准，不把本机缺少 Playwright WebKit 可执行文件记成通过。

7. **收尾文档校准**：将页首版本、页脚当前状态、`AGENTS.md` 测试文件数与 §9-14 浏览器验收清单同步到 M3 完成后的现状；本次只修正活文档中的当前状态描述，不改写历史修订条目、不改代码行为、不新增 changeset。

8. **changeset 门禁防绕过收尾**：在 `main` 的干净工作树（`6ddb128`）上用纯函数探针确认三个真实绕过：① 可见源码改动 + 仅声明私有包 `@theme-switch-animation/core` 的新增 changeset 被判 `covered`；② fork 把分支命名为 `changeset-release/0.10.0` 即可获得 `release-branch` 豁免；③ 只改 `scripts/copy-nuxt-runtime.mjs` 被判 `exempt-only`，但 postbuild 会把它复制进发布目录 `dist/nuxt-runtime/`。修复前既有 9 例单测全绿，说明缺口在判据而非测试环境。新增开发依赖 `@changesets/parse@1.1.0`，由官方解析器逐条读取 `HEAD:<path>` 的新增顶层 changeset，要求至少一条声明根包 `theme-switch-animation` 的 major / minor / patch；私有包、`none`、空 frontmatter 返回 `missing-root-changeset`，非法 YAML / 非 changeset 文本返回 `invalid-changeset`。`changeset-release/*` 豁免增加 `sameRepository` 来源条件，默认 false，CI 通过 `PR_SAME_REPOSITORY` 显式传入。`scripts/copy-nuxt-runtime.mjs` 加入 `PUBLISH_IMPACTING_SCRIPT_FILES` 显式集合，优先于 `scripts/` 前缀豁免；其余验证、字体与文档脚本仍保持豁免。单测扩为 **17 例**，覆盖三类绕过、major/minor/patch 正例、私包/none/空/畸形负例、同仓与 fork 分支、缺失 provenance 与发布脚本可见性。本轮只改门禁实现、单测、CI 接线与活文档，不进入 npm tarball，不新增 changeset、不需要 `changeset:skip` 标签。

### v1.37（2026-12-25 发版后治理收口）

1. **0.9.0 已发布事实与历史标题口径说明**：本批治理启动前，**`theme-switch-animation@0.9.0` 已完成正式发版与全链路核验**——内容 PR #45（merge commit `1cdb730`）与发版 PR #46（merge commit `2b6dc1775abdbb65b53bad26014193b0b795f6eb`）均走 PR + 全绿检查合入 `main`；轻量 tag `v0.9.0` 指向 `2b6dc17`；`release.yml` run `51765438910` 成功执行 OIDC `npm publish --provenance --access public`（Sigstore 透明日志 `logIndex=4582862346`），npm 官方 registry `dist-tags.latest = "0.9.0"` 且带 `https://slsa.dev/provenance/v1` provenance，GitHub Release `v0.9.0` 由 workflow 自动创建（非草稿）；全新临时目录从官方源安装 `theme-switch-animation@0.9.0` 冒烟通过（21 个 tarball 文件、英文 README 哈希一致、5 个子路径可解析，并在安装产物上复算模糊圆末帧实心半径 ≥ 最远角距离）。按「历史条目原文不改写」规则，下方 `v1.34`–`v1.36` 标题中的「未发版」字样保持当时快照原样，以本条与文末页脚为准。发版后需求方批准一并完成两项治理后续建议（① 文档站字体 URL 内容哈希治理；② `main` 必需检查补上 `changeset coverage` 与 `browser evidence (chromium)`），仓库外 quarantine 旧目录清理不在本次范围内；本轮不改 npm 包内容、不 bump 版本、不发新 npm 版本。
2. **文档站字体改内容哈希文件名（消除回访浏览器一年旧缓存配错 cmap 隐患）**：线上 `https://theme-switch-animation.baiwumm.com/fonts/maple-mono-cn-regular.woff2` 响应头为 `Cache-Control: public, must-revalidate, max-age=31536000`（EdgeOne 对静态字体的 1 年新鲜期缓存，浏览器在新鲜期内默认不回源重验证）。此前文件名固定而内容随文案重裁可变，一旦重裁补入新字或调整字形，`unicode-range` 与 CSS 已更新但固定 URL 对持旧缓存的回访浏览器仍属新鲜命中，会出现「新 CSS 放行该汉字、实际命中旧 cmap 缺字」的回退错位。改为内容哈希命名 `maple-mono-cn-regular.<sha256 前 12 位>.woff2`：本次重裁字节与 v1.36 一致（**110,872 字节 / 549 码点 / 402 区间 / 420 个站点汉字全覆盖**，完整 SHA-256 `ffe9996d1a19f87b6ceb02af4c4d09d00ecc037c3ec25d55a30d1e559e650e83`），产出 `apps/docs/public/fonts/maple-mono-cn-regular.ffe9996d1a19.woff2` 并删除旧 `maple-mono-cn-regular.woff2`（`OFL.txt` 4,394 字节原样保留），`globals.css` 的 `src` 同步改为 `url("/fonts/maple-mono-cn-regular.ffe9996d1a19.woff2")` 并在注释说明哈希防缓存机制。实现与幂等：`font-subset.mjs` 新增 `sha256HexOfBytes` / `buildFontFileName` / `buildFontFileNameForBytes` / `isManagedSubsetFontFileName` / `extractFontSubsetUrl`（每次新建 `RegExp` 避免 `g` 标记 `lastIndex` 状态污染，兼容解析旧未哈希写法以支持首次迁移，缺失或多于一个不同 URL 报错）/ `replaceFontSubsetUrl`（强制目标含 12 位小写 hex、幂等、仅替换唯一 1 处）；`build-font-subset.mjs` 支持 `--font-dir`，原子写新文件与 CSS 后只按受管正则清理旧子集文件，重裁自检传 `checkOutFont: false`（此时 `out` 尚未经下一次 `next build` 同步新 `public` 字体）。实测连续执行两次 `node scripts/build-font-subset.mjs`：第一次清理 1 个旧未哈希文件，第二次清理 **0 个**、`globals.css` 的 SHA-256 前后完全一致（严格幂等）。
3. **字体门禁防残留与内容哈希强绑定补强（含防改后不自洽）**：`verify-font-subset.mjs` 不再写死未哈希字体路径，默认按 `extractFontSubsetUrl(cssText).fileName` 从 `publicDir/fonts` 定位字体（新增 `--public-dir`；显式传 `--font` 时也校验其 basename 与 CSS URL 文件名一致）；新增文件名哈希校验——`parsedFontUrl.fileName` 与字体文件 basename 都必须等于 `buildFontFileName(sha256(fontBuf))`，因此即使所有 HTML/`unicode-range`/`cmap`/`out` 都自洽，只要还是旧未哈希 URL 或文件名 12 位 hex 与内容不符就一律 fail。新增 `checkOutFont`（默认 `true`）核对三件事：`out/fonts/<fileName>` 存在且逐字节等于源字体、`out/fonts` 中无其他受管旧哈希/未哈希字体（防止只重裁没重建 `out` 导致旧字体副本被一起部署）、`out` 下至少一个构建后 `.css` 包含该哈希 URL（防止拿旧 CSS 产物部署而旧 CSS 仍指向旧 URL）。`scripts/lib/font-subset.test.mjs` 由 **10 例扩为 21 例**：`REAL_FONT` 改为从 `REAL_CSS` 解析 URL 动态拼接（避免后续重裁哈希变化导致测试找不到文件）；新增纯函数 4 例（哈希生成与非法输入、受管文件名判断、`extractFontSubsetUrl` 兼容/连续调用/`g` 状态回归与多 URL 拒绝、`replaceFontSubsetUrl` 幂等/只动受管 URL/拒绝未哈希目标与 0 或 2 处匹配）、`buildFontSubset` 隔离临时沙箱测试 1 例（预置旧未哈希与旧哈希字体 + `OFL.txt` + 其他字体，断言只删受管旧文件、保留 `OFL.txt` 与其他文件、二次运行幂等，60s 超时）与 `verifyFontSubset` 全量 `checkOutFont=true` 下的 6 个新增负向（未哈希文件名+URL、假 12 位哈希名、`out` 残留两个旧字体、`out` 构建 CSS 仍引旧 URL、`out` 字体字节不一致或缺失、`--font` 与 CSS 文件名不一致）。本次改动全部落在 `changeset-coverage` 纯豁免路径（`apps/docs/`、`scripts/`、`docs/`、`AGENTS.md`），**不新增 changeset、不改根 `package.json`、不需要 `changeset:skip` 标签**；合入 `main` 后由 `deploy-docs.yml` 将提交镜像到 `docs-release` 触发 EdgeOne 生产构建。
4. **收紧 `main` 必需状态检查（3 项 → 5 项）并深对比验证零副作用**：2026-12-25 先 GET 保存 `main` 完整分支保护快照，再通过 REST `PATCH /repos/baiwumm/theme-switch-animation/branches/main/protection/required_status_checks` 将必需检查改为 **5 项**：`lint / typecheck / test / build (node 22)`、`lint / typecheck / test / build (node 24)`、`CodeQL`（原有 3 项）+ `changeset coverage`、`browser evidence (chromium)`（本次新增 2 项），`checks` 均带对应来源 App（GitHub Actions `app_id=15368`、CodeQL `app_id=57789`），防止无来源同名 check 蒙混。改后重新 GET 全量 protection 做规范化 JSON 深对比，确认除 `required_status_checks.contexts` / `checks` 外**所有字段 100% 不变**：`strict` 仍为 `false`（用户批准的是补两项必需检查，不额外加严为「合并前必须同步最新 main」）、`required_approving_review_count=0`、`enforce_admins=false`、禁止 force push 与删除、`required_linear_history=false`（保留 PR merge commit）；仓库 ruleset `27625032` 复查仍为 `active` 且规则仅为 `deletion`、`non_fast_forward`（bypass 为空）。前置适配性核实：`ci.yml` 的 `on.pull_request` **无 `paths` 过滤**，所有 PR 都触发 workflow；`changeset coverage` job（`name: changeset coverage`）的条件是 `if: github.event_name == 'pull_request'`，在 PR 上必然运行（只挂在 PR 事件上，但作为 PR 必需检查不会卡死，push 到 `main` 不需要它）；`browser evidence (chromium)` job 无 job 级 `if` 过滤，同样在 PR 上必然运行。**历史口径替代声明**：本条替代早期修订条目中的「必过检查（CI 双矩阵 + CodeQL）」及 `AGENTS.md` 旧同款描述（早期条目原文保留不改）；`AGENTS.md` 发布链路已同步写明 5 项必需检查、App 绑定与 `strict=false`。这一改动同时在本轮字体 PR 上接受了实战验证（合并必须 5 项全过）。
5. **本地等价门禁实测数字与本机环境注记**：本机 Node v22.23.2 下，因 pnpm 11 `verify-deps-before-run` 在工作区哈希记录变化（含切换分支或此前 version 变化）时会无视 `npm_config_verify_deps_before_run=false` 先触发 `pnpm install` 并撞上 Windows `fs.symlink(..., 'dir')` 的 `EBADF`，本轮在**零依赖变更、不跑 `pnpm install`** 的前提下，按各包 `package.json` `bin` 入口用 `node` 直接执行与根/文档站 `package.json` 脚本逐字等价的命令：根 `eslint .`（exit 0）、`tsc --noEmit -p tsconfig.json` 与 `tsconfig.node.json`（均 exit 0）、`vitest run` **22 文件 463 例全过**（较 v1.36 的 452 例净增 11 例，全部来自 `font-subset.test.mjs` 10 → 21 例，测试文件总数仍为 22）、`tsup` + `copy-nuxt-runtime.mjs` + `verify-package.mjs`（`npm pack` 清单 21 文件不变，证明字体改动零 npm 包面变化）；文档站 `generate-doc-examples.mjs --check` + `tsc --noEmit`、`biome check .`（44 文件）、`next build` 与完整 `node scripts/verify-font-subset.mjs`（输出 `PASS 字体 maple-mono-cn-regular.ffe9996d1a19.woff2`，`out/fonts` 只有哈希新字体与 `OFL.txt`，构建 CSS 只引用哈希 URL、无未哈希 URL 引用）全部通过。GitHub 操作环境注记：本机 `gh`（Go）不走 Windows 系统代理直连 `api.github.com` 间歇性 TLS handshake timeout，走 `127.0.0.1:7890` 代理时 GitHub 返回 403；改用 `curl.exe --noproxy '*'` 携带 `gh auth token`（仅内存变量传递、不落盘明文）直连 GitHub REST API 稳定（约 0.3s 返回 200），写请求若超时也坚持先 GET 查状态再决定是否重试；`git push` / `git fetch`（SSH 22 端口）始终正常。

### v1.36（未发版，2026-12-25 发版前验收复核收口）

1. **触发背景、历史文件边界与发版口径**：对照 `docs/archive/audit-2026-12-04-report.md` 与 `docs/archive/audit-2026-12-22-remediation-plan.md` 做发版前验收（第一轮验收在四引擎像素取证、跨标签/受控属性、`pnpm test:acceptance` 8/8 均实测通过的基础上，另发现 4 类门禁/字体/示例/文档阻断项与若干可优化点，经需求方确认按建议全部修复）。两份 `docs/archive/` 文件遵守「历史文件保留原名、绝不改写」铁律保持原样——因此 `audit-2026-12-22-remediation-plan.md` 头部「未执行」与全 `[ ]` 是 2026-12-22 当时快照，闭环状态以本条修订记录与 git/PR 历史为准；`v1.34` / `v1.35` 历史条目原文亦不改写。**勘误 v1.34 第 3 条「tarball 无变化」的适用范围**：该结论仅对 PR #45 的第一个 commit `ccd65bd`（P1-03 示例门禁）单独成立；同一分支随后推送的第二个 commit `898aeea`（P2-05 Svelte 5.63 迁移，v1.35）改动了根 `README.md`（在 npm tarball 内）与 `trigger` 公开类型声明（`Action<T, void>`），因此 PR #45 整体相对 `main` **有 tarball 变化**，叠加本轮 `README.md`、`packages/nuxt` 运行时与 `types.ts` 注释改动，PR 门禁要求新增 changeset 完全成立。下版版本号按 `pnpm exec changeset status` 全量计算为 **0.8.0 → 0.9.0（minor）**：分支从 `main` 继承了未消费的 minor `circle-blur-end-coverage` 等共 **12 个 changeset**，不能只看本轮新增 patch 推断为 0.8.1；需求方确认下版按 **0.9.0 minor** 走。
2. **Changeset PR 门禁重构为增量判定（阻断项①）**：实测证伪两条旧假设：① 官方 `changeset status` 按目录最长前缀把 `packages/**` 归给私有包 `@theme-switch-animation/*`，被 `privatePackages.version: false` 跳过而不 bump 根包；② 旧脚本只看分支有没有「任何」changeset 文件，`main` 继承下来的存量条目即可抵扣本 PR 的新增要求。改为纯判定层 `scripts/lib/changeset-coverage.mjs`（配 `changeset-coverage.test.mjs` **9 例单测**）+ CLI 薄壳 `scripts/check-changeset-coverage.mjs`：以相对 merge-base `git diff --diff-filter=A` **新增顶层 `.changeset/*.md`** 为覆盖判据，豁免顺序固定为 `changeset:skip` label → `changeset-release/` 分支 → `version-consumed`（有顶层 changeset 被删 `D` 且根 `package.json` 版本严格提升，使 `changeset version` 发版 PR 无需标签）→ 纯豁免路径（**`tsup.config.ts` 移出豁免**，构建配置变更属可见变更）→ 无豁免拒绝并列出可见文件；仅 `covered` 分支再跑 `changeset status --since=<base>` 校验 frontmatter（零条目 exit 0 故不能单独当门禁）。`.github/workflows/ci.yml` 的 `pull_request.types` 补 `labeled, unlabeled`（打/撤 `changeset:skip` 标签自动重跑），**刻意不订阅 `edited`**（避免改标题/描述重跑全 CI 矩阵；代价是仅改 PR 描述后需手动 rerun job 或推 commit 刷新 `changeset:skip` 判定结果）。`eslint.config.js` ignores 补 `scripts/.verify-engine-out/**`、`scripts/.blur-coverage-out/**`、`scripts/.verify-evidence/**` 三个 gitignored 证据目录（ESLint flat config 不读 `.gitignore`，本机留存探针/解包产物曾导致裸跑 `pnpm lint` 误报上千条）。
3. **字体子集重裁入库并接入构建门禁（阻断项②）**：实测发现 `HEAD` 旧字体（547 码点 / 110,380 字节）相对当前 `apps/docs/out`（29 个 HTML/TXT/_next JS+CSS 文本产物）实际用到的 **420 个汉字缺 7 个**：`元(U+5143)`、`染(U+67D3)`、`渲(U+6E32)`、`触(U+89E6)`、`订(U+8BA2)`、`重(U+91CD)`、`阅(U+9605)`——v1.29 当时「导出 HTML/JS 中的 CJK 无缺字」为真，但因裁剪只靠一次性手工操作、无自动重裁与构建校验，后续文案演进（含已上线文案中的 `元/触` 等）悄悄引入了缺字回退。新增四件工具入库：纯函数 `scripts/lib/font-subset.mjs`（`isCjkCodepoint` 覆盖扩展 A `3400–4DBF`、基本区 `4E00–9FFF`、兼容区 `F900–FAFF` 且不含标点 `U+3000`；`unicode-range` 解析/合并/格式化；受限注释替换）、`scripts/build-font-subset.mjs`（从钉死基线 commit `2e4ba92…` 的 blob `41fafd65…` 读取上游完整字体并核对 SHA-256 `1c268d91…` 与 1,772,496 字节；保留上游全部非汉字字形 + 裁剪后未用汉字剔除，裁剪后断言 `A–Z a–z 0–9` 齐全；临时文件 + `renameSync` 原子写 woff2 与 `globals.css` 后同进程自检）、`scripts/verify-font-subset.mjs`（校验 `out` 全部汉字在 woff2 `cmap` 且在 CSS `unicode-range` 内、`unicode-range` 展开集合与 `cmap` 双向完全相等、注释标准统计行 `当前子集：N 码点，woff2 X 字节` 与实际一致；支持 `--out/--css/--font`，失败 exit 1 并打印三步修复指引）、`scripts/lib/font-subset.test.mjs`（10 例，含不吃前文 CSS 注释的正则回归、扩展 A/兼容汉字裁剪、真实 woff2/CSS 正向与篡改负向）。重裁结果：**549 码点 / 402 个 `unicode-range` 区间 / 110,872 字节**（仅比旧子集 +492 字节、+0.45%，420 个站点汉字 100% 覆盖，7 个缺字全补齐），`cmap`、`unicode-range`、注释统计三方一致；`font-display: optional` 与不 preload 的取舍保持不变。接线：根 `package.json` 新增 `font:subset` / `verify:font-subset`，devDeps 钉 `fontkit@3.1.1` 与 `subset-font@2.10.0`（均只在开发链，不进 `files: ["dist"]` tarball）；`apps/docs` `build` 改为 `pnpm -w run build && next build && node ../../scripts/verify-font-subset.mjs`，CI `Build docs` 与 EdgeOne 部署构建都会自动拦截缺字。CLI 负向实测：篡改 `unicode-range` 并放入未收录的 `龘(U+9F98)` 时 exit 1，准确列出 `cmap` 缺字、`unicode-range` 未放行、woff2 码点未覆盖三类差异。
4. **Svelte 示例四源统一 + 真实 Svelte 4 编译门禁（阻断项③a）**：旧 Svelte 文档示例存在 API/代际混用与多源漂移（如引用并不存在的 `useThemeAnimation` 导出、或把 `use:trigger` 与 `onclick` 混搭）。现拆为两份真实 fixture 并由标记 `<!-- svelte-doc-sample: 5 -->` / `<!-- svelte-doc-sample: 4 -->` 同步到 README 英文、中文 README、`requirements.md` §6.4 与文档站 CodePanel 四源：Svelte 5 fixture `playgrounds/svelte/src/examples/quick-start.svelte`（`createThemeAnimation<HTMLButtonElement>` + `fromAction(trigger)` + `{@attach}` + `onclick`，标 `Svelte 5.29+`）、Svelte 4 fixture `playgrounds/svelte/examples-svelte4/quick-start.svelte`（`createThemeAnimation` + `use:trigger` + `on:click`，标 `Svelte 4`，也覆盖无 `svelte/attachments` 的 Svelte 5.0–5.28）。**关键实测教训**：Svelte 4 fixture 必须用 `<script lang="ts">`——纯 `<script>` 下即使写 `use:trigger onclick={toggleTheme}` 反例，Svelte 4 的 `svelte-check` 也返回 exit 0；而 `lang="ts"` 下能稳定触发 `TS2322`。fixture 放在 `examples-svelte4/` 独立目录避免被 Svelte 5 playground `tsconfig` 误收，且块内不含 TS 专有语法使 Svelte 4 `svelte/compiler` `compile()` 可直接编译。新增 `scripts/lib/doc-code-samples.mjs` 与 `doc-code-samples.test.mjs`（6 例单测，锁定四源标记块与 fixture 逐字符一致、`findSvelteSampleIssues` 无问题、Svelte 5 compiler 可编译及负向篡改检出）。`scripts/generate-doc-examples.mjs`、`code-samples.generated.ts`、`content.ts`（tabs 增 `svelte4`，原 Svelte tab 明确标 `Svelte 5.29+`）、`tab-switch.tsx`（`marks` 补 `svelte4`）全部接线，`apps/docs typecheck` 先跑 `--check` 兜底。最低版本矩阵 `svelte4` 目标追加 3 项检查：Svelte 4.0.0 `compiler.compile()` 产物不含 `"onclick"` 字符串属性、`svelte-check` 正例 exit 0、混搭 `use:trigger` + `onclick` 负例 exit ≠0 且诊断含 `onclick`。同步修正 `finished` rejection 口径（除 `AbortError` 跳过外错误 reject、库内已挂静默 catch 防 `unhandledrejection`、显式 `await` 仍需自行捕获）在英文 README、中文 README 与 §5.3 三处一致（补上了英文 README 此前漏写的 rejection 句），以及 `easing` 非法值与无 `CSS.supports`（SSR/Node 服务端生成 CSS）回落 `ease-in-out` 的中英文 README / `types.ts` JSDoc 精确说明。
5. **Nuxt kit `3.0.0–3.5.3` 全局类型补齐与 Nuxt 文档校准（阻断项③b）**：`addTypeTemplate` 到 `@nuxt/kit` **3.5.4** 才导出，此前 `packages/nuxt/src/index.ts` 对 `<3.5.4` 只跳过全局类型，导致 peer 声明的 `@nuxt/kit >=3` 早期区间缺 3 个全局类型。改为 `import * as kit` + 运行时双分支：kit ≥3.5.4 走原生 `addTypeTemplate`（playground Nuxt 4 `nuxt prepare` 与 typecheck 覆盖）；kit `3.0.0–3.5.3` 走 `addTemplate({ filename: 'types/theme-switch-animation.d.ts' })` + `nuxt.hook('prepare:types')` 去重 push `payload.references` + 合并 `vite.vue.script.globalTypeFiles`，内容同样声明 `ThemeAnimationType` / `ThemeAnimationDirection` / `ThemeAnimationCellShape`（与 `theme-switch-animation/vue` 同名值导出合并）。新增 `packages/nuxt/src/index.test.ts`（2 例双分支单测）与 patch changeset `.changeset/nuxt-kit3-global-types.md`；最低版本矩阵 `nuxt3` 目标（实装 `@nuxt/kit` 3.0.0 + `vue@3.5.13` + `typescript@5.9.3`）用 `kit.nuxtCtx.set/unset` 注入 mock Nuxt 跑真实 `setup({}, mockNuxt)` 并断言 `build.templates`、`prepare:types` `references`、`vite.vue.script.globalTypeFiles`、`addImportsDir`、模板含 3 个全局类型，再用项目内 `tsc --strict` 跑消费 3 个全局类型正例（exit 0，含同名 type/value 合并）与非法方向/格形字面量负例（exit ≠0 且含 `TS2322`）——**不宣称 kit 3.0.0 跑过完整 `nuxt prepare`**（避免早期 Nuxt 全量生成差异造成误判）。文档同步：README 双语与 §9-9 把「6 个自动导入值」（`useThemeAnimation` / `ThemeAnimationType` / `ThemeAnimationDirection` / `SKIP_TRANSITION` / `observeThemeClass` / `THEME_STORAGE_KEY`）与「3 个全局类型」（`ThemeAnimationType` / `ThemeAnimationDirection` / `ThemeAnimationCellShape`）分开列名；§6.3 代码块注明为 kit ≥3.5.4 主路径示意。另 `playgrounds/nuxt/package.json` 补 `"type": "module"` 消除 `NUXT_B5040` 警告（typecheck 实测已无 `NUXT_B5040`，仅剩与本库无关的 `@nuxt/devtools` 启动耗时提示 `NUXT_B8014`）。
6. **其余文档与注释漂移收口（阻断项④与可优化项）**：`docs/next-steps.md` 按 `logo-mask-design.md` §8 补回 LOGO_MASK Design candidate（`§3 Design candidate（未立项，受类型冻结约束）`）：九项推荐口径已于 2026-12-25 确认，按推荐口径①**暂不立项**，受 `animation-roadmap.md` 类型冻结约束，只有需求方解冻并批准立项才进入实现；顶部补 §3 说明，原 §2 外部输入项不变。`docs/animation-roadmap.md` §6 勘误删除「README 自 v1.9 起不再写死数字」的不实自述，写明概览行（`15 animation types, 11 of them support reverse`）、特性清单（`15 mask animations`）与类型表/options 表实际含 15/11 计数、调整时需同步，仅保留门面截图取消的减负项。`packages/core/src/types.ts` 仅改 4 处 JSDoc 注释（`direction` 补 `CURTAIN` 消费方、`easing` 补非法/SSR 回落、`bladeCount` 改述为 `[4,16]` 区间整数），无运行时逻辑变化，仍因进入 tarball `dist/*.d.ts` 记 patch changeset `.changeset/core-option-doc-comments.md`。`pnpm-workspace.yaml` 仅更正 `minimatch` override 注释（安全 override 未动）。`AGENTS.md` 同步测试文件数（`18` → 实测 `22` 个，含 `scripts/lib/*.test.mjs`）、字体两条命令与构建门禁、最低版本矩阵新断言范围、PR changeset 增量门禁与 `labeled`/`unlabeled` 口径；`requirements.md` §9 第 9/12/13/18 条同步（第 12 条明确 Svelte 适配层两测试全路径 `44 + 2 = 46` 例）。
7. **全量发版门禁实测（2026-12-25 本机，Node v22.23.2 / pnpm 11.24.0）**：全部在依赖恢复完成后**不带任何 `NODE_OPTIONS` shim 裸跑**：`pnpm lint` exit 0、`pnpm typecheck` exit 0、`pnpm test` **22 文件 452 例全过**（较 v1.34 的 18 文件 425 例净增 4 文件 27 例 = changeset 门禁 9 + Nuxt 模块 2 + 文档示例 6 + 字体子集 10，数字严丝合缝）、`pnpm build` exit 0、`pnpm verify:package` PASS（`npm pack` 21 文件，五子路径 exports + `nuxt-runtime` 声明齐全、无 `README.zh-CN.md` 混入、Nuxt 声明无短别名泄漏）；`pnpm -C apps/docs typecheck`（含 `generate-doc-examples.mjs --check`）/ `lint`（biome 44 文件）/ `build`（末尾字体验证 PASS：420 站点汉字全覆盖、549 码点 / 402 区间 / 110,872 字节三方一致）全过；五个 playground `typecheck` 全过（Svelte `0 errors and 0 warnings`；Nuxt `.nuxt/types/theme-switch-animation.d.ts` 含 3 个全局类型且无 `NUXT_B5040`）；全量 `node scripts/verify-minimum-versions.mjs` **115.1s 四目标全 PASS**（react18 5 项、vue3 5 项、svelte4 8 项、nuxt3 13 项，证据 `scripts/.verify-evidence/compat-minimum.json`）；`pnpm audit --prod` `No known vulnerabilities found`（exit 0）；`pnpm exec changeset status` 确认 `theme-switch-animation` 为 `0.8.0 → 0.9.0` minor。**不重跑四引擎像素取证的理由**：本轮 `packages/core` 只改 JSDoc 注释（构建产物 JS 零变化）、`packages/nuxt` 只改模块 setup 期类型模板注入，不改变任何 mask 几何或转场运行时行为；第一轮验收在同一提交态上已完成四引擎 CIRCLE_BLUR 末帧 `minAlpha=1`、WebKit/Chrome/Edge 全类型矩阵、Firefox 录像、跨标签与受控属性脚本及 `pnpm test:acceptance` 8/8 全过，证据仍在 gitignored `scripts/.verify-evidence/`。
8. **本机依赖环境异常与仓库外遗留说明（不影响仓库产物，仅作环境事实记录）**：本机 Windows（C: 与 E: NTFS 盘）`fs.symlink(..., 'dir')` 一律报 `EBADF`（Node 22/24/26 均复现），而 pnpm 的 `symlink-dir` 只在 `EPERM` 时回退 `junction`，叠加沙箱文件审计钩子对海量硬链接文件操作放大延迟，导致早期一次中途停止的 `pnpm install --force` 损坏根 `node_modules` 后多次全新离线安装缓慢或链接中断。最终用 `NODE_OPTIONS=--require <临时 junction shim>`（仅 install 阶段注入，把 `dir` symlink 映射为绝对路径 junction）在干净空 `node_modules` 上执行 `pnpm install --frozen-lockfile --prefer-offline` **一次完整成功**（含 esbuild postinstall 与 Nuxt playground `prepare` 均 exit 0、`.modules.yaml` 与 lockfile 一致，随后清除 `NODE_OPTIONS` 跑全部门禁通过）。改名隔离到 `E:\.pnpm-store\v11\tmp\tsa-quarantine-nm-*` 的旧损坏 `node_modules` 因残留目录句柄/权限暂未物理删除，全部位于仓库与 git 工作树之外（包文件多为与 pnpm store 共享的硬链接，不占额外数据块），可在重启或句柄释放后手动清理。全程遵守机器边界：未杀 Zed 主进程、未触碰 `cyber-egg` 服务或占用端口 3000，临时看门狗已全部退出（实测无残留进程、5222/5224/5225/3100/19222 端口均无遗留监听）。所有本轮修复截至记录时**仍在工作区未 commit/push**，须经需求方审阅确认后按 Conventional Commits + `ai-commit-trailer` 规范拆提交推送。

### v1.35（未发版，2026-12-25 P2-05 Svelte 5.63 迁移）

1. **依赖升级**：Svelte 5.61.1 → 5.63.0；根与 `packages/svelte` 保持 `^5.61.1` 声明（锁文件解析 5.63.0），`playgrounds/svelte` 钉 `5.63.0`，`pnpm-lock.yaml` 同步刷新。
2. **弃用语法迁移**：仓库内 8 个 `.svelte` 文件（4 个 playground 组件/示例 + 4 个适配层测试组件）全部迁移：`use:trigger` → `{@attach fromAction(trigger)}`（`fromAction` 来自 `svelte/attachments`，Svelte 5.29+）；`class:` 指令 → `class` 数组/对象写法。适配层 `CreateThemeAnimationResult.trigger` / 实现类型由 `Action<T>` 改为 `Action<T, void>`，使官方 `fromAction(trigger)` 类型兼容；`trigger` 仍返回 `{ destroy }`，Svelte 4 `use:trigger` 运行时兼容保持不变（`scripts/verify-minimum-versions.mjs` 的 Svelte 4.0.0 用例仍用 `use:trigger`）。
3. **文档与 changeset**：根 README 与 `docs/README.zh-CN.md` 的 Svelte 快速开始改为 `fromAction(trigger)` + `{@attach attachTrigger}`，并注明 Svelte 4 继续使用 `use:trigger` / `on:click`；文档站 codePanel 由 fixture 重新生成。新增 patch changeset `.changeset/svelte-5-63-migration.md`（README 与公开 `trigger` 类型面变化，无运行时行为变化）。
4. **验收**：`pnpm -C playgrounds/svelte typecheck` 由 15 warnings 降为 0 errors 0 warnings；`pnpm vitest run packages/svelte/src`（2 文件 46 例）通过且无 action 弃用警告；`node scripts/verify-minimum-versions.mjs --only=svelte4` PASS（Svelte 4.0.0 实装）；根 typecheck / lint / test / build、docs lint / typecheck / build 全绿。无动画类型 / core 运行时行为变化；P2-05 关闭，剩余未完成项仅 P2-2 LOGO_MASK 设计稿待立项与 `docs/next-steps.md` §2 外部真机项。

### v1.34（未发版，2026-12-25 审计 P1-03 示例编译门禁收尾）

1. **P1-03 剩余项完成：可复制示例抽为可编译 fixture**：为五个框架各补一份真实示例，直接放进对应 playground 既有 typecheck 范围：`playgrounds/react/src/examples/quick-start.tsx`、`playgrounds/vue/src/examples/quick-start.vue`、`playgrounds/svelte/src/examples/quick-start.svelte`、`playgrounds/next/examples/controlled-theme-toggle.tsx`（next-themes 受控接线）、`playgrounds/nuxt/examples/nuxt-config.ts` 与 `quick-start.vue`（模块注册、自动导入与函数 ref 桥接）。React / Vue / Svelte / Next / Nuxt 各自 typecheck 均实际编译这些文件；trigger 与受控状态的运行路径仍由五个 playground 与既有实机验收覆盖。
2. **文档站示例不再手写 token 数组**：新增 `scripts/generate-doc-examples.mjs`，从上述 fixture 读取源码并生成 `apps/docs/constants/code-samples.generated.ts`（保留每个 tab 的 output 注释行）；`apps/docs/constants/content.ts` 改为消费生成的 `codeSamples`，删除原手写 token helper 与五份数组；`apps/docs` 的 `typecheck` 先跑生成脚本 `--check`，fixture 改动后忘记重新生成会直接失败。
3. **验收与收尾**：本地五个 playground 的 typecheck 全部通过（Nuxt 含根 build 与 `nuxt prepare`）；`apps/docs` 的 lint / typecheck / build 通过；根 typecheck、test（18 文件 425 例）与 lint（忽略本机 gitignored 验收证据）通过；`node scripts/generate-doc-examples.mjs --check` 通过。`docs/next-steps.md` §1 活动待办按「完成即删」移除（保留编号说明，§2 不变）；`docs/archive/` 历史报告与修复计划保持原样。**本轮不改动画类型（仍 15 种）、不改 core 运行时行为、不改根 README 与根 `package.json`，tarball 无变化，不记 changeset**（改动均在 playgrounds / apps/docs / scripts / docs，属 changeset 门禁自动豁免范围）。
4. **2026-12-22 审计修复计划收尾状态**：计划内可执行项已全部完成；P1-03 五项（旧闭包示例、`useNextThemes` 误名、Vue/Nuxt 模板 ref、触发点措辞、示例编译门禁）全部收口。未完成的仅剩非本轮可执行事项：P2-2 LOGO_MASK 仍为设计稿、待立项决策；P2-05 Svelte 5.61.1→5.63.0 迁移按 v1.31 决策暂缓另立项；P2-02 的 OS 整屏缩放与 Safari / iOS 真机排查按计划留在 `docs/next-steps.md` §2 等外部反馈，不计入已完成。

### v1.33（未发版，2026-12-25 审计修复完成度复核与文档校准）

1. **2026-12-22 审计修复完成度复核**：按修复计划逐项核对当前 `main`：P0-01～P0-04（CIRCLE_BLUR 末帧覆盖、受控属性暗→亮、跨标签同步、Svelte 受控状态与动态订阅）、P1-01（changeset 门禁）、P1-02（活文档 / README / roadmap 主体漂移）、P1-04（运行时边界与三个公开类型）、P2-01～P2-04（浏览器证据、最低版本矩阵、CSP / 供应链、文档站复制按钮 / OFL / 字体子集化）均已完成；P2-05 的 Vite / Vue 工具链四项已完成，Svelte 5.61.1→5.63.0 按 v1.31 决策暂缓、迁移另立项；P2-2 按 §6 设计候选只产出设计稿（v1.32），仍未立项、未新增动画类型；P2-02 的 OS 缩放与 Safari / iOS 真机仍按计划留在 `docs/next-steps.md` §2 等待外部反馈，不计入已完成。**P1-03 示例修复此前漏项**：`docs/README.zh-CN.md` 仍保留 `toggleTheme(); await finished` 旧闭包示例与不存在的 `useNextThemes()`，文档站 Vue / Nuxt 示例仍引用未定义的 `setTrigger`，且示例未抽成可编译 fixture、未纳入 typecheck；本轮已修正文档示例文字与文案，仍余示例编译门禁一项，登记在 `docs/next-steps.md` §1。另：v1.29 第 5 条与 §9 第 14 条曾把「证据脚本判定层 + CI 真实浏览器验收」标为 P1-03，实为修复计划 P2-01；历史修订条目按只增不改保留，以本条为准。

2. **本次文档漂移修正（2026-12-25）**：`docs/README.zh-CN.md` React 快速开始改为直接点击示例并说明 `finished` 需在重渲染后读取；受控示例 `useNextThemes()` 改为 `useTheme()`；中英 README 的 Nuxt 自动导入清单补 `ThemeAnimationDirection`；`apps/docs/constants/content.ts` 的 Vue / Nuxt 示例补齐 `setTrigger` 桥接函数；`docs/next-steps.md` Safari 清单与文档站画廊 / 五个 playground 的「点击位置」改为「触发元素中心（未绑定时为 viewport）」。未改写 `docs/archive/` 与历史审计报告。

3. **P2-04 线上部署复验（2026-12-25）**：合并 PR #42 后 `deploy-docs.yml` run `51714454755` 成功镜像 `docs-release`；线上确认新 CSS、`font-display: optional`、无字体 preload、字体 110,380 bytes；真实 Chrome 缓存命中时 `Maple Mono CN` 覆盖拉丁与范围内中文，范围外 `丁`（U+4E01）→ Microsoft YaHei、`𠀀`（U+20000）→ SimSun-ExtB；无缓存首访因 optional 块期回退系统字体（与 v1.31 第 6 条记录一致）。v1.31 第 6 条中「未覆盖真实 EdgeOne」的边界已补上线上实测。

### v1.32（未发版，2026-12-25 P2-2 设计稿）

1. **P2-2 LOGO_MASK 消毒规则设计稿（启动期，未立项）**：新增 `docs/logo-mask-design.md`（草案，见本版第 2 条推荐口径；是否立项另定）。要点：输入白名单只收 `<path d>` / `<polygon points>` / `viewBox`，其余元素、属性、节点类型与实体一律整体拒绝（fail-closed）；自建最小白名单文法解析器，不做 DOM/HTML 解析，值逐 token 校验后由固定模板重新合成并 `encodeURIComponent` 进 data URI；内切半径取 `getBBox` 实测紧包围盒（`q = min(w,h)/max(w,h)`，`endSize = ceil(2 × 1.05 × maxRadius / q)`），测量不可用时退化到外接方框实心蒙版兜底；§6 列出专项单测清单，§8 列出推荐决策。**本轮只写设计稿并提交讨论：不改 `ThemeAnimationType`（仍 15 种）、不改 core、不改历史审计报告、不记 changeset**（纯 `docs/` 改动不进 npm tarball）。`docs/next-steps.md` §1 的 P2-2 启动期待办按「完成即删」关闭，`docs/animation-roadmap.md` §3 P2-2 状态改为「设计草案及 9 项推荐口径已出，待立项决策」；后续是否解冻与实现另按 requirements §10 立项。本地验证：docs lint / typecheck / build、根 typecheck / test（425 例）通过；PR CI 结果见对应 PR。

2. **P2-2 设计稿 9 项推荐口径确认（2026-12-25，仍不立项）**：确认 `docs/logo-mask-design.md` §8 九项推荐：① 暂不立项、不新增类型，若后续解冻获批优先作为既有形状族类型的自定义轮廓选项而非第 16 个类型；② 只收单段 SVG 字符串 + 自建白名单解析器，v1 不接受结构化对象，不放行 `xmlns` / XML 声明 / `width` / `height` / `fill` 等非白名单内容；③ 非法输入 fail-closed 后静默回落 `CIRCLE`（既有类型选项则回落该类型默认轮廓），不抛同步异常、不改无动画直切，开发态 `warn` 一次且不回显原文；④ 保留 `getBBox` 紧包围盒 + q 主路径，并加 `isPointInFill` 强制中心覆盖校验（圆心 + `0.5r` / `0.98r` × 32 方向，`r = q × side / 2`），任一失败或 API 不可用即降级外接方框，校验是实用守卫而非数学证明，v1 不增加调用方显式内切半径参数；⑤ 外接方框兜底采用外接正方形实心蒙版并复用 `SQUARE` / `getSquareMaskGeometry`，不做 `RECTANGLE` 宽高比分支；⑥ 继续拒绝 `fill-rule="evenodd"` 及其他属性，兼容 evenodd 另立修订；⑦ v1 不接入 `reverse` / `direction`；⑧ 限额采用 §4.4 初值；⑨ v1 不做缓存。本轮仍只更新设计稿与活文档，未立项、未改 core、`ThemeAnimationType` 仍 15 种、不记 changeset。

### v1.31（未发版，2026-12-24 审计修复分支 P2）

> 承接 v1.30：P2 按修复计划 §3 分批推进。

1. **P2-03 CSP 与供应链固定**：`injectAnimationStyle` 增加 `nonce` 参数、新增 `resolveStyleNonce(doc)`（读 `script[nonce]` / `style[nonce]` 的 property 与 attribute，空串视为无凭据），`runThemeTransition` 注入前自动沿用——基于 nonce 的严格策略零配置可用；测试覆盖「带 nonce 写入 `<style>`」「无凭据不写空属性」「空 nonce 回落 `undefined`」。文档面：中英 README 新增 CSP 节（`style-src 'unsafe-inline'` 或 nonce、`img-src data:`、两类拦截各自的表现），requirements §7 同步。`.github/workflows/*.yml` 的 `uses:` 全部固定到 40 位 commit SHA（`actions/checkout` v7 `3d3c42e…`、`setup-node` v7 `8fccf15…`、`pnpm/action-setup` v6 `73e4699…`、`upload-artifact` v4 `ea165f8…`），`release.yml` 的 npm 由 `^11.5.1` 固定为 `11.21.3`（Trusted Publishing 的 OIDC 行为随小版本变化）。理由：此前内联 `<style>` 在严格 CSP 下会被静默丢弃、表现为「点击无动画」，而 workflow 与 npm 用浮动版本等于把发布链路交给上游漂移。
2. **P2-04 复制按钮回退**：`CopyButton` 的 `execCommand('copy')` 返回布尔值此前被忽略——浏览器实际未写入（CSP / 只读文档 / 权限拒绝）时仍显示「已复制」。改为两条路径只有真正成功才置成功态，`execCommand` 抛错也按失败处理，失败保持原样让用户重试；`aria-live` 与 1.4s 复位不变。
3. **P2-04 字体许可**：Maple Mono 的 OFL-1.1 原文随字体发布到 `apps/docs/public/fonts/OFL.txt`（静态导出会带进 `apps/docs/out/fonts/`，之前只署名、不带许可文本，属合规缺口）。字体分片/子集化已在同日后续完成（见第 6 条），`docs/next-steps.md` §3 待办关闭。
4. **P2-05 依赖小批升级**：Vite 8.4.4→8.4.5、`@vitejs/plugin-vue` 6.1.1→6.1.2、Vue 3.5.47→3.5.48、`vue-tsc` 3.4.3→3.4.4（vue / nuxt 两个 playground 同步）。**Svelte 5.61.1→5.63.0 暂缓**：实测 5.63 把 `use:` action 与 `class:` 指令标成弃用，playground 的 `ThemeButton` / `ControlledDemo` 立刻多出 14 条 `svelte-check` 警告（0 errors 仍在，但会污染基线）；`svelte` 因此钉死 `5.61.1`（去掉 `^`），迁移到 `{@attach}` / `class` 对象写法另立项。锁文件随之刷新（`pnpm update` 尊重 `^` 范围，无需改范围）。
5. **P2-01 受控属性暗→亮真实浏览器证据**：审计 2.2 的纯 `data-theme` 假同步此前只有单测兜底。新增 `scripts/verify-controlled-attribute.mjs`（判定层 `scripts/lib/controlled-attribute-scenario.mjs`，15 例 vitest；真实脚本 9 条断言）：外部系统只写 `data-theme`（无 `dark` class）——① 120ms 后异步写 `light`：属性到位前不判同步，之后转场真实播放（`animated=true`、`skipTransition` 0 次、`::view-transition` 动画出现）；② 永不写：300ms 超时 `synced=false` 并真正跳过（`skipTransition` 被调用、无伪元素动画残留、`data-theme` 保持 `dark`）；③ `onChange` 内同步写：立即判同步、不白等超时。全程库不碰 `class` / `localStorage`。接进 `ci.yml` 的 `browser-evidence` job（`node scripts/verify-controlled-attribute.mjs --engine=chromium`，证据 JSON 进 artifact），并写入 `AGENTS.md` 引擎矩阵命令表。红-绿验证：把 `packages/core/src/controlled-sync.ts` 临时换回 P0-02 修复前的判定（`7991f37`），新探针 exit 1、3 条 FAIL 并复现 `synced:true / attrAtUpdate:dark` 的 0ms 假同步；恢复后 9 条全 PASS。**不把 8 支 CDP acceptance 全量搬进 CI**：它们要 Next 产物 + 本机 Chrome 调试端口 + Svelte 预览服务，成本高且脆弱；CI 的 `browser-evidence` 已承担三支 Playwright 证据（末帧覆盖 / 跨标签同步 / 受控属性），全量 acceptance 仍按 `AGENTS.md`「实机验收」在本机执行。

6. **P2-04 文档站字体子集化（先量后改）**：用静态产物 + 首屏无探针污染的 CDP 脚本，在四档网络下做 5 轮交错基线对比——local / broadband（10Mbps、40ms）/ fast3g（1.6Mbps、150ms）/ slow4g（0.9Mbps、150ms），每轮交替执行顺序取中位数。改前：单文件 woff2 1,772,496 bytes（`unicode-range` 覆盖 U+4E00–9FFF 全区）且 preload，字体请求 High 优先级在首屏与 CSS/JS 争带宽，broadband / fast3g / slow4g 到达约 1.70s / 10.0s / 17.5s，FCP 后换字 FOUT 5/5。改后：从 6893 字形按导出页实际用字（`apps/docs/out` 的 index / 404 / _not-found HTML + `_next` JS 字符 + 原字体自带的非 CJK 字符）裁剪为 **547 字形（418 CJK）→ 110,380 bytes（-93.8%）**，`unicode-range` 由子集字符集精确生成（400 个区间，547/547 无多余/缺失，导出 HTML/JS 中的 CJK 无缺字）；继续单体而不拆拉丁 + 中文——首屏同时含两种文字，拆分总字节不变（拉丁约 6.5KB + 中文约 104KB）且在不同 `font-display` 下会混排，只裁首屏字又无法在慢网保证无 FOUT。`font-display` 由 `swap` 改 `optional`：swap 子集在 fast3g / slow4g 仍在 FCP 后 2.0–3.3s 到达、FOUT 5/5；optional 慢网首次访问直接定格系统回退字体、无换字（FOUT 0/5），本机 / 缓存命中仍用 Maple。**preload 按实测移除（不是只删 preload）**：在子集 + optional 下保留 preload 时 fast3g / slow4g 中位 LCP 比基线高约 60–70ms（与主资源争带宽），去掉后四档中位 LCP 全部低于基线；`layout.tsx` 不再调用 `preload()`。**同口径结果（基线 → 改后，5 轮中位数）**：字体 transferSize 1,772,796 → 110,680 bytes（页面 JS/CSS+字体约 1,951KB → 329KB）；LCP local 240→192ms、broadband 532→352ms、fast3g 768→660ms、slow4g 924→848ms；字体请求起点 local 15→38ms、broadband 74→181ms、fast3g 182→518ms、slow4g 189→692ms，结束点 22→39ms / 1700→420ms / 9995→2035ms / 17509→3328ms；CLS 全部 ≤0.0032 且改后为 0。范围外回退：CDP `CSS.getPlatformFontsForNode` 实测在 Maple 命中轮次拉丁与中文均为 `Maple Mono CN`（自定义字体），范围外 `𠀀` → `SimSun-ExtB`（系统）、被裁掉的 `丁` → 系统 NSimSun（基线为 Maple），回退正常。**剩余风险 / 边界**：慢网首次访问只显示系统字体、缓存命中后才用 Maple；本机 5 轮中 1 轮因 optional 100ms 块期竞争回退系统字体（其余 4 轮 Maple）；未覆盖真实 EdgeOne HTTP/2/3 与真机 Safari / Firefox；新增文案用到 `unicode-range` 外汉字时需按同一口径重生成子集并同步 `globals.css` 的范围。证据落 gitignored `scripts/.verify-evidence/font-clean-series4-*.json` 与 `font-tools/`。

7. **P2-02 最低支持版本矩阵与真实浏览器复验**：新增 `scripts/verify-minimum-versions.mjs`。审计指出 CI 的试验场只跑各框架最新版，最低 peer 兼容此前靠静态推断；脚本改为 `npm pack` 出真实发布 tarball，分别为 React 18.0.0 + `react-dom` 18.0.0、Vue 3.0.0、Svelte 4.0.0、`@nuxt/kit` 3.0.0 + `@nuxt/schema` 3.0.0 建立最小工程、安装 tarball、esbuild 打包后在 jsdom 实跑。本机结果：四目标全部通过（22.4s）；前三个分别验证挂载/实例化、初始标签与 class、点击翻转、`localStorage` 持久化、标签跟随；Nuxt 验证默认导出可调用、`defineNuxtModule` 归一化入口存在、`getMeta().name` 与 `configKey` 保留。**过程中修复 `packages/nuxt/src/index.ts`**：`addTypeTemplate` 到 kit 3.5.4 才导出，原先静态具名导入会让 peer 声明的 >=3 早期版本在链接阶段抛错；改用命名空间读取并在 setup 中检查类型，早期 3.x 正常加载基础模块与 meta、跳过全局类型补充，开发态 `console.warn` 提示升级（生产静默）。新增 patch changeset `.changeset/nuxt-kit-minimum-compat.md`。脚本边角：`--only` 遇未知目标抛错并以非零退出，而非空跑报成功；`--keep-tmp` / `--keepTmp` 都保留现场；Node 21+ 只读 `navigator` getter 的报错在探针内跳过。`ci.yml` 的既有 `ci` job（Node 22 / 24 矩阵）在 `Verify package` 后运行矩阵并上传 `compat-minimum-node-<node>` artifact；不新增单节点 job。本地门禁 `pnpm lint` / `typecheck` / `test`（18 文件 425 例）/ `build` / `verify:package` 全绿；CI 的 Node 22 / 24 两 job 亦全绿。**真实浏览器复验**：WebKit 26.6、Chromium:chrome 159.0.8154.113、Chromium:msedge 159.0.4402.78 各跑全类型，逐类档位单调推进并落到终态、报错 0 条；Firefox 155.0 因截图判据在 Firefox 失效而走录像取证：收起与扩散两个方向的合成器都在动画期间绘制了蒙版中间态，暂停后按确定性时间表 seek 的档位序列单调推进，逐类型探针全部通过。证据为 gitignored `scripts/.verify-evidence/engine-{webkit,chrome,msedge}.log`、`firefox-video-alltypes.log`、`compat-minimum.json`。**未覆盖边界**：Nuxt 最低版只到模块加载与 `getMeta`，不宣称完整 `nuxt prepare` / 类型自动导入；OS 整屏缩放与 Safari / iOS 真机仍待外部环境触发，未记为已验。

### v1.30（未发版，2026-12-24 审计修复分支 P1）

> 承接 v1.29：本轮 P1 在 `fix/audit-2026-12-22-p1` 分支逐项提交，按修复计划 §2 顺序；历史审计报告与修复计划归档不改写。

1. **P1-01 changeset 完整性**：新增 `scripts/check-changeset-coverage.mjs` 与 `ci.yml` 的 `changeset coverage` job（仅 PR 触发）。changesets v3.2.0 实测：零待消费条目时 `changeset status` 输出空 `Packages to be bumped:` 且 exit 0，所以门禁主体是「可见改动 vs `.changeset/*.md` 条目数」，CLI 只负责校验条目可解析；豁免面按「不进 npm tarball」划（`docs/`、`.github/`、`apps/docs/`、`playgrounds/`、`scripts/`、`assets/` 与工程配置），发版 PR / 依赖升级 PR 以 `changeset:skip` 标签豁免。为 `ba1c499` 补 `patch` changeset（`MaskGeometry` / `QrGridMaskSpec` 公开 re-export，类型面，运行时字节不变）。文档面：`.changeset/README.md` 与 `release.yml` 头注释把「直推 main」改为「发版 commit 走 PR 合进 main → 合并后在 main 顶端打轻量 tag」，并去掉写死的 `@changesets/cli@3.0.2`（版本以 lockfile 为准）。验证：无 changeset 的有代码探针分支 exit 1 并列出可见文件；docs-only 探针 exit 0 跳过；本分支 4 条既有 + 1 条新增条目通过。

### v1.29（未发版，2026-12-22 审计修复分支）

> 本条目随 `fix/audit-2026-12-22` 分支的修复提交逐项累加；修复计划见 `docs/archive/audit-2026-12-22-remediation-plan.md`（历史报告与计划归档不改写）。

1. **P0-01 CIRCLE_BLUR 末帧覆盖（§7）**：终尺寸由 `min(8000, max(4×(长边+200), 2.5×maxRadius))` 改为「最远角距离 + 3σ 模糊实心余量」与旧观感下限 `min(4×(长边+200), 8000)` 取大，`BLUR_MAX_MASK_SIZE` 由 8000 调整为 16384 且不再静默截断覆盖（冲突时先降有效模糊强度，纯圆都放不下时突破尺寸上限，无 3σ 实心核的极端模糊退化为不模糊圆）。新增导出 `getBlurCircleEndState` / `getBlurCircleSolidRadius` / `BLUR_CIRCLE_RADIUS_RATIO` / `BLUR_OPAQUE_SIGMA_FACTOR`（类型 `BlurCircleEndState`），反向羽化改用同一函数的有效 `stdDeviation × endSize / 100`。新增 `scripts/verify-blur-coverage.mjs` 做真实浏览器 `t=1` 末帧 alpha 取证。理由：旧公式在 800×600 角落只给名义半径 1000 = 最远角距离（圆边 α≈0.5），实测四角残留最大 132/255；1920×1080 角落与 4000×3000 实测 minAlpha 0.125 / 0。
2. **P0-02 属性受控暗→亮假同步（§5.3 / §5.4）**：`waitForThemeSync` 事实源判定由「class 符合目标 **或** 属性符合目标」改为**无冲突才确认**：所有已存在的已知主题属性（`data-theme` / `data-color-mode` / `data-mode`）值必须与目标相符（任一冲突即继续等，哪怕缺 dark class），切亮时 dark class 仍挂在 `<html>` 上也算未达成。同步修正 requirements §5.3 / §5.4 与 React / Vue / Svelte 注释里"任意 `data-*` 变化即完成""超时也 resolve"的过期描述。
3. **P0-03 跨标签页同步（§5.3）**：`observeThemeClass` 的 `storage` 处理器由「仅回读本页 class」改为按策略应用 `event.newValue`——校验 `storageArea` 与 `key` 后把 `'dark'` / `'light'` 写入本页 `<html>` class（不回写 localStorage，不制造跨标签回环），并同步回读通知观察者（与 MutationObserver 去重）；`removeItem` / `clear()` / 非法与未知主题值不改本页 class、保持当前主题。删除 `uncontrolled.test.ts` 中"收到 storage 事件后仍保持 false、再由测试手工加 class"的错误断言；新增 `scripts/verify-cross-tab.mjs` 用同一浏览器上下文里的两个独立 Page 验收（测试不触碰目标页 class）。
4. **P0-04 Svelte 受控状态与动态订阅（§5.3）**：`createThemeAnimation` 受控返回值不再在点击时 `isDark.set(next)` 乐观覆盖，改由外部 `options.isDark` / `Readable<boolean>` store 派生——`onChange` 空操作或抛错时 `$isDark` 保持外部真值，抛错经 `finished` 拒绝（库内已挂静默 catch，不产生未处理 rejection）。动态订阅统一由 `syncFromExternal` 幂等重建（`onMount` 建立/清理，组件 `afterUpdate` 恒生效；50ms 兜底轮询只在**拦不住**的受控源上启用——只读 getter（Svelte 5 `$props()` / 纯 getter）、冻结对象、Proxy trap 回滚，普通可变对象由 `isDark` / `onChange` 字段描述符拦截在赋值当拍同步、不挂空转定时器，卸载恢复原描述符），支持 boolean→store、store→boolean、store→新 store（旧 store 退订不泄漏）与受控↔非受控切换（非受控恢复 `observeThemeClass` 镜像 class 与 storage 写入）。`onMount` 之外的 `afterUpdate` 用 `try/catch` 保护，SSR / 组件外直接调用安全。Svelte playground 新增 `ControlledDemo.svelte` 演示外部拒绝更新、抛错与独立修改外部状态。
5. **P1-03 证据脚本判定层 + CI 真实浏览器验收**：把 `verify-engine` 的亮度 / 分桶 / 单调判定抽到 `scripts/lib/frame-metrics.mjs`、`verify-blur-coverage` 的末帧判据抽到 `scripts/lib/evidence-judge.mjs`（严格 `minAlpha === 1`）、`verify-cross-tab` 的判定顺序抽到 `scripts/lib/cross-tab-scenario.mjs`，各自带 `.test.mjs`（vitest 新增 `scripts` project，10 例；假双 tab 状态机能复现「缺 class 即成功」与回环）；新增 `browser-evidence` job（build 后跑两支证据脚本，证据 JSON 落 artifact），证据脚本的浏览器依赖不再依赖本机临时安装。理由：这三处判据此前只存在于脚本内联代码里，改动无人回归，P0-01/P0-03 的验收口径随时可能被顺手放宽。
6. **P1-04 运行时边界（§5.2 / §7）**：五项一起修——① `runThemeTransition` 的回调异常与浏览器掩盖的 `AbortError` 解耦：`domUpdate` 抛错后 `finished` reject 的是用户异常（不再因 Chromium 把回调 rejection 结算成 AbortError 而被静默）；② `darkClassName` 限定单 class token（含空白 / 空串回落 `dark`）并在 React / Vue / Svelte 适配层**挂载时锁定**（观察器、挂载恢复、toggle 共用同一 token，`options` 里换成新值需重挂载），否则观察器盯旧 class、toggle 改新 class 会永久失步；③ `duration` 新增 `MAX_ANIMATION_DURATION = 60000` 与 `sanitizeDuration`（core 与 CSS 生成器同源），超出上限截断——`setTimeout` 延迟是 32 位整数，超过 2^31-1 立即触发会让样式在动画中途被清理；④ `startViewTransition` 同步抛错不再同步 throw，而是返回 `{ animated: false, finished }`（`domUpdate` 二次失败用 `AggregateError` 同时保留两个原因），适配层的 `finished = runThemeTransition(...)` 不再可能被同步异常打断；⑤ 公开 `RunThemeTransitionParams` / `RunThemeTransitionResult` / `WaitForThemeSyncOptions` 三个类型。行为变化补 patch changeset 与双语 README 说明。

### v1.28（2026-12-17）

Svelte 框架接入并随 0.8.0 发版（分支 `feat/svelte-adapter` 合并为 PR #31；评估期临时文档 `svelte-integration-evaluation.md` 已按 2026-12-17 需求方约定于发版后删除，结论 / 决策 / 验收结果归档于此）。评估结论：**可行，core 零改动**——适配层复用 core 的转场编排、受控同步协议与降级语义，成本与 Vue 适配层同级（约 170 行 vs Vue 172 行）。

1. **决策（需求方 2026-12-17 拍板）**：新增 `theme-switch-animation/svelte` 子路径，支持 Svelte 4+（含 SvelteKit）。**D1 路线 = A**：store + action 纯 ESM 适配层，不发布 runes 源码——现有 tsup 发布管线不变（esbuild 不识别 runes，`.svelte.js` 只能原样发布由消费方编译器处理，会限定 Svelte 5+ 且破坏 dts 内联 / verify-package 模型）；Svelte 官方打包口径明确「纯 store 库用 `default` export 条件即可，不需要 `svelte` 条件」。**D2 peer 范围 = `svelte >=4`**：文档以 Svelte 5 语法为主、注明 Svelte 4 用 `on:click`；转场等待用 `await tick()`（Svelte 4 无 `flushSync`，Svelte 5 正常模式 `tick()` 末尾即 `flushSync()`；服务端 `tick` / `onMount` 均为 no-op）。**D3 受控 `isDark`**：布尔按懒读 options（getter 对象 / 可变对象 / Svelte 5 `$props()` 对象），额外接受 `Readable<boolean>` store（`$isDark` 自动跟随外部状态）。**D4**：配 `playgrounds/svelte` + `scripts/cdp-svelte-rapid.mjs` 连点验收。
2. **API 与实现**：`createThemeAnimation(options)` 返回 `{ trigger, toggleTheme, isDark, finished }`——`trigger` 为 action（`use:trigger`，卸载时清空引用）；`isDark` / `finished` 为 `Readable` store；`onMount` 返回清理函数（不引 `onDestroy`）；非受控语义、受控同步协议（`waitForThemeSync`）、降级、多实例 / 跨标签页同步全部复用 core，**core 零改动**。
3. **里程碑**：M1 适配层 + 单测（`packages/svelte`、`tsup.config.ts`、`vitest.config.ts`、根 devDeps）→ M2 发布面（根 `package.json` `./svelte` exports + optional peer + changeset minor）→ M3 playground + CDP 连点脚本 + CI typecheck 行 → M4 文档 / 门面 + 发版（minor → 0.8.0）。§8 按 2026-09-24 注保持规划原貌，不再更新。
4. **验收与发版**：见 §9-12；门禁四件套（354 例单测）+ `verify:package` + docs typecheck / lint / build + 五 playground typecheck + 实机连点验收（基线 + CPU 4x）通过。补充 **Svelte 4.2.20 冒烟**（临时目录，未入库）：SSR 导入、非受控挂载 / 点击切换 / 写回 `localStorage`、受控 `Readable<boolean>` store 初始读取与 `onChange` 回调均通过——日常 CI 仍只跑 5.61.1，`>=4` 兼容性按 API 面 + 冒烟保证，SvelteKit SSR 与 Svelte 5 实验性 async 模式未实测。发版 commit（`chore(release): 发布 0.8.0`）并入本 PR 一次合并（避免单独发版 PR 多一次 `docs-release` 镜像与文档站构建）；随后轻量 tag `v0.8.0` 触发 release workflow 发布 npm。
5. **实施要点 / 偏差**：单测 `createThemeAnimation.test.ts`（32 例）+ `ssr.test.ts`（2 例）；`vitest.config.ts` 用 `test.projects` 拆 `svelte` / `svelte-ssr`（`svelteTesting()` 的 browser 条件全局生效会弄红 React 受控 3 例）；`trigger` 返回 `{ destroy }` 卸载清引用（不追求 Svelte 5.29+ `{@attach}`）；`pnpm-workspace.yaml` `trustPolicyExclude` 加 `chokidar@4.0.3`（`svelte-check@4.8.1` 传递依赖 `no-downgrade`，仅本地工具链）；文档漂移复核修复 `scripts/copy-nuxt-runtime.mjs` 手写入口清单漏列 `svelte.d.ts`（改从 `package.json` exports 推导，并在 `verify-package.mjs` 增加声明泄漏断言），同步 hero 框架计数 4 → 5、`layout.tsx` keywords、GitHub 模板、`SECURITY.md`、CI 注释。

### v1.27（2026-12-05）

1. **2026-12-04 审计整改全部完成并归档**：原计划 39 项 + 最终文档漂移复核 P3-21 + 推送后新告警 P1-7，共 **41/41** 完成；`docs/archive/audit-remediation-plan.md` 已归档并保留原文件名。范围覆盖 Nuxt 运行时声明白名单、`finished` 错误语义、文档与快速开始样例、core 输入校验与受控同步、React/Vue 观察器生命周期、CI 与发布产物断言、文档站 strict/性能/无障碍、验收脚本可信度、CDP 生命周期、缓存 LRU、pnpm/工程配置清理及 Dependabot 告警。**未新增动画类型，未执行发版**；累积 changeset 留待维护者决定消费时机。
2. **验证与远端结果**：320 个单测、lint/typecheck/build/verify:package、docs typecheck/lint/build、7 个 acceptance 脚本、WebKit/Chrome/Firefox 引擎矩阵均通过；推送后 CI Node 22/24 双矩阵、CodeQL 与 EdgeOne 文档部署通过，Dependabot open 告警清零。P1-7 处理的 `cross-spawn` / `minimatch` / `node-forge` / `terser` 均为构建期传递依赖，发布包零运行时依赖不变。
3. **文档同步**：README Vue 快速开始补显式导入；AGENTS/CONTRIBUTING 同步根 typecheck 覆盖工程配置；审计报告与计划的归档链接、活文档枚举同步更新。历史审计报告与历史修订记录不改写。

### v1.26（2026-12-05）

1. **审计整改 P2-4：存档文档的现状描述校准**：`docs/animation-roadmap.md` 的 §3 是候选池执行存档，本次只更新其中仍描述“当前行为”的两行——CURTAIN 自 v1.15 起消费 `direction` 控制开合轴、`reverse` 实际接入面为 11 类；各候选的历史状态与撤回结论不改写。同步修正 `masks.ts` 中仍称 CURTAIN 未接入 reverse 的旧注释、正文与 CI 注释里的 jsdom 30（现为 31）、以及类型专属参数计数（现为 6）。历史修订记录保持原样，本次校准另记于此。

### v1.25（2026-11-23）

仓库安全面与依赖批：**开启 GitHub Code scanning（Default setup）**、首扫 5 条告警全部处置、3 条 Dependabot PR 经聚合分支并批。**无 `packages/` 产物语义变化**（dev 依赖刷新，发布包零运行时依赖不变），随 0.7.0 同批发版。

1. **Code scanning 开启（需求方 2026-11-23 要求，参照 `baiwumm/token-usage` 同款）**：Default setup（仓库托管，不落 workflow 文件，与 ci / deploy-docs / release 三条现有 workflow 零冲突）——languages = actions + javascript + javascript-typescript + typescript、query suite default、每周定时、standard runner；公共仓库免费。触发面 = push main + 碰代码的 PR + 周定。首扫 5 条告警，处置如下（#1/#5 修复后随下次 push 自动关闭）：
   - **js/bad-tag-filter（high，`apps/docs/components/code-block.tsx:65`）→ 修复**：Prism vue 语法的 `</script>` 正则补 `\s*` 容忍 `</script >` 变体。用途是自撰文档片段高亮、无远程输入面，低危顺手清零。
   - **actions/missing-workflow-permissions（medium，`ci.yml:14`）→ 修复**：显式 `permissions: contents: read`（纯读流程）。
   - **js/bad-code-sanitization（medium ×3，`scripts/jitter-lab/run.mjs:484/516`）→ dismiss（false positive）**：本地开发工具（不进发布包，发布白名单不含 `scripts/`）；CLI 参数经 `JSON.stringify` 转义后嵌入 CDP evaluate 表达式，序列化即充分转义；sink 是脚本自行拉起的本机 Chrome 调试端口，无远程输入面。REST 端点（PATCH alerts）只收 `state` / `dismissed_reason` 两键，不支持附评——处置理由以本条为准。
2. **3 条 Dependabot PR 并批（#14 / #15 / #16）**：为避免多次 push 触发 EdgeOne 文档站部署，走聚合分支 `chore/p3-11-batch`（承 P3-11 三笔 + 告警修复 + 依赖批），一次合并进 main = 一次部署（AGENTS.md「仍然攒批」惯例，同 PR #13 先例）。内容：jsdom 30 → **31**（跨 major，vitest 环境）、@types/node 24 → **26**（跨 major，apps/docs + playgrounds/next）、16 包 semver 内组批（#14）。均为 dev 侧，发布包零运行时依赖不变。
3. **锁文件冲突的并集收敛（踩坑记录）**：三条分支都改 `pnpm-lock.yaml`，按 #14 → #16 → #15 序合并；#16 冲突取对方侧时**覆盖过 #14 的组批刷新**（对方锁文件基于旧 main 生成）——用 `pnpm up -r <16 包名>` 按 manifest 语义范围重新落齐，落点比 Dependabot 取证时更新但仍在原范围内（如 vue 3.5.45 → 3.5.46），`playgrounds/vue` 的 spec 随 `^3.5.42 → ^3.5.46`、其余 devDep spec 由 `pnpm up` 重写为与锁文件一致（均为良性改写）。`pnpm install --frozen-lockfile` 通过 = CI 同口径成立。**教训：多条 Dependabot 锁文件分支并批时，manifest 改动分支的锁文件冲突侧不要直接取，先并完再整体 `pnpm up -r` 收敛。**
4. **biome 2.6.8（#14 组批带入）新诊断即修**：新增 `lint/correctness/noComponentHookFactories` 打中画廊 `IcoShape` 工厂——改模块级 `ShapeIcon`（points 走 props）+ 5 个调用点改模块级箭头（组件身份仍在模块级创建一次，语义等价），`apps/docs lint` 保持常绿。
5. **社区规范文件补齐（需求方 2026-11-23 提出，参照 `baiwumm/token-usage` 同款改写）**：新增 `CODE_OF_CONDUCT.md`（Contributor Covenant 2.1 官方原文 + 中文说明，举报邮箱 me@baiwumm.com）与 `CONTRIBUTING.md`（单维护者协作口径：AGENTS.md 为唯一规范出处、门禁四件套同 CI、发布包零运行时依赖、AI trailer 必带、安全走 advisory 私密报告；issue 引导指向既有表单）。**修正**：issue 表单早已存在（`90f7a28`，bug 表单字段贴本仓库：版本 / 引擎 / animationType / 相关选项 / reverse / 复现步骤，blank issues 已关）——首查用 `ls` 漏了 `.github` 隐藏目录、社区面板 API 的 `issue_template` 键也未识别到目录态，实际缺的只有 PR 模板；本轮补 `.github/PULL_REQUEST_TEMPLATE.md`（一致性真源检查单：两条硬约束 / 预检门槛 / 文档同步 / verify:package / 零运行时依赖 / trailer / 决策记录）。至此 GitHub 社区规范面板各项齐备（issue_template 键随合并到 main 后由 GitHub 重新识别）。**同日追加：开启 GitHub Discussions**（此前关闭，issue 表单 `config.yml` 的注释早预留了「开了再加 Q&A」这一步）——默认六分类就位，补 `.github/DISCUSSION_TEMPLATE/q-a.yml`（使用问题：库版本 / 问题分区 / 复现，接文档站与检索确认）与 `ideas.yml`（想法：先述问题再述方案，必勾「读过 roadmap §4 不做清单」——类型冻结下的想法是需求方重启评估的输入，不是开工承诺）；issue 表单 contact_links 补 Q&A / Ideas 两个入口，CONTRIBUTING 的「大改动先讨论」改指 Ideas 分类。show-and-tell 分类未配模板，待有真实内容再加。
6. **README 双语瘦身（需求方 2026-11-23 决定）**：移除中文版「从 0.1.x 升级（0.2.0 破坏性变更）」「从 0.3.x 升级（0.4.0 破坏性变更）」两节（旧版破坏性变更的迁移记录归 CHANGELOG.md 与 git 历史，README 不再承载版本史）；顺带清掉 EN 侧指向中文版迁移章节的失效链接、类型表里 `CIRCLE_REVERT` 的历史注脚。AGENTS.md「README 双语」约定的迁移史表述同步改写。两文件审计：reverse 接入面计数（11）、options 全集（含 6 个类型专属参数的默认与区间）、行为契约、语言切换绝对链接均一致；EN 按约定保持精简骨架（机制段、iframe 记账等只在中文全文）。**发版前全仓核对补漏**：AGENTS.md 门面清单点名的 `apps/docs/constants/site.ts` SEO 描述（hero / features 之外的第四处计数）在前两轮接入面批里两轮都漏更（仍写 9 种），已改 11 种——教训：门面批量同步要按清单逐处核（hero / features / **site.ts** / 画廊 / playgrounds），不能靠 grep 计数词覆盖常量文件。发版前终检再抓到 AGENTS.md 首段仍写「接入 9 类」（该文件每会话加载进上下文，漏更成本高于普通文档），一并修正为 11 类。
7. **GitHub 仓配置收口（需求方 2026-11-23 批准）**：main 开启分支保护——必须走 PR、必过检查（CI 双矩阵 + CodeQL）、禁止 force push 与分支删除；审批数 0、管理员可越权应急、不要求线性历史（保留聚合 merge commit）。连带影响：**发版 commit 同样走 PR**（AGENTS.md 发布链路已记）。**勘误**：此前记的「发版 commit 不触发第二次部署」不成立——`deploy-docs.yml` 的路径过滤含 `package.json`，单独为发版开 PR 再合一次 = 多镜像一次 `docs-release`、多一次文档站构建；故发版 commit（`changeset version` 产物）直接并入聚合分支、随 PR #17 一次合并。另将仓库 Actions 默认 GITHUB_TOKEN 权限收紧为 read（三条 workflow 各自声明权限，不受影响）。secret scanning 有效性检查 / 非提供方模式 / 自动删头分支维持与 token-usage 同姿态（关）。
8. **0.7.0 发版（v1.21 先例口径）**：发版 commit（`346dc12`）并入聚合分支后随 PR #17 一次合并（merge commit `2de2cc70`）——一次 main 推送 = 一次 CI + 一次 `docs-release` 镜像（run `45126496602` success），三条 Dependabot PR（#14 / #15 / #16）经提交可达自动记为 MERGED。tag `v0.7.0`（轻量）打在 main 顶端，release run `45126606441` 全绿：tag 校验（version 一致 + 在 main 上 + changeset 已消费）/ lint / typecheck / test（308）/ build / verify:package / `npm publish --provenance`（SLSA predicate 实测挂上）/ GitHub Release 正文取 CHANGELOG 0.7.0 段。npm 官方源 `--prefer-online` 实测 `latest = 0.7.0`（packument 延迟约 1.5 分钟）。本地 main 已对齐 `2de2cc70`，聚合分支与三条 dependabot 头分支已清。
9. **闸门**：聚合分支上门禁四件套（308 单测）+ `verify:package` + apps/docs 与四 playground typecheck / lint 全绿；聚合 PR 合并后 CI 双矩阵复验。

### v1.24（2026-11-23）

`reverse` 补接第四批（roadmap P3-11 补全）：`HEXAGON`，接入面 10 → 11。**范围决策修订（需求方 2026-11-23）**：推翻 v1.23 的「只接 TRIANGLE」，改判 TRIANGLE + HEXAGON 都接、完成后连同发版（0.7.0）；HEXAGON 免单独观感验收轮（预检证据 + 与 TRIANGLE 同构造类）。

1. **预检沿用**：HEXAGON 候选构造在 v1.23 同一份预检（2026-11-20，`docs/archive/p3-11-reverse-precheck.md`）里已逐像素取证——18 帧 × 两档 dsf 洞轮廓 0.000% 不一致、末帧零残留，本轮零新增预检成本。首轮未接的唯一理由是与 `CIRCLE` 同帧区分度 6.75% / 15.87（t=375 时尺寸几乎相同、纯形状差），略高于基线 DIAMOND vs CIRCLE 7.06% / 16.84；需求方知悉该量级仍决定接入，属观感权威的范围取舍，非技术风险。
2. **构造**：三条透明芯条带默认 `add`（透明区 = 交集 = 六边形，免 `@supports`）——与 DIAMOND 条带同类。轴 = **90° / 150° / 210°**：90° 法向水平 ⇒ 左右两条竖直边、上下出顶点 = 尖顶朝上，与正向 `HEXAGON_MASK_IMAGE`（顶点极角 −90 + 60k）一致；**轴取 0/60/120 会得平顶六边形**，且逐像素判据是自洽的（预测跟着轴走、抓不到），只能对照正向蒙版顶点（预检坑 #2）。边心距 `a = ceil4(cos30°) × v = 0.8661v`，**向上**取整——round2 的 0.87 让内切半径小 0.4%、吃掉覆盖余量（预检坑 #3，第一版实测边界整体偏内 3~5px，改 0.8661 后 0.000%）。±0.5px AA 斜坡同 DIAMOND；v→0 三芯各自塌成过触发点的线，交集收缩为交叉点亚像素斜坡（预检末帧旧主题像素 = 0）。
3. **needed 的双侧性（与 TRIANGLE 半平面的关键差异）**：条带透明 ⇔ `|(p−c)·u| < v×k`，是**双侧**约束——`needed = max over (视口角 p, 轴法向 u) of |(p−c)·u|`；TRIANGLE 的半平面只有单侧 `−(p−c)·u`。预检报告 §3.4 那行公式字面上只写了单侧，实现按双侧取绝对值（预检样本 needed 865.01px 本身就来自 +865.00 那侧——A=210 轴在 (0,800) 角的投影），`from = 1.05 × needed / 0.8661 = 1048.76px`。欧氏外接圆判据对六边形多留 14.7%（起手空转 125ms → 240ms），照抄正向 `HEXAGON_COVERAGE_FACTOR`（√2×1.05 外接圆边长）同理只空转。
4. **STAR 的可行性评估（需求方 2026-11-23 要求评估后定夺）——结论：不可行，维持不做**。平面合成下的构造空间穷举：① `add`（默认）下洞 = 各层透明区的**交集**，交集恒为凸集，凹轮廓表达不出来；② `intersect`（QR_GRID 先例）下洞 = **并集**，但每层只能放单个渐变原语（半平面 / 条带 / 过中心扇区 / 圆盘）——星形的 5 个点三角是「两条 flank + 一条内弦」3 约束的交集，单层表达不了；过中心的 5 扇区并集就是 **FAN@5**（`bladeCount` 本来就覆盖 4..16，零身份、撞约束 4）；以外顶点为 apex 的楔形并集会把对面凹口填掉；③ `subtract`（圆盘挖 5 个凹口）的凹口是两条 flank 线夹的楔形（2 约束交集），也不是单层原语——用过中心扇区近似会多切中央五边形（中腔被挖空、洞变形）。根因：**凹边是不过中心的 flank 直线**，linear / conic / radial 三种 CSS 渐变原语都过中心或各向同性，拟合不了它。`mask-size` / `mask-position` 那条路依旧封着（设备像素对齐抖动病根）。roadmap §4 那行已按此收窄为 STAR 专属。
5. **验收线**：门禁四件套（306 单测）+ `verify:package` + `test:acceptance` + 引擎矩阵（WebKit + Firefox 录像，`--reverse-types=triangle,hexagon` 口子沿用 v1.14）。文档站画廊 HEXAGON 卡挂 `Reverse` 三档控件；README 双语 / hero / features / 四 playground 的计数与文案本轮一并同步（接入面 10 → 11）。
6. **发版**：本修订随 0.7.0 发版（changeset `hexagon-reverse` 与 v1.23 的 `triangle-reverse` 一并消费，minor）；tag 流程与 npm 验收口径见 v1.21 先例。

### v1.23（2026-11-23）

`reverse` 补接第三批（roadmap P3-11）：`TRIANGLE`，接入面 9 → 10。**范围决策（需求方 2026-11-23）**：只接 `TRIANGLE`——`HEXAGON` 技术同样过关但与 `CIRCLE` 观感区分度不足，未接。

1. **预检先行（P3-9 确立的门槛沿用，2026-11-20 完成）**：一次性脚本 `scripts/jitter-lab/precheck-p311.mjs`（落地后已删，复跑方式见归档报告）在同一个 Chrome 会话、同一时间轴抓 7 个候选——已发布实现（CIRCLE / DIAMOND / SQUARE reverse）做基线、TRIANGLE / HEXAGON 候选、两个欧氏判据反例（量化"照抄正向尺寸"的代价）。判据沿用 P3-9 / P3-10 口径：首末帧逐像素、洞轮廓与几何预测逐像素比对（±1.5px / ±3px 两档容差）、12 射线支撑函数、可见比例单调、起手空转、同帧区分度。
2. **构造**：三个半平面默认 `add`（透明区 = 交集 = 三角形，免 `@supports`）——与 DIAMOND 的洞式条带同一构造类，**凸多边形 = 半平面/条带的交集**。轴 = 三条边的内法向 0° / 120° / 240°（顶点朝上，与正向 `TRIANGLE_MASK_IMAGE` 顶点极角 −90/30/150 一致）；层 = `linear-gradient(Adeg, #000 0 calc(S−v×0.5−0.5px), transparent calc(S−v×0.5+0.5px))`；内切半径 `a = v×0.5`（外接圆 = 2a，与正向 `TRIANGLE_CIRCUMRADIUS_FACTOR` 的 2 倍关系同源）；±0.5px AA 斜坡同 DIAMOND（不用 `SHAPE_REVERSE_FEATHER_PX`——24px 软边在 120° 顶点处互相吃掉）。三内法向之和为零向量 ⇒ v=0 时透明半平面交集为空，末帧零残留（触发点交叉处亚像素斜坡与 DIAMOND / CIRCLE reverse 中心像素同类容忍）。
3. **`from` 推导（预检踩过的最深的坑）**：`needed = max over (视口角 p, 内法向 u_i) of −(p−c)·u_i`（洞盖满视口的充要条件——每条边的法向偏移都超过该边最靠外的视口角）、`from = 1.05 × needed / 0.5`、`to = 0`。两个反例都被预检量化：符号反写（`max +(p−c)·u`，算出的是"角在多远之外"）放大 10% 以上；照抄正向欧氏外接圆判据（`getMaxRadiusToCorners` 系）多留 ~12%，起手空转 125ms → 240ms（32% 时长画面完全静止，RIPPLE 反向同类教训）。1.05 余量 ≈ 125ms 起手空转是 CIRCLE / DIAMOND reverse 的既有基线，非新增缺陷。
4. **证据**：18 帧 × dsf 1/2 洞轮廓与几何预测 0.000% 不一致（不一致点距边界最远 0px）、12 射线支撑误差 ≤1.8px（dsf=1）/ ≤1.0px（dsf=2）、可见比例逐帧单调、首帧整屏旧主题 / 末帧整屏新主题（逐像素计数）；与 DIAMOND reverse 同帧区分度 17.65% / 42.06，远超基线 DIAMOND vs CIRCLE 7.06% / 16.84（TRIANGLE 外接圆 = 2×内切半径，同刻半径天然更大，边移动速度已对齐其他族）。HEXAGON 候选同样逐像素过关（区分度 6.75% / 15.87——t=375 时与 CIRCLE 尺寸几乎相同，纯形状差），**范围决策据此只接 TRIANGLE**，HEXAGON 的构造参数（`k = ceil4(cos30°) = 0.8661`、轴 90/150/210 保尖顶朝上）记档在 roadmap §3 P3-11 备将来取用。帧证据归档 `docs/archive/p3-11-reverse-precheck.md`（历史报告，不改写）。
5. **错理由修正（v1.14 / v1.16 翻案边界的再修正）**：roadmap §4 与本文 §7 原记「形状族其余 3 个做不到无副作用（斜线轮廓无静止盒子绕路）」对凸多边形**不成立**——真正的分界是**凸 vs 凹**。`HEXAGON` / `STAR` 维持不接的理由已改写（区分度不足 / 真凹无半平面构造），`STAR` 判定本身不变；`mask-size` / `mask-position` 那条路的封禁不变。
6. **验收线**：门禁四件套 + `verify:package` + `test:acceptance` + 引擎矩阵（WebKit + Firefox 录像取证，`--reverse-types=TRIANGLE` 口子沿用 v1.14）。文档站画廊 TRIANGLE 卡挂 `Reverse` 三档控件；README 双语 / hero / features / 四 playground 的计数与文案本轮一并同步（接入面 9 → 10）。**需求方观感验收 2026-11-23 通过**（文档站画廊 TRIANGLE 卡 reverse 三档实机过目；P3-7 / P3-8 / P3-10 同款收口口径）。

### v1.22（2026-11-03）

行尾策略固化。**无产物变化、无版本号变动，不记 changeset**（`.gitattributes` 不进 tarball）。

1. **起因（上一轮实测现象）**：biome 存量收敛报"修 20 文件"，但 `git add` 后仅 3 文件有真实入库 diff——根因链：`core.autocrlf=true`（本机 Windows）+ 仓库无 `.gitattributes` + biome 默认 `lineEnding: lf`。工作树检出产 CRLF，biome 把 CRLF→LF 计为 format 修改；而 git 提交时的 autocrlf 规范化又把 LF 写回与库内一致的 blob，于是 16 个文件"改了又等于没改"。库内 blob 本来就是全 LF（`git add --renormalize .` 实测**零内容文件变化**，暂存仅 `.gitattributes` 自身），本次固化防的是未来检出/编辑器造成的行尾漂移与 biome 误判复发。
2. **落地**：根 `.gitattributes` = `* text=auto eol=lf` + 已知二进制类型（png / jpg / mp4 / woff2）显式 `binary`。提交 `3bbbc2e`，已推 main。
3. **闸门**：根 `lint` / `typecheck` / `test`（12 文件 294 例）/ `build` / `verify:package` + apps/docs 的 `lint` / `typecheck` / `build` 全绿（行尾改动未触碰任何源文件，docs build 静态导出正常）。本次 push 触发 CI run `41617948275` **双矩阵全绿**——盯防时 gh 撞上 GitHub API 匿名限流（失效 token 回落匿名通道，60 次/小时），改走浏览器看板确认（Status: Success，Node 22 / 24 各 1m9s）。
4. **AGENTS.md 核对**：无行尾相关误导性表述，未动。

### v1.21（2026-11-03）

**0.6.0 发版**（v1.20 类型导出清理落地），全链路实测通过。

1. **链路事实**：`pnpm changeset version` 消费唯一 changeset（diff 仅 `package.json` / `CHANGELOG.md` / 删该 changeset，无连带 bump）→ 提交 `945cf4a`（`chore(release): 0.6.0`）→ push main → CI run `41615627955` 双矩阵（Node 22 / 24）全绿，**新增的「Typecheck docs & playgrounds」步在真实 runner 首次运行即绿** → tag `v0.6.0` → release run `41615872389` 全 13 步绿（OIDC Trusted Publishing 发布 + GitHub Release 建成）。
2. **npm 验收**：官方 registry `npm view theme-switch-animation version --registry=https://registry.npmjs.org --prefer-online` = `0.6.0`（packument 延迟实测约 2 分钟；**本机默认 registry 是 npmmirror 镜像，验收必须显式指定官方源**——镜像侧同步更慢，首轮查到 0.5.1 是镜像滞后不是发布失败）。`npm pack` 取回真实 tarball 核对：四子路径（`.` / `react` / `vue` / `nuxt`）+ `nuxt-runtime` + LICENSE + README 齐；`dist/index.d.ts` 中 11 个被收回类型在 export 列表逐一核对为 0 命中。
3. **文档站上线**：EdgeOne 随 push main 自动重建，线上 FAQ 已含新文案（"0.5.0 起 CURTAIN 也消费 direction……开合轴"），旧文案已不存在。取证坑：FAQ 在客户端 chunk 而非 HTML 直出，且 Invoke-WebRequest 默认 Latin-1 解码会把 UTF-8 中文变成乱码导致误判"未上线"——**探针必须按 UTF-8 解码、并搜 chunk 而非 HTML**。
4. **changeset 状态**：`.changeset/` 已归零（release.yml 的未消费校验通过即证据）。
5. **闸门**：发版链路内 release.yml 重跑了 lint / typecheck / test / build / verify:package 全绿；本地同口径此前已绿。

### v1.20（2026-11-03）

类型导出清理（需求方定性"重构遗留"，批准删除）。**未发版**，changeset 已备、待下次 `changeset version` 消费为 **minor 0.6.0**。

1. **从公开入口收回 11 个零消费类型导出**：`ShapeAnimationType`、`MaskGeometry`、`Point`、`QrGridMaskSpec`、`Size`、`BuildAnimationCSSParams`、`DomUpdateResult`、`RunThemeTransitionParams`、`RunThemeTransitionResult`、`StoredTheme`、`WaitForThemeSyncOptions`。删前逐一 `git grep -w` 复核（`packages/` + `apps/docs` + `playgrounds/` + `scripts/` + 测试），确认仓内零消费。11 个定义全部**保留**——它们仍是公开/内部函数的参数或返回值签名（如 `getCircleMaskGeometry(): MaskGeometry`、`runThemeTransition(params: RunThemeTransitionParams)`），删定义会删坏实现；收回的只是 `packages/core/src/index.ts` 的 `export type` 再导出。react / vue / nuxt 子路径本就只 re-export 公开 API 类型，零改动。
2. **产物形态变化（实测 `pnpm build` 后核）**：`dist/index.d.ts` 不再按名导出这 11 个类型；其中 `MaskGeometry` / `QrGridMaskSpec` / `BuildAnimationCSSParams` 等仍以非导出 interface 存在于 d.ts 内（作为 `buildAnimationCSS` 等公开函数签名的结构类型），消费者推断不受影响，仅失去按名 `import type` 的能力。运行时 mjs 产物逐字节不变（纯类型面）。
3. **破坏性承载方式**：0.x 阶段按 minor 承载 breaking（沿 0.2.0 删四向类型、0.4.0 删 `CIRCLE_REVERT` 先例），changeset `.changeset/remove-unused-type-exports.md` 记 minor 并列明名单与迁移含义。
4. **闸门**：`lint` / `typecheck` / `test`（12 文件 294 例）/ `build` / `verify:package` 全绿，`apps/docs` typecheck 对新 d.ts 面 exit 0。注意 `apps/docs` typecheck 解析的是 workspace 源码（root tsconfig paths），`dist` 形态由 `verify:package` 与 build 兜底。

### v1.19（2026-11-03）

验收收口 + `apps/docs` biome 存量收敛。**无 `packages/` 代码改动**、无产物变化（tarball 逐字节不变），**不记 changeset**。

1. **挂起项确认（需求方 2026-11-03 确认继续挂起，本轮未动）**：P2-2 LOGO_MASK 设计稿（解冻未立项，前置仍是 `docs/logo-mask-design.md`）与两条等外部反馈的真机排查项（OS 整屏缩放 125% / 150%、Safari / iOS 真机清单）维持现状，`docs/next-steps.md` §1 / §2 原样保留。
2. **biome 存量收敛完成**：`biome check --write` 一次修完 20 个文件（基线 20 errors = 19 format + 1 `lint/style/useImportType`，另 1 warning）；逐文件复核非空白 diff，全部为缩进 / 换行 / 引号风格 / `import type` 内联标记，**零语义改动**。验收线全过：`pnpm -C apps/docs lint` 转绿（0 诊断）、`typecheck` exit 0、`pnpm -C apps/docs build`（next build 静态导出）exit 0——顺带补上 v1.17 轮未跑的文档站构建。`next-steps.md` §3「工程卫生」按"做完即删"整节移除；AGENTS.md 的"跑红属预期"表述同步改为"已收敛转绿、保持常绿"。
3. **v1.14 / v1.15 / v1.16 验收收口**：roadmap §3 三条状态「已落地（待需求方验收）」→「已落地（需求方验收通过 2026-11-03）」（需求方口述确认）。roadmap 状态栏是活状态字段（文件头约定"每开工一个就把那一行的状态改掉"），原地更新，不涉历史改写。
4. **v1.17 宣传片音频验收收口**：需求方 2026-11-03 人耳验收通过（v1.17 第 1 条当时记的是"未经人耳验收"＋实测口径）。**这条验收此前只在 v1.17 条目里以当时状态存在，没进 next-steps 台账**（登记位置不一致），本轮随 v1.19 一并收口。处理方式按 v1.9 第 5 条的先例（历史条目内的当时状态句不删改，在原句后加带日期的补注括弧）：v1.17 原句保留，句后已补注验收结论与本条指针。
5. **遗留登记**：11 个零消费类型导出（`ShapeAnimationType` / `MaskGeometry` / `Point` / `QrGridMaskSpec` / `Size` / `BuildAnimationCSSParams` / `DomUpdateResult` / `RunThemeTransitionParams` / `RunThemeTransitionResult` / `StoredTheme` / `WaitForThemeSyncOptions`，均随 `.` 入口进公开 d.ts）本轮**不动**，待需求方确认破坏性变更口径后单独交代。
6. **闸门**：根 `lint` / `typecheck` / `test`（12 文件 294 例）+ `apps/docs` 的 lint / typecheck / build 全绿。biome 收敛后基线清零，之后新诊断即修、不再攒。

### v1.18（2026-11-03）

文档校准 + CI 门禁补位。**无 `packages/` 代码改动**，动画类型与 options 均未变，tarball 逐字节不变，**不记 changeset**（沿 2026-09-22 纯文档轮次先例；本轮触碰的 `apps/docs`、`ci.yml`、`AGENTS.md` 均不进 tarball）。

1. **文档站 FAQ 的 direction 文案修正**：旧文案"direction 只对 BLINDS / SCAN / QR_GRID 三种类型生效，其余类型静默忽略"与 v1.15 起的现行为矛盾（CURTAIN 已消费 direction）。补上 v1.15 第 6 条要求门面写明的两条行为说明：CURTAIN 的 direction 是开合轴（`ltr`/`rtl` 水平、`ttb`/`btt` 垂直，只有两种视觉形态）；QR_GRID 圆点格的 direction 静默（单层平铺无推进轴）。措辞以 README options 表与画廊 hint 为准对齐。
2. **"门面批次"核销**：v1.14–v1.16 三条修订记录里"门面攒批押后（next-steps §1 门面批次条目）"所指事项已核实全部落地——README options 表两条行为说明、四个 playground 的 reverse 三档 / QR_GRID 格距与形状控件与提示文案、文档站画廊控件均在。next-steps 侧条目已按"做完即删"移除；历史修订条目不回填（§10 只增不改），仅在此记一笔关闭。
3. **CI 补 typecheck 盲区**：根 `tsconfig.json` 的 `include` 仅 `packages/*/src`，文档站与四个 playground 的编译此前无门禁兜底——该盲区已在 v1.15 第 6 条致两起事故（`ThemeAnimationCellShape` 类型漏转发、`BLADE_OPTIONS` 误删的运行时 ReferenceError）。本轮：`apps/docs` 补 `typecheck` 脚本（`tsc --noEmit`）；`ci.yml` 在 Build 之后加「Typecheck docs & playgrounds」步，逐目录跑五处 typecheck，根门禁四件套行为不变。干净环境前提实测：`.next/` 与 `next-env.d.ts` 均不存在时 docs tsc exit 0（next 类型经 next 包自身 d.ts 解析）；`playground-nuxt` 的 typecheck 内含 `pnpm -w run build && nuxt prepare`，依赖前序 Build 步，故排在其后。
4. **页脚状态同步**：npm latest 0.5.0 → 0.5.1、本文档 v1.16 → v1.18、日期 2026-09-28 → 2026-11-03。v1.17 第 7 条定的头部版本行同步约定本轮照做（v1.17 → v1.18）。
5. **闸门**：根 `lint` / `typecheck` / `test`（12 文件 294 例）+ `apps/docs` 与四个 playground 的 typecheck 全绿；`build` / `verify:package` 未跑（无 packages 改动）。`apps/docs` biome 存量诊断（20 errors = 19 format + 1 useImportType，另 1 warning）维持原样，不在本轮范围。
6. **头部 `| 日期 |` 行校准（2026-11-03，本条修订内的补充）**：该行含义是**文档初版日期**，需求方确认以 v1.17 第 7 条的说法为准——2026-09-29 是笔误，已改回 **2026-09-21**。注意它与页脚"当前状态（2026-11-03）"不是同一含义：后者是最后同步日，保持不变。§10 各历史条目标题里的日期（如"### v1.17（2026-09-29）"）是该轮修订的发生日，不在本次校准范围。
7. **P2-2 LOGO_MASK 维持待办（需求方 2026-11-03 决定）**：本轮不动，保持"解冻但未立项"状态；`docs/next-steps.md` §1 的 P2-2 条目原样保留，启动前置仍是消毒规则设计稿 `docs/logo-mask-design.md`。
8. **biome 存量收敛择期执行（需求方 2026-11-03 批准，本轮不执行）**：`apps/docs` 的 20 errors + 1 warning 属还开着的待办，已按 docs/ 约定登记进 `docs/next-steps.md` §3（新增小节，写明完成后即删、范围限 `apps/docs`、验收 = `pnpm -C apps/docs lint` 转绿）。

### v1.17（2026-09-29）

宣传片交付 + README 门面改版，顺带修掉 npm 包首页的裂图。**无 `packages/` 代码改动**，动画类型与 options 均未变。

1. **宣传片（工程在仓库外）**：`E:\personal-project\.video-work\theme-switch-film\`，横版 `renders/final.mp4`（1920×1080·57s·含 9 句中文口播）、竖版 `renders/final-vertical.mp4`（1080×1920·硬字幕）、三张封面 `covers/cover-{16x9,4x3,3x4}.png`；无口播版另存。产品仓库代码零改动，所有适配（真组件挂载、把不可 seek 的 View Transition 暂停后按电影时钟写 `currentTime`、`matchMedia('(prefers-reduced-motion)')` 按时钟命中以实拍降级镜头）都在视频工程侧。配乐/口播的自动检查全绿，但**音频未经需求方人耳验收**（实测口径：−16.0 LUFS / −1.5 dBTP，口播窗口 2–8kHz 能量 +4–5.5 dB）。（2026-11-03 补注：已经需求方人耳验收通过，见 v1.19 第 4 条。）
2. **README 门面改版**：删掉 `## 📸 预览` 小节与文档站首页截图，改成居中入口链接行（文档站 / 产品宣传片 / npm / 开发规范）+ 一张整块可点的 16:9 封面跳抖音短链。判据来自需求方两轮反馈：「预览太多了，显示一个封面跳转抖音就可以了」→「和 better-admin 的 README 一样」。封面规格 1760×990 / 288KB，命名对齐 `assets/video/<pkg>-promo-cover-16x9.png`。
3. **npm 裂图根因（实测）**：`package.json` 的 `files: ['dist']`，`assets/` 不进 tarball，而 npm 的 README 渲染不解析 `./assets/...` 相对路径——同一份 Markdown 在 GitHub 正常、在 npm 页面是裂图。2026-09-29 探测 registry 的 `readme` 字段确认线上 0.5.0 仍是 `![…](./assets/screen.jpg)`，即**该缺陷当时已在生产环境存在**。修法：门面图片改 `https://raw.githubusercontent.com/<owner>/<repo>/main/<path>`（探测返回 200），两处 `LICENSE` 链接改 GitHub blob 页，README 内留注释防止被改回相对写法。两条连带口径：raw 地址解析的是**远端分支**，push 之前图必然 404（不是 bug）；npm 页面是 JS 渲染，`curl` 只拿回约 5KB 空壳，**渲染结果无法自证**，只能核 URL 可达 + 人工确认。
4. **门面截图资产作废**：`assets/screen.jpg` 删除（README 是它唯一消费者，全仓 grep 无代码引用）。`docs/animation-roadmap.md` §5 撤回清单第 6 项与「顺序建议」里的重拍表述同步去掉。**不改写的两处**：本文件 v1.7 第 5 条、`docs/reverse-option-design.md` §7 的「门面截图…必须重拍」——分别是历史修订记录与 PR4 迁移面记录，按归档规则保留原文。
5. **changeset 判定：本轮记 patch**（`.changeset/readme-promo-cover.md`）。与 2026-09-22 那轮「纯文档站轮次不记 changeset」的区别：那次 tarball 逐字节不变，本轮 **README 本身随包发布**，npm 页面内容确实改变且修的是线上现存缺陷。`changeset status` 实测：`patch / theme-switch-animation`。代价照旧——下次 `changeset version` 会切出一个 `dist/` 与 0.5.0 相同、只有 README 不同的版本。
6. **文档站 hero 是另一条链路**：`apps/docs/public/video/theme-switch-promo-16x9-57s.mp4` + `cover.jpg` + `components/landing/promo-video.tsx`，与 README 门面互不带动。需求方要求 hero 内**只留播放器本体**——不加边框/bezel、不加下方说明文案。
7. **头部表格 `| 版本 |` 行的同步约定**：我把两种读法摆出来（每轮 §10 都跟着涨 / 只记 spec 文档自身的大版本），需求方判「对齐」，即这行跟随 §10 最新条目——本轮按此更新到 v1.17，先例是 `15f4ead` 把 v1.14 改成 v1.15。v1.16 那轮漏同步，**不回填**（历史条目改不出第二版），只在本行括注里记一笔。`| 日期 |` 仍是 2026-09-21 = 文档初版日期，历轮修订均未动它，不是遗漏。
8. **闸门**：根 `lint` / `typecheck` / `test`（12 文件 294 例全过）/ `build` + `verify:package` 全绿（`pnpm build` 而非 `npx tsup`，保住 `postbuild` 的 nuxt-runtime 拷贝）；`dist/` 不入库，build 未污染工作树。未跑：文档站 `next build` 与四个 playground typecheck——本轮未触碰 `apps/docs` 与 `playgrounds/`，且 `apps/docs` 有并行会话的未提交改动在写，避免互相覆盖。

### v1.16（2026-09-28）

`reverse` 补接第二批（roadmap P3-10）：`DIAMOND`，接入面 8 → 9。

1. **预检先行（P3-9 确立的门槛沿用）**：候选构造在 jitter-lab（clean 变体，750ms ease-in-out 同一时间轴）与 CIRCLE reverse / SQUARE reverse / DIAMOND 正向 A/B，6400 点网格探针 + 帧存档。
2. **机制修正：roadmap 原猜的「两条对角反带 `intersect` + `@supports` 门控」被预检证伪**。intersect（取交集）给出的是两条透明芯的**并集**洞（八角星），不是菱形；可用的构造是**两条对角「洞式条带」默认 `add`**：每条 = `#000 0 calc(S − v − 0.5px), transparent calc(S − v + 0.5px) calc(S + v − 0.5px), #000 calc(S + v + 0.5px)` 的透明芯条带，add 下透明区 = 两芯的**交集** = 菱形洞；条带两端实心保证 v = 0 末帧全盖满。**免 `@supports`**（add 是默认合成，无需门控，原「基线降级 = 径向洞」一说作废）。
3. **几何**：`S = L/2 + (触发点 − 视口中心)·u` 烘进 px 常量（`L = (宽 + 高) × √2/2`，u 为 135°/45° 渐变方向单位向量，与渐变线的"魔法角"起点约定一致）；`v0 = 四角 (|dx| + |dy|)/√2 的最大值`（菱形洞盖住视口的充要条件——max(|dx+dy|, |dx−dy|) = |dx|+|dy|）；`from = 1.05 × v0`（同 SQUARE_COVERAGE_MARGIN 口径）、`to = 0`。0.5px 斜坡是洞边抗锯齿（同 CIRCLE reverse 的 ±0.5px）；v→0 时两带各留一条亚像素 dip 线、仅在触发点交叉处留 ~1px 半透明点——与 CIRCLE reverse 中心像素同类容忍（6400 点网格探针不可见，末帧 6400/6400 实测）。
4. **预检判据的校准教训（诚实记档）**：预注册阈值「vs 双同类项帧差 ≥8%」未命中（vs CIRCLE-reverse 中段 5.0–6.4%）——但**家族基线校准**（已发布 SQUARE 正向 vs CIRCLE 正向，同为形状族、需求方已接受为可区分的独立类型）中段帧差 1.1–7.2%，候选与 CIRCLE-reverse 的区分度（5.0–6.4%）与家族自身量级相同。8% 是未量基线就拍的口径错误（P1-4 教训的又一实例：阈值必须先量基线再定，预注册 ≠ 免校准）。最终按 next-steps P3-10 原文拓扑判据判定 GREEN：帧证据（t=375 帧左顶点 kink 精确落在双条带菱形的预测左顶点 (140.4, 294.2)；t=469 帧完整菱形洞、四条 45° 直边围绕触发点收缩）证明「菱形洞收拢」是 CIRCLE reverse（圆弧洞）与 SQUARE reverse（轴对齐方洞）都给不出的拓扑。需求方观感权威保留——验收不过按 §5 整体撤回。
5. **验收线**：门禁四件套 + `verify:package` + `test:acceptance` + 引擎矩阵（WebKit / chromium:chrome 截图判据 + Firefox 录像，`--reverse-types=DIAMOND` 口子沿用 v1.14）。
6. **文档站画廊**：DIAMOND 卡挂 `Reverse` 三档控件；playground / README 门面继续攒批押后（next-steps §1 门面批次条目）。

### v1.15（2026-09-28）

参数化小项（roadmap P3-8，不占类型名额）：`CURTAIN` 接入 `direction`；`QR_GRID` 格距与格子形状放开为选项。

1. **`CURTAIN` + `direction`（①）**：`direction` 从静默改为映射开合轴——`ltr`/`rtl` 水平幕布（观感一致）、`ttb`/`btt` 垂直幕布（上下开）。默认 `ltr` 下注入 CSS 与 v1.14 逐字节一致（零破坏）。`reverse` 的两层板随轴切换。**中缝透光带的探针口径**：CURTAIN 正向首帧的开合轴中线 ±24px 透光是设计观感（P0-1 已记录），探针判据改为"带外零漏光 + 透光点全部落在带内"，不能照搬"首帧 6400/6400 全隐"。
2. **`QR_GRID` + `cellSize`（②）**：`QR_GRID_CELL_PX` 常量放开为选项，区间 `[16, 200]` 同 slatWidth 策略，默认 64；软边沿用按比例封顶（`getBlindsFeatherPx`）。
3. **`QR_GRID` + `cellShape: 'dot'`（③）**：单层平铺圆点格，免 `@supports`、完全复用 `buildRevealAnimationCSS`（styles.ts 零改动）。末帧覆盖数学 `to = ceil(格距 × √2 / 2)`（直径 ≥ 格距 × √2）。**`direction` 对圆点格静默**——单层平铺没有推进轴，四向注入 CSS 逐字节一致（探针取证）；静默正是不撞约束 4 的原因（参数变体而非新类型）。
4. **P0-1 遗留的分数缩放 dpr 档顺带核销**：垂直幕布在 `--dsf=1.25 / 1.5` + `--variant=clean` 下各仅 1 帧含真极值线且为 t=0 起始帧中缝透光（与 next-steps §2 的 CURTAIN 基线判据一致），无伪影。**取证命令必须带 `--variant=clean`**：非 clean 变体的卡片/文字边缘会把极值线帧数抬高到 9~14 帧，全是内容边缘不是蒙版伪影。
5. **验收线**：门禁四件套（288 单测）+ `verify:package` + `test:acceptance` + 引擎矩阵（WebKit + Firefox 录像，全类型正向 + P3-7 三类型反向回归）。CURTAIN ttb 与 QR_GRID dot 变体的跨引擎证据 = Chrome 6400 点探针 + 机制同构论证（180deg 对称带与 90deg 仅轴向差，两轴的 linear/radial + calc(var) 组合已在 FF 15/15 全类型覆盖）；矩阵脚本未为变体加参数，避免为一次性取证扩共享脚本面。
6. **文档站画廊**：CURTAIN 卡挂 Direction 控件、QR_GRID 卡挂 Cell（方块/圆点 × 32/64/128px）控件；playground / README 门面按 roadmap §5/§6 继续攒批押后。**react / vue 适配层补转发 `ThemeAnimationCellShape` 类型**（gallery 引它写控件类型时 tsc 抓到缺失——根/包的 typecheck 不覆盖 apps/docs，文档站的编译错误只能靠 apps/docs 自己的 `tsc --noEmit` 或 next build 兜底）；gallery 一次编辑误删 `BLADE_OPTIONS` 常量（FAN 卡运行时 ReferenceError，需求方报出）同属这个盲区，两处均已修复。**门面批次必须写明的两条行为说明（需求方 2026-09-28 真机确认预期内，要求文档落地）**：① QR_GRID 圆点格的 `direction` 静默——单层平铺无推进轴、圆点从各格中心同步生长，四向观感一致；② CURTAIN 的 `direction` 是开合轴而非四向——`ltr`/`rtl` 同为水平、`ttb`/`btt` 同为垂直，只有两种视觉形态（与 BLINDS / SCAN / QR_GRID 共用同一枚举，落到 CURTAIN 折叠成两轴）。README options 表、文档站 options/features 文案、四个 playground 引导文案都要带上。
7. **脚本健壮性**：`verify-firefox-video.mjs` 对 `FF_WORK_DIR` 先 `mkdir -p` 再 `mkdtemp`——该目录与 verify-engine 共享 OUT_DIR，后者启动即清空，父目录经常刚被删（本项实测两次踩中 ENOENT）。

### v1.14（2026-09-28）

`reverse` 补接第一批（roadmap P3-7）：`SQUARE` / `RECTANGLE` / `CIRCLE_BLUR`，接入面 5 → 8。

1. **机制：静止盒子 + 渐变补集，不动 `mask-size` / `mask-position`**。v1.10 的「形状族 6 个做不到无副作用」收窄为「动 `mask-size` / `mask-position` 这条路做不到」——抖动病根只在逐帧动画蒙版盒子尺寸 / 位置时出现；蒙版盒子完全静止、只动注册属性 `REVEAL_VAR` 的渐变补集（CURTAIN 反向同路数）不在此列。构造细节与端值推导见 §7 专条。
2. **SQUARE / RECTANGLE = 四块边缘板 `add`**（免 `@supports`），CIRCLE_BLUR = 径向洞 + 宽羽化（过冲一整段羽化宽，RIPPLE 反向同技巧）。**RECTANGLE 必须按轴归一**保持洞的视口比例，否则退化成正方形洞、撞 SQUARE 的身份；归一因子向上舍入（四舍五入偏小时首帧漏 0.01px 级淡边，实测踩到后修正）。
3. **端值全部探针实测**（取补串两端值是 CURTAIN / RIPPLE 反向各踩过两处的历史雷区）：三类型 seek 模式首帧 6400/6400 全隐、末帧 6400/6400 零残留、推进单调，一次通过；`from` 都不照抄正向覆盖余量（SQUARE 的 1.05、CIRCLE_BLUR 的 4×(长边+200) 照抄只会空转）。
4. **验收线全绿**：门禁四件套 + `verify:package` + `test:acceptance`（7/7）+ 引擎矩阵（WebKit 截图判据；Firefox 录像取证）。两个矩阵脚本各加 `--reverse-types` 口子（默认不传 = 行为不变，历史调用零影响），Firefox 侧为反向形态新增 D 阶段。两处取证管线经验：**FF_WORK_DIR 必须传绝对路径**（相对路径会让 ffmpeg 的 `cwd: work` 把输出路径双重解析成不存在目录，实测 I/O error）；`judgeStepped` 的假档过滤改为「中位段长 ≥5 **或** 最长档 ≥8」——每档 450ms dwell 在 ~25fps 下 ≈11 帧，最长档 ≥8 即帧率正常、len ≤ 2 的短段必是 webm 乱序假档，只看中位会被过渡帧压低门槛放行假档（复跑时 CIRCLE 正向 `36×2`、RECTANGLE 反向 `251×2` 各吃到一次假非单调）。**两脚本不能并行跑**：verify-engine 启动即清空共享的 `scripts/.verify-engine-out/`，会端掉 verify-firefox-video 正在用的抽帧目录（表现为 ffmpeg 随机 ENOENT，极易误判成 flaky）。
5. **文档站画廊**：`CIRCLE_BLUR` / `SQUARE` / `RECTANGLE` 三张卡补 `Reverse` 三档控件（控件本体 v1.10 已有，本次只挂卡）；README / 文档站文案 / playground 门面按 roadmap §5/§6 攒批押后。

### v1.13（2026-09-24）

`reverse` PR4：**删除 `CIRCLE_REVERT` 类型**（破坏性，与 PR1–PR3 一起进 0.4.0）。

1. **移除 `ThemeAnimationType.CIRCLE_REVERT`（值 `'circle-revert'`）与导出函数 `getCircleRevertMaskGeometry`**，动画类型 16 → 15 种。等价写法 `CIRCLE + reverse: 'auto'`（无论切哪个方向都收拢则 `reverse: true`）。需求方指令"PR4 一起改了，在迁移文档上标明就行"，**覆盖了设计文档决策 7** 原定的"先 deprecated 跨一个 minor 再删"——`@deprecated` 标记、开发环境一次性提示、两个 release 的迁移窗口随之作废，迁移说明落到 README「从 0.3.x 升级」一节。
2. **`styles.ts` 一并删掉 V1.5 那条"收起挂旧截图层 + `z-index: 1`"的路径**（`revertDirection` 参数与 `onOld` 分支），`::view-transition-new(root)` 选择器从此写死：V1.6 起洞式已是默认，那条分支只剩公开 API 的兜底，`orchestrate` 从未走到。
3. **洞式机制整体保留**：`CircleHoleGeometry` / `getCircleRevertHoleGeometry` / `buildHoleAnimationCSS` / `HOLE_RADIUS_VAR` 就是 `CIRCLE + reverse` 的实现，函数名沿用（纯改名另轮再做）。
4. **等价性锁改为结构基线**：原断言"归一化 keyframes 名后与 `CIRCLE_REVERT` 输出相同"无法再与被删类型对拍，换成整串结构断言（注册属性声明、渐变两侧 stop、静止蒙版盒子、起始半径算式、末帧半径收零、无 `z-index`、旧层不参与）。
5. **探测与验收脚本跟进**：`scripts/jitter-lab/lab.html` 默认改为 `CIRCLE` + `reverse: true`（该实验台测的正是洞式收起，默认语义不变），`verify-engine.mjs` / `verify-firefox-video.mjs` 显式传 `reverse` 位，不再依赖类型名。

### v1.12（2026-09-24）

`reverse` PR3 追加：`CURTAIN` 接入 —— 同时**翻掉自己在 PR2 下的错判**。

1. **`CURTAIN` 能做，此前"结构性、非调参可解"的结论是错的**。错因：证伪时只试了单渐变的三种写法
   （取补、过冲、单渐变两侧板），全失败就下了结论。实际可行的构造是**两层 + 默认 `mask-composite: add`
   （取最大 alpha）**——左右两板各自从屏幕边缘向中线长、软边朝内，重叠时取 max 而非相互抵消。
   探针实测首帧 6400/6400 全隐、末帧 0 残留、推进近似线性。
2. **两端各留一个软边宽度**：`from = -CURTAIN_FEATHER_PX`（首帧两板整体在屏外，否则边缘各漏 24px 软边）、
   `to = 半屏 + 软边`（两板都越过中线）。与正向的 `0 → 整宽 + 2 软边` 恰好对称。
3. **`RevealMaskSpec.maskRepeat` 从两个字面量放宽为 `string`**：多层蒙版要按层数写逗号列表
   （`maskSize` 本来就是 `string`）。这是内部规格类型，不影响公开调用签名。
4. **方法论记进 roadmap**：证伪一个方案前要先穷举构造空间。`COMB` / `SPIRAL` / 这次的 `CURTAIN`
   三个案例的共同点是"在有限的几种写法里找失败"，而不是"把所有可行类别试完再判"。
5. **接入面至此 5 个类型**；只剩形状族 6 个是真的做不到（必须动 `mask-size` → 像素对齐抖动）。

### v1.11（2026-09-24）

`reverse` PR3：`RIPPLE` 与 `CLOCK_SWEEP` 接入。接入面至此为 4 个类型。

1. **先探针后落码，两个类型都过**：三位置对照（start 全隐 / mid 推进 / end 零残留），末帧扫描 6400 采样点全 0。
2. **RIPPLE 撞出两个照抄正向就会中的坑**：主峰 α=0.5 的补集仍是 0.5 → 终点必须过冲整个前缘才收干净；正向 `to` 里那个 `2.1 × maxRadius` 是为覆盖留的余量，反向照抄会让前 60% 时间屏幕毫无变化 → 起点改成 `maxRadius + 前缘`。后者与 SPIRAL 那轮「照抄 2.1」是同一类错误的镜像，已写进 §7。
3. **CLOCK_SWEEP 反向 = 当初搁置的逆时针扫开**：补集边界随 v 递减是逆时针回退的，所以顺/逆方向不必再单开选项（§8 那条「留着需要时再开」正式由 reverse 吸收）。
4. **重构**：环带 stop 序列抽成 `rippleStops(waveWidth, invert)`，正向与反向共用一份定义；单测锁两串的 stop 位置一格不差。
5. **新增导出**：`getRippleMaskSpec` / `getRippleReverseRevealSpec` / `getClockSweepReverseRevealSpec`。

### v1.10（2026-09-24）

`reverse` 选项 PR1。设计定稿与分期在 `docs/reverse-option-design.md`，本节只记落地结果。

1. **新增 `reverse` 选项（§1 / §5.1 / §7）**：三态 `boolean | 'auto'`，默认 `false`。非破坏性变更，16 种类型的既有行为不变。
2. **`CIRCLE_REVERT` 标 `@deprecated`**：等价写法 `CIRCLE + reverse: 'auto'`。开发环境提示一次（模块级 flag 去重，避免每次切换都刷日志；生产构建静默），计划在 0.5.0 移除。**类型本身保留**——PR1 只做"加选项"，删类型是 PR4，两步拆开才有迁移窗口。
3. **等价性锁的一处修正**：设计文档原话是"`'auto'` 必须与现 `CIRCLE_REVERT` 逐字节等价"，实测**做不到也不该要求做到**——keyframes 名由 `getAnimationName(type)` 按类型生成（`theme-switch-circle` vs `theme-switch-circle-revert`），两份 CSS 必然差这一个标识符。单测改为**归一化名字后比较**，既保住"两种写法等价"这条锁，又不把命名差异误判成回归。
4. **`isDevEnvironment` 挪进 `types.ts`**：原先是 `controlled-sync.ts` 的私有函数，`reverse` 的废弃提示也要用它。`types.ts` 零 import、在依赖图的根上，放这里不产生环；`controlled-sync.ts` 反过来引它。
5. **`reverse` 的校验不用 `typeof`**：`isValidReverse` 逐字面量比对 `true` / `false` / `'auto'`。写成 `typeof value === 'boolean' || value === 'auto'` 的话，`'AUTO'`、`'Yes'` 这类近义值会被静默当成真值——反向是用户看得见的行为，宁可回落也不要猜。
6. **UI 面**：文档站 CIRCLE 卡与四个 playground 的 CIRCLE 卡各加 `Reverse` 三档控件（`off` / `on` / `auto`）。Vue 侧有个坑：既有控件用 `v-if="initialXxx"` 判存在，而 `reverse` 的合法值含 `false`，那样写控件永远不显示，必须 `!== undefined`。
7. **验证**：253 例（新增 7）/ lint 0 / tsc 0；四个 playground 各自工具链通过（注意根 `tsconfig.json` 的 `include` 只有 `packages/*/src`，playground 不在其中，要单独跑；Vue 侧必须用 `vue-tsc`，裸 `tsc` 不认 SFC 会假报 `Cannot find module './App.vue'`）。

### v1.9（2026-09-23）

需求方批准了 `docs/animation-roadmap.md` 的执行顺序，本轮做掉其中的 P0-1；节奏仍是"先落 core + 画廊拿结论 → 验证通过 → 补门面"。

1. **新增 `CURTAIN` 类型（§1 / §5.1 / §7）**：动画类型 15 → 16 种。无新选项、无新注册属性、非破坏性变更。
2. **比候选池预估的还便宜**：它属于"px 驱动 + 无触发点"，正好落进现成的 `isRevealAnimationType` / `getRevealMaskSpec` 分发器，`orchestrate.ts` 与 `styles.ts` 一行未改——只加了守卫里一个 `||` 与分发里一个 `if`。roadmap 把它排在 P0-1 的判断成立。
3. **探针先行验掉了 roadmap 列的待验点**：中缝无可见接缝、两侧软边对称、末帧整平面实心；起始帧中缝透出一道约 ±24px 的光，判定为加分观感而非缺陷。**分数缩放 dpr 一档仍未验**，留真机。
4. **README 的计数方式改了（需求方批准）**：特性清单与 options 表不再写死类型数量，改成"动画类型分族 + 指向下方类型表"，首段枚举加"等"字。目的是让"每加一个类型要改五处数字"的固定成本塌缩——现在 README 侧只剩表格追加行。文档站 hero 仍保留数字（那是门面卖点），因此 hero 一改门面截图就得重出，本轮照做。
5. **登记一处未合并的重复（本轮未动）**：`masks.ts` 的私有函数 `qrCenterGradient(90, feather)` 返回的渐变串与 `getCurtainRevealSpec` 逐字符相同（QR_GRID 的垂直轴层在用）。干净做法是把它重命名成中性名后两处共用，QR_GRID 的输出有单测锁死不会变；属本轮范围外的重构，等排期。（2026-09-25 已完成：重命名为 `centerBandGradient`，CURTAIN 主层与 QR_GRID 垂直轴层共用，输出串逐字符不变。）
6. **文档同步**：README 类型表与家族枚举、文档站 hero / features / `site.ts`、画廊第 16 张卡（无参数控件）、四个 playground 类型清单与"N 个按钮"文案、changeset、门面截图按既有规格重出；roadmap 的 P0-1 状态改「已落地」。

### v1.8（2026-09-23）

需求方看完涟漪后要求"把之前列的角度族两个类型做进来"；实现期间就命名与是否开放旋转方向各起一轮讨论，最终定名 `FAN`、方向不开放。

1. **新增 `CLOCK_SWEEP` / `FAN` 与 `bladeCount` 选项（§1 / §5.1 / §7）**：动画类型 13 → 15 种。`bladeCount` 默认 8、区间 `[4, 16]` 且**必须整数**（非整数会让 `360 / bladeCount` 不整除，末帧留一条永不闭合的缝），非法静默回落。非破坏性变更。
2. **`styles.ts` 首次泛化（§7）**：`buildRevealAnimationCSS` 原先把 px 与 `<length>` 写死，现按 `RevealMaskSpec.varName` / `unit` 决定注册 syntax 与值后缀。角度族必须另起注册属性名 `SWEEP_VAR`——`@property` 的 syntax 一经注册不可改，同名不同 syntax 是非法注册。px 族（BLINDS / SCAN / RIPPLE）输出逐字节不变，由既有单测锁住。
3. **角度族免掉了覆盖计算**：conic 覆盖角度而非面积，扫满一周即盖住整平面，不存在 CIRCLE 家族那套"终半径够视口最远角"的系数；`FAN` 末帧 `open = step` 天然拼成整圆。这是选它做旋转维度的主要工程理由。
4. **命名定稿 `FAN` 而非 `IRIS`**：实现出来是"楔形扇叶从各自起始边旋开"（风车感），不是相机光圈的"中央孔径收缩"——后者需要半径维度，conic 表达不了。需求方认可改名，`bladeCount` 保留（对扇叶依然准确）。
5. **旋转方向有意不开放（§7）**：options 中"仅某类型生效"的局部参数已占 5 个（`blurAmount` / `direction` / `slatWidth` / `waveWidth` / `bladeCount`），再加第 6 个会让 README 的 options 表必须靠"谁消费它"的列注释才读得懂。若将来要加，首选让方向跟随 `toDark`（复用 `CIRCLE_REVERT` 已有的编排、零新参数），次选复用 `direction` 的 `ltr`/`rtl`。
6. **实测**：先用一次性 headless Chrome 探针定案三个前提（conic / repeating-conic 作为 mask 被接受、`@property <angle>` 真逐帧插值即 seek 25% 得 `93deg`、`to = 372deg` 末帧整平面实心），再写实现；实现完成后另跑一次探针喂**库真实生成的 CSS**，确认 `calc(var(--theme-switch-sweep) - 12deg)` 这类"注册属性参与 stop 计算"的形式被逐帧求值（93° 时 computed 出 `81deg`）——手写探针当时用的是硬编码角度，覆盖不到这一层。根 236 例单测（新增 16 例）+ lint / tsc / build / verify-package + 文档站 build + 四个 playground typecheck 全绿。
7. **文档同步**：README 首段与特性清单、动画类型表两行、属性驱动段（"唯一消费 ref 几何"的表述已失效，改为 RIPPLE 与角度族三者都消费）、options 表；文档站 hero / features / `site.ts`、画廊第 14–15 张卡（FAN 卡带扇叶数 6 / 8 / 12 档位）；四个 playground 类型清单与 `bladeCount` 控件；门面截图按既有规格重出（hero 13→15 触发）。

### v1.7（2026-09-23）

需求方提出加"水滴波纹涟漪"，并定调"先看效果、不行再撤回"，故本轮走两步：先落 core 实现 + 文档站画廊，效果通过后再补齐门面文案与其余文档面。

1. **新增 `RIPPLE` 类型与 `waveWidth` 选项（§1 / §5.1 / §7）**：动画类型 12 → 13 种。`waveWidth` 合法区间 `[8, 60]`、默认 18，越界静默回落（与 `slatWidth` 同策略）；余波圈数与衰减系数固化为导出常量 `RIPPLE_TRAIL_COUNT` / `RIPPLE_CREST_ALPHA`（沿 `SCAN_BAND_*` / `QR_GRID_CELL_PX` 的先例，不做选项膨胀）。非破坏性变更，其余 12 种类型的行为逐帧不变。
2. **零新机制（§7）**：涟漪复用属性驱动揭开族的 `REVEAL_VAR` + 静止蒙版盒子，`styles.ts` 一行未改；新增导出只有 `getRippleRevealSpec` / `isRippleAnimationType` / `getRippleFrontExtentPx` 与三个常量。兼容面与 BLINDS / SCAN 完全一致（同样依赖 `@property`；未注册的引擎取 `to` 值即直切，状态仍正确）。
3. **该族首个消费触发点几何的成员**：`RevealMaskSpec` 的"无触发点"叙事随之修正——BLINDS / SCAN 仍不消费 `center`，RIPPLE 把波源写进 `radial-gradient` 串。`getRevealMaskSpec` 的公开签名保持不变（涟漪在 `orchestrate` 里走独立分支），避免对已导出函数做破坏性改动。
4. **实测**：无头 Chrome + CDP 冻结半径截图，核了起始帧（负 stop 单调化后只剩中心一圈极淡水纹）与中段环带；波源圆心与按钮中心逐位一致（读注入 `<style>` 的 `circle at X Y`）；末帧覆盖由几何断言锁死（`to − waveWidth > maxRadius`）。根 220 例单测（新增 10 例）+ lint / tsc / build + 文档站 `tsc` 全绿。
5. **文档同步**：README 数量与两张表、文档站 hero / features / `site.ts` 的 SEO description、画廊第 13 张卡（卡内波长档位 10 / 18 / 34px）、四个 playground 的类型清单与 `waveWidth` 控件；hero 文案数字变动按既有规格重出门面截图 `assets/screen.jpg`。FAQ 的 0.2.0 迁移条目属历史归档不改写。

### v1.6（2026-09-21）

需求方两点意见：四向类型并入 `direction`；`QR_GRID` 的观感应是"方块格子"而非二维码图案。

1. **动画类型 13 → 12 种，四向类型并入 `direction` 选项（§1 / §5.1 / §7）——破坏性**：移除 `ThemeAnimationType.LTR` / `RTL` / `TTB` / `BTT` 四个类型值与 `DirectionalAnimationType` 类型、`BAR_MASK_IMAGE` / `BAR_START_PX` / `getDirectionalMaskGeometry` / `isDirectionalAnimationType` 四个导出；新增 `direction` 选项（`ThemeAnimationDirection` 常量 + 同名类型，默认 `'ltr'`，非法值静默回落）。四向扫开能力由 `SCAN` + `direction` 承接，观感差异仅前缘 12px 半透明光束带。迁移写法见 README「从 0.1.x 升级」。
2. **新增三种属性驱动类型（§7）**：`BLINDS`（配套新增 `slatWidth` 选项，合法区间 `[16, 200]`、默认 72，越界静默回落）、`SCAN`、`QR_GRID`（方块格子，格距常量 `QR_GRID_CELL_PX` = 64）。三者为仓库首批"注册属性驱动"的常规类型（机制同 CIRCLE_REVERT 收起方向的洞式蒙版），均无触发点、不消费 `ref` 中心。
3. **`QR_GRID` 观感定稿（需求方第二轮反馈）**：初版按二维码图案思路实现，与预期不符；改为"列约束 ∩ 行约束"双层渐变 `mask-composite: intersect` 求交出逐格方块，`@supports` 门控 + 推进轴单层条带降级（降级后观感同百叶窗，状态始终正确）。
4. **`direction` 定为通用选项而非某类型专属**：命名取 `direction` 而非 `scanDirection`，后续新增类型可复用；它与 `ThemeAnimationType` 同样是"常量对象 + 同名类型"双含义，Nuxt 侧 `addTypeTemplate` 需一并补全局类型别名（§6.3），四个入口（`.` / `./react` / `./vue` / `./nuxt`）同步导出。
5. **验收范围调整（§9-8 / §9-10）**：Playwright 矩阵与真机视觉验收的类型清单改为 12 种；新增三类型的 4 方向 × 3 = 12 组注入 CSS（渐变角、平铺尺寸、`mask-composite`）与逐帧观感已在无头 Chrome CDP 逐组核对 + 截图。**Safari / iOS 真机需重点覆盖 `QR_GRID` 的 `mask-composite: intersect` 支持面**——不支持时落条带降级，功能与状态不受影响，但观感与百叶窗无差别。
6. **文档同步**：README 新增「动画类型」一览表与「从 0.1.x 升级（破坏性变更）」节；文档站画廊删四向卡、BLINDS / SCAN / QR_GRID 三卡各带**独立**的 direction 选择（卡片级状态，互不影响），BLINDS 卡另带叶宽档位选择（32 / 72 / 128px），features / hero / FAQ / `site.ts` 的"13 种"表述改为 12 种；四个 playground 同步类型清单与 direction / slatWidth 选择（触发按钮外裹 `.switch-card`，方向按钮与触发按钮同级以避免嵌套 button）。

### v1.5（2026-09-12）

1. **动画类型 5 → 13 种**（§1 / §5.1 / §7）：新增 `CIRCLE_REVERT`（方向感知：切到暗色暗色圆扩散、切回亮色暗色圆收起进点击点）、`CIRCLE_BLUR`（圆形模糊扩散，模糊烘焙进 SVG 蒙版、仅挂新截图层）与 6 种中心扩散形状（SQUARE / DIAMOND / RECTANGLE / HEXAGON / TRIANGLE / STAR，观感对齐 magicui animated-theme-toggler，技术路线仍仅用 mask 以保 Safari 兼容）。形状/收起/模糊类型的实现要点与覆盖系数见 §7。
2. **§5.1 新增 `blurAmount` 参数**（默认 2，仅 `CIRCLE_BLUR` 生效，非法值回落默认）。
3. **`DirectionalAnimationType` 语义收窄**：原定义 `Exclude<ThemeAnimationType, CIRCLE>` 在类型扩展后会把新形状误纳入"四向擦除"，改为显式 LTR/RTL/TTB/BTT 联合（对外形状不变，仅类型定义修正）。
4. **§9-8 Playwright 矩阵与 §9-6/真机视觉验收的适用范围扩展到全部 13 种**；Nuxt 自动导入（§9-9）对新增类型值/类型均自动生效（runtime 自包含声明扫描，无需改模块）。
5. **`duration` 默认值 400 → 750**（§5.1 / §7，桌面真机体感反馈：400ms 偏快），样式表内 `var(--theme-switch-duration, …)` 的兜底值同步；§5.1 的其余默认值不变。

### v1.4（2026-09-11）

1. **§4 peerDependencies 补充 `react-dom: ">=18"`**（optional）：`theme-switch-animation/react` 的 `useThemeAnimation` 在转场回调内通过 `react-dom` 的 `flushSync` 强制同步渲染，`react-dom` 与 `react` 同为可选 peer。随 Phase 2a 实际交付同步，避免发布后子路径缺少依赖声明。

### v1.3（2026-09-11）

1. **engines 措辞澄清**（§4）：`engines.node >= 18` / `pnpm >= 9` 面向发布产物的消费环境；参与开发需 Node >= 22.13（pnpm 11 / vitest 5 / jsdom 30 工具链最低要求），README 注明，不写进 `engines`。
2. **§7 四向擦除措辞修正**：删除"横条 / 竖条"表述，统一为"蒙版条沿对应方向从起始边缘生长"。原文 TTB / BTT 标注"竖条"与钉扎位置矛盾（竖条钉在顶边生长的效果是 LTR），实现按物理正确几何：LTR / RTL 起始 `4px 100%`、TTB / BTT 起始 `100% 4px`，钉扎位置与原文一致，单测已固化。
3. **§4 core 文件树补充 `uncontrolled.ts`**：非受控状态助手（localStorage 读写、`darkClassName` 同步）随 Phase 2a 交付，放在 core 供 React / Vue 适配层共用，不在适配层重复实现。

### v1.2（2026-09-10）

1. localStorage key 变更：非受控模式的 key 从 `'theme'` 改为 `'theme-switch-animation'`，避免与 next-themes 等库冲突（§5.3、§7）。
2. 验收 7 补细节：明确用 Chrome DevTools 的 CPU 4x/6x throttling + Slow 3G 作为压力测试档位（§9-7）。
3. Phase 0 补 engines：package.json 增加 engines 字段，明确 Node >= 18、pnpm >= 9（§4、§8）。

### v1.1（2026-09-10）

1. **受控模式同步协议调整**：超时兜底 150ms → **300ms**；Phase 2b 先按 MutationObserver 实现、跑通后评估；新增低性能/慢网络压力测试验收（§9-7）；明确备选混合模式。
2. **Nuxt 自动导入范围明确**：`runtime/composables/index.ts` 必须从 core 重新导出 `useThemeAnimation`、`ThemeAnimationType` 及全部类型；新增自动导入完整性验收（§9-9）。
3. **darkClassName 表述修正**：删除"color-mode v4 默认类名就是 dark"的版本号假设，统一改为基于 `classPrefix`/`classSuffix` 配置的表述（§6.2）。
4. **Phase 2 拆分**：拆为 Phase 2a（React + 非受控）与 Phase 2b（受控模式 + next-themes 联调），受控协议受阻时不影响 core 与非受控发布。
5. **Playwright 矩阵调整**：e2e 只跑 Chromium + WebKit；Firefox 真机手测或暂缓，文档注明。

### v1.0（2026-09-10）

初版方案：确定包名 `theme-switch-animation`、Core-Adapter 架构、单包 + 子路径发布、受控/非受控双模式、5 种动画类型、CSS 变量化注入、Nuxt 模块（`/nuxt` 子路径 + `addImportsDir`）。

---

**当前状态（2026-12-31）**：**0.1.0 / 0.2.0 / 0.3.0 / 0.4.0 / 0.5.0 / 0.5.1 / 0.6.0 / 0.6.1 / 0.6.2 / 0.7.0 / 0.7.1 / 0.8.0 / 0.9.0 均已发布**，npm `latest = 0.9.0`（0.2.0 起走 OIDC Trusted Publishing，provenance 已实测挂上；0.5.0 = P3 批次三项 minor：reverse 接入面 5 → 9、CURTAIN direction、QR_GRID cellSize/cellShape；0.5.1 = README 门面封面 patch；0.6.0 = 11 个零消费类型导出收回，breaking 仅类型面；0.6.1 / 0.6.2 = README 双语拆分与 npm 包页语言修正；0.7.0 = P3-11 双 minor：reverse 补接 TRIANGLE / HEXAGON，接入面 11 类；0.7.1 = `@nuxt/schema` optional peer 与子路径 `default` 解析兜底；0.8.0 = Svelte 4+ / SvelteKit 适配；0.9.0 = 2026-12-22 审计修复批次 minor：CIRCLE_BLUR 末帧覆盖、受控属性暗→亮、跨标签同步、Svelte 受控状态、运行时边界补强、Nuxt kit `3.0.0–3.5.3` 全局类型补齐与文档/示例/字体子集门禁收口，经 PR #45 / #46 与 tag `v0.9.0` 发布）。本文档随实现推进到 v1.38。动画类型扩展已冻结（v1.13 起 15 种，理由见 `docs/animation-roadmap.md` §4），`reverse` 接入面 v1.24 起 11 类（判据与分期见 `docs/reverse-option-design.md`）；2026-12-22 审计修复计划内可执行项已收尾、发版前复核收口并已随 v0.9.0 正式发布（P1-03 示例编译门禁见 v1.34；P2-05 Svelte 5.63 迁移见 v1.35；changeset 增量门禁、字体重裁与构建门禁、Svelte 双代示例四源与 Svelte 4 编译门禁、Nuxt kit `<3.5.4` 全局类型及文档漂移收口见 v1.36）；发版后治理收口（文档站字体子集改内容哈希文件名并加 `out` 防残留门禁、`main` 必需状态检查由 3 项扩为 5 项）见 v1.37；2026-12-30 审计修复 M1 开发依赖安全收敛、M2 reverse 首尾帧覆盖与判定补强、M3 CDP 验收 fail-closed 均已合并，待下版发布（v1.38）；剩余事项（P2-2 LOGO_MASK 九项推荐口径已确认、按口径①暂不立项并列入 `docs/next-steps.md` §3 Design candidate，受类型冻结约束，详见 `docs/logo-mask-design.md` §8；真机缩放与 Safari/iOS 反馈排查见 `docs/next-steps.md` §2）。
