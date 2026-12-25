# 🌗 theme-switch-animation

**[English](https://github.com/baiwumm/theme-switch-animation/blob/main/README.md) · 中文**

[![npm version](https://img.shields.io/npm/v/theme-switch-animation.svg)](https://www.npmjs.com/package/theme-switch-animation)
[![npm downloads](https://img.shields.io/npm/dm/theme-switch-animation.svg)](https://www.npmjs.com/package/theme-switch-animation)
[![minzipped size](https://img.shields.io/bundlephobia/minzip/theme-switch-animation.svg)](https://bundlephobia.com/package/theme-switch-animation)
[![node](https://img.shields.io/node/v/theme-switch-animation.svg)](https://www.npmjs.com/package/theme-switch-animation)
[![CI](https://github.com/baiwumm/theme-switch-animation/actions/workflows/ci.yml/badge.svg)](https://github.com/baiwumm/theme-switch-animation/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/baiwumm/theme-switch-animation/blob/main/LICENSE)

✨ 基于浏览器 View Transitions API 的主题切换动画库：切换 light / dark 主题时，新主题以指定形状（圆形扩散 / 多边形 / 百叶窗 / 方块格子 / 水滴涟漪 / 扇形扫开 等）"揭开"覆盖旧主题，而不是生硬跳变。

<p align="center">
  📚 <a href="https://theme-switch-animation.baiwumm.com">在线文档站</a> ·
  🎬 <a href="https://v.douyin.com/Wz6_MZOcwOE/">产品宣传片</a> ·
  📦 <a href="https://www.npmjs.com/package/theme-switch-animation">npm</a> ·
  🤖 <a href="https://github.com/baiwumm/theme-switch-animation/blob/main/AGENTS.md">开发规范</a>
</p>

<!-- 图片走 raw.githubusercontent 绝对地址：npm 的 README 页不解析 `assets/...` 相对路径
     （发布产物只含 dist + README，assets/ 不随包走），相对写法在 GitHub 正常、在 npm 上是裂图。 -->
<p align="center">
  <a href="https://v.douyin.com/Wz6_MZOcwOE/">
    <img src="https://raw.githubusercontent.com/baiwumm/theme-switch-animation/main/assets/video/theme-switch-animation-promo-cover-16x9.png" width="880"
         alt="theme-switch-animation 产品宣传片（57 秒，含中文口播）" />
  </a>
</p>

## ✨ 特性

- 🔀 **跨框架**：React 18+、Vue 3+、Svelte 4+（含 SvelteKit）、Next.js（App Router）、Nuxt 3+
- 🎨 **动画类型分族**：圆形扩散（含边缘模糊变体）、几何形状扩散、条带与格子（由 `direction` 控制四方向）、中线对开（`direction` 控开合轴）、环带前缘（由 `waveWidth` 控制波长）、角度扫开（由 `bladeCount` 控制扇叶数）；其中 11 个类型支持 `reverse` 改为反向揭开。完整清单与逐个的观感说明见下方「🎬 动画类型」表
- 🔌 **受控模式**：不独占主题状态管理，`next-themes`、`@nuxtjs/color-mode` 等外部主题系统可直接接入（Svelte 版 `isDark` 支持布尔与 `Readable<boolean>` store）
- 🔄 **非受控多实例与跨标签同步**：同页多个实例的 `isDark` 以 `<html>` 暗色类名为事实源镜像；其它标签页写入 `localStorage` 时经 `storage` 事件把 `newValue` 应用到本页 `<html>` class 并同步所有按钮状态（不回写存储、无回环；`removeItem` / `clear()` / 非法值保持本页当前主题）
- 🛟 **自动降级**：不支持 View Transitions 或 `prefers-reduced-motion: reduce` 时自动降级为直接切换（状态永远正确）

## 📦 安装

```bash
pnpm add theme-switch-animation
# React / Next.js 从 theme-switch-animation/react 导入
# Vue 从 theme-switch-animation/vue 导入
# Svelte 从 theme-switch-animation/svelte 导入
# Nuxt 3+ 走模块（自动导入，无需 import）
```

## 🚀 快速开始

### ⚛️ React / Next.js（App Router 组件加 `'use client'`）

```tsx
import { ThemeAnimationType, useThemeAnimation } from 'theme-switch-animation/react'

function ThemeButton() {
  // 非受控：库管理 localStorage + <html> class；多实例、跨标签页自动同步
  const { ref, toggleTheme, isDark } = useThemeAnimation({
    animationType: ThemeAnimationType.CIRCLE,
    duration: 750,
    easing: 'ease-in-out',
  })
  return (
    <button ref={ref} onClick={toggleTheme}>
      {isDark ? '🌙' : '☀️'}
    </button>
  )
}
```

`finished` 是最近一次切换动画的结束 Promise。点击触发重渲染后，hook 会返回新一轮的 `finished`，因此应在重渲染后读取（例如在 `useEffect` 或后续事件里），不要在触发点击的同一次 render 闭包里直接 `await` 旧值。除转场被跳过（`AbortError`）外，错误会令 `finished` reject；库内已挂静默 catch 避免全局 `unhandledrejection` 噪音，显式 `await` 仍需自行捕获。回调里 `domUpdate` 抛出的异常**优先于**浏览器掩盖出来的 `AbortError`——`finished` reject 的是你自己的错误；`startViewTransition` 同步抛错时函数不抛，而是返回 `{ animated: false, finished }`，此时 `domUpdate` 也失败则用 `AggregateError` 同时带上两个原因。

受控模式（接入 `next-themes` 等）：同时提供 `isDark` + `onChange`，库不碰 localStorage、不改 class——在转场回调内调用 `onChange(next)` 并等待外部系统真实写入 DOM（`class` 与 `data-theme` / `data-color-mode` / `data-mode` 无冲突地到达目标；纯 `data-theme` 暗→亮会等到属性写成 `light` 而不是因缺 `dark` class 提前放行；300ms 超时兜底，超时则跳过动画直切）后截图：

```tsx
const { resolvedTheme, setTheme } = useTheme() // next-themes
const { ref, toggleTheme } = useThemeAnimation({
  isDark: resolvedTheme === 'dark',
  onChange: (next) => setTheme(next ? 'dark' : 'light'),
  animationType: ThemeAnimationType.CIRCLE,
  reverse: 'auto', // 切暗向外扩散、切亮向触发点收起
})
```

### 💚 Vue 3

```vue
<script setup lang="ts">
import { ThemeAnimationType, useThemeAnimation } from 'theme-switch-animation/vue'

const { triggerRef, toggleTheme, isDark } = useThemeAnimation<HTMLButtonElement>({
  animationType: ThemeAnimationType.CIRCLE,
})
</script>

<template>
  <button ref="triggerRef" @click="toggleTheme">{{ isDark ? '🌙' : '☀️' }}</button>
</template>
```

受控模式下 options 需传**响应式来源**（`reactive()` 包装并以 `watchEffect` 同步外部状态）；传普通对象字面量会按 setup 时的快照工作。模式判定是动态的（computed）——先按非受控使用、后补上 `isDark` + `onChange` 转受控时，切换路径与返回值都会随最新模式走。

### 🧡 Svelte 4+ / SvelteKit

Svelte 5.29+ 推荐写法（`fromAction` + `{@attach}` attachment，无弃用告警）：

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

Svelte 4（及无 `svelte/attachments` 的 Svelte 5.0–5.28）写法（标准 action 指令 + 事件指令）：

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

- 不要把两代语法混在一行：`use:trigger` 配 `onclick` 在 Svelte 4 下于 `<script lang="ts">` 中报 `TS2322` 类型错，运行时也会把点击处理器编译成不执行闭包的字符串 HTML 属性（纯 `<script>` 不做严格类型检查，`svelte-check` 同样不拦，因此 Svelte 4 必须配 `on:click`）。Svelte 入口导出的是 `createThemeAnimation`（不是 `useThemeAnimation`）；`trigger` 卸载时自动清空触发元素引用。
- `isDark` / `finished` 是 `Readable` store（模板里 `$isDark` / `$finished` 自动订阅）；`finished` 除转场被跳过（AbortError）外错误会 reject，库内已挂静默 catch 防 `unhandledrejection` 噪音，显式 `await $finished` 需自行处理 rejection。
- 受控模式下 `isDark` 可传布尔或 `Readable<boolean>` store；两种形态下返回值 `$isDark` **都由外部源派生**：点击只调用 `onChange`，不乐观改写 `$isDark`——`onChange` 空操作或抛错时按钮文案保持外部真值。外部独立修改布尔字段（可变 options / `$props()` / getter 对象）、动态换绑 store（boolean→store、store→新 store、store→boolean）以及受控↔非受控切换都会重建订阅且不泄漏旧订阅；卸载时自动清理全部订阅、轮询与字段包装。
- 转场路线：`startViewTransition` 回调内 `await tick()`，截图前 Svelte DOM 已更新；SSR 下 `onMount` 为 no-op，可在 SvelteKit SSR 中安全执行。

### 💚 Nuxt 3+

```ts
// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['theme-switch-animation/nuxt'],
})
```

`useThemeAnimation` / `ThemeAnimationType` / `ThemeAnimationDirection` / `SKIP_TRANSITION` / `observeThemeClass` / `THEME_STORAGE_KEY` 六个值全部自动导入，无需 import。同时模块注入全局类型 `ThemeAnimationType` / `ThemeAnimationDirection` / `ThemeAnimationCellShape`（无需 `import type`，`@nuxt/kit >=3` 全区间有效；kit 3.0.0–3.5.3 无 `addTypeTemplate` 时经模块内 `addTemplate` + `prepare:types` 兼容注册）。

## 🎬 动画类型

| 类型 | 观感 | 起收点 | 消费的选项 |
| --- | --- | --- | --- |
| `CIRCLE` | 圆形扩散；`reverse` 改为"新主题从四周显出、向触发点收拢" | 触发元素中心 | `reverse` |
| `CIRCLE_BLUR` | 边缘高斯模糊的圆形扩散；`reverse` 为模糊边界的圆洞收拢 | 触发元素中心 | `blurAmount` / `reverse` |
| `SQUARE` / `DIAMOND` / `RECTANGLE` / `HEXAGON` / `TRIANGLE` / `STAR` | 多边形从触发点扩散（朝向见文档站画廊）；`SQUARE` / `DIAMOND` / `RECTANGLE` / `TRIANGLE` / `HEXAGON` 的 `reverse` 为对应形状的洞从四周收拢 | 触发元素中心 | `reverse`（除 `STAR` 外） |
| `BLINDS` | 百叶窗：叶片逐条揭开 | 无触发点（全屏按叶宽平铺） | `direction` / `slatWidth` |
| `SCAN` | 硬边扫开 + 前缘半透明光束 | 无触发点（沿推进轴） | `direction` |
| `QR_GRID` | 方块格子逐格生长、末帧融为整屏；`cellShape: 'dot'` 切换为圆点格（单层平铺，免 `@supports`），`cellSize` 控格距。**圆点格的 `direction` 静默**（单层无推进轴，四向观感一致） | 无触发点（按 `direction` 锚定方位） | `direction` / `cellSize` / `cellShape` |
| `RIPPLE` | 水滴涟漪：实心水面外推，前缘是主波峰 + 两圈衰减余波的环带；`reverse` 让水面从四周向内收拢 | 触发元素中心（波源） | `waveWidth` / `reverse` |
| `CLOCK_SWEEP` | 时钟扇形：扇形自 12 点顺时针扫开，前缘带 12° 软尾；`reverse` 即**逆时针**扫开 | 触发元素中心（轴心） | `reverse` |
| `FAN` | 扇叶旋开：`bladeCount` 片楔形扇叶同时从轴心旋开，末帧拼成整屏；`reverse` 改为合拢 | 触发元素中心（轴心） | `bladeCount` / `reverse` |
| `CURTAIN` | 双开门：新主题自屏幕中线对称推开，起始帧中缝先透一道光；`reverse` 改为两扇幕布向中线合拢。**`direction` 是开合轴而非四向**：`ltr`/`rtl` 水平（观感一致）、`ttb`/`btt` 垂直，只有两种视觉形态 | 无触发点（全屏按开合轴对称） | `direction` / `reverse` |

`BLINDS` / `SCAN` / `QR_GRID` / `CURTAIN` 是属性驱动蒙版（`@property --theme-switch-reveal` + 静止蒙版盒子），不读触发元素几何——`ref` 只用于点击与状态。`RIPPLE` / `CLOCK_SWEEP` / `FAN` 用同一机制但把轴心写进渐变串，因此消费 `ref` 几何；角度族另用 `--theme-switch-sweep`（`@property` 的 syntax 一经注册不可改，`<angle>` 不能与 `<length>` 同名）。`QR_GRID` 的"列 ∩ 行"双层蒙版交集经 `@supports (mask-composite: intersect)` 门控，不支持的引擎自动降级为推进轴单层条带（观感同百叶窗），状态始终正确。

## 🧩 API

### `useThemeAnimation(options)`

| 选项 | 类型 | 说明 |
| --- | --- | --- |
| `animationType` | `ThemeAnimationType` | 取上方「🎬 动画类型」表之一，默认 `CIRCLE` |
| `duration` | `number` | 动画时长 ms，默认 750，合法范围 `[0, 60000]`——超出上限截断到 60000（`setTimeout` 的延迟是 32 位整数，不封顶会让清理定时器提前触发） |
| `easing` | `string` | CSS timing-function，默认 `ease-in-out`（含 `linear()` 等合法值；非法值静默回落 `ease-in-out`）。合法性依赖浏览器 `CSS.supports` 校验：**服务端生成蒙版 CSS 时（SSR / Node 无 `CSS.supports`）自定义值也会回落 `ease-in-out`**，而浏览器端转场使用你配置的自定义值，前后缓动会不一致 |
| `blurAmount` | `number` | 模糊蒙版强度系数，默认 2，必须为正有限数。仅 `CIRCLE_BLUR` 生效，非法值静默回落默认。**末帧覆盖优先于模糊观感**：终尺寸按触发点到视口最远角距离加 3σ 模糊余量计算（常规下限 `min(4×(长边+200), 8000)`，尺寸预算上限 16384px）；若角触发或超大视口导致所需尺寸超过上限，会先降低有效模糊强度；只有连不模糊纯圆都够不到最远角（对角半径 > 4096px 的极端角落）才突破 16384px 上限——覆盖永远优先。极端模糊（无 3σ 实心核）退化为不模糊圆扩散 |
| `direction` | `'ltr' \| 'rtl' \| 'ttb' \| 'btt'` | 扫描方向，默认 `ltr`。`BLINDS` / `SCAN` / `QR_GRID` 控扫开方向与锚定；`CURTAIN` 控开合轴（`ltr`/`rtl` 水平、`ttb`/`btt` 垂直——只有两种视觉形态）（可用 `ThemeAnimationDirection` 常量），其余类型忽略，非法值静默回落默认 |
| `slatWidth` | `number` | 百叶窗叶片宽度 px，范围 `[16, 200]`，默认 72。仅 `BLINDS` 生效，越界静默回落默认 |
| `cellSize` | `number` | QR_GRID 格距 px（每格方块/圆点的边长与平铺周期），范围 `[16, 200]`，默认 64。仅 `QR_GRID` 生效，越界静默回落默认 |
| `cellShape` | `'square' \| 'dot'` | QR_GRID 格子形状，默认 `'square'`。`'dot'` 为单层平铺圆点格（免 `@supports`，圆点直径终值 ≥ 格距 × √2 保证末帧无缝）；**圆点格的 `direction` 静默**。非法值静默回落默认 |
| `waveWidth` | `number` | 涟漪波长 px（相邻两圈波峰间距），范围 `[8, 60]`，默认 18。仅 `RIPPLE` 生效，越界静默回落默认 |
| `bladeCount` | `number` | 扇叶数，范围 `[4, 16]` 的**整数**，默认 8。仅 `FAN` 生效，非整数或越界静默回落默认（非整数会让 `360 / bladeCount` 不整除，末帧留一条永不闭合的缝） |
| `reverse` | `boolean \| 'auto'` | 反向揭开，默认 `false`。`true` 恒反向；`'auto'` 切暗正向、切亮收起（跟随本次切换方向）。**与 `direction` 正交**：`direction` 决定推进轴，`reverse` 决定从内还是从外揭开。已接入 `CIRCLE` / `FAN` / `RIPPLE` / `CLOCK_SWEEP` / `CURTAIN` / `SQUARE` / `RECTANGLE` / `CIRCLE_BLUR` / `DIAMOND` / `TRIANGLE` / `HEXAGON` 十一个类型，其余静默忽略——形状族的分界是凸 vs 凹：`STAR` 真凹，半平面/条带构造表达不了凹轮廓（扇形层近似还与 `FAN` 撞车），维持不接（见 [`animation-roadmap.md` §4](./animation-roadmap.md#4-明确不做防止重复讨论)）。非法值静默回落 `false` |
| `darkClassName` | `string` | 暗色类名，默认 `dark`（与 next-themes / color-mode 默认一致）。必须是**单个 class token**，含空白或空串静默回落 `dark`（`classList.toggle('a b')` 在浏览器里直接抛错）；适配层在挂载 / 创建时锁定该值，运行中改它需要重新挂载，否则观察器与 toggle 会指向不同 class |
| `isDark` + `onChange` | — | 同时提供 → 受控模式；都缺省 → 非受控（localStorage key 为 `THEME_STORAGE_KEY` 常量 `theme-switch-animation`，`observeThemeClass` 可带自定义 key）；只提供其一 → 契约不完整（开发环境 console.warn，按非受控工作） |

返回值（React / Vue / Svelte 形态对齐：Vue 的 `isDark` / `finished` 是 Ref，Svelte 的 `trigger` 是 `Action`（Svelte 4 挂 `use:trigger`，Svelte 5.29+ 经 `fromAction` 转 attachment）、`isDark` / `finished` 是 `Readable` store）：

| 字段 | 说明 |
| --- | --- |
| `ref` / `triggerRef` / `trigger` | 挂到触发元素；中心扩散类动画以该元素中心为圆心（Svelte 4 用 `use:trigger`；Svelte 5.29+ 用 `{@attach fromAction(trigger)}`） |
| `toggleTheme` | 触发一次切换（内部走 `startViewTransition`） |
| `isDark` | 当前暗色状态；非受控多实例间自动同步（Svelte 为 store；受控模式选项额外接受 `Readable<boolean>`） |
| `finished` | 最近一次切换动画的结束 Promise；除跳过（`AbortError`）外，错误会 reject，显式 `await` 仍需自行捕获（Svelte 为 store，`$finished` / `get()` 取最新一轮） |

### 底层与自定义集成（`theme-switch-animation` 主入口）

- `runThemeTransition(params)`：编排一次转场。`domUpdate` 返回 `SKIP_TRANSITION` 表示"新截图尚未就绪"，浏览器立即 `skipTransition()` 跳过转场（受控模式超时、自定义外部系统等待的推荐写法）；`nextIsDark` 显式传目标状态，`reverse: 'auto'` 的取向不再依赖从 `<html>` class 反推（`data-theme` 型外部系统也可用）。
- `observeThemeClass(doc, className, onChange, key?)`：以 `<html>` 暗色类名为事实源的观察器（MutationObserver + `storage` 跨标签页同步：校验 `key` 与 `storageArea`，把合法的 `event.newValue` 应用到本页 class 而不写 `localStorage`；`removeItem` / `clear()` / 非法或未知值保持本页 class 不变），返回停止函数。非受控多实例同步即基于它；页面级"全局主题指示器"等场景可直接复用。
- `waitForThemeSync(params)`：受控模式的等待协议（300ms 超时，`THEME_SYNC_TIMEOUT_MS`）：只认 `class` 与已知主题属性 `data-theme` / `data-color-mode` / `data-mode`（不认任意 `data-*`），且要求所有已存在的已知属性与目标值一致、无冲突 dark class——纯 `data-theme` 暗→亮必须等属性真正写成 `light`；`ThemeAnimationDirection`、`isDevEnvironment()` 等 core 常量与工具亦从主入口导出。
- `supportsViewTransition(doc)` / `prefersReducedMotion(win)` / `shouldSkipTransition(doc)`：降级判定。
- 蒙版几何与样式构建（`getMaskGeometry` / `buildAnimationCSS` 等）亦从主入口公开导出，自定义动画 / SSR 预注入等场景可用。

## ✅ 行为契约

消费者需 Node >= 18；本仓库开发需 Node >= 22.13 与 pnpm >= 11。

- **降级**：不支持 View Transitions（Safari < 18、Firefox < 144 等）、`prefers-reduced-motion: reduce`、SSR 渲染阶段——均直接切换，状态照常正确。
- **受控超时**：外部系统 300ms 内未把 DOM 同步到位（class 与已知主题属性与目标无冲突）时跳过动画直切（返回 `false` → `SKIP_TRANSITION`），不播放"旧→旧"的空转动画；超时结算前会复查一次目标状态。
- **iframe / 多文档**：转场样式清理按 document 记账，互不干扰。
- **Vue 转场路线**：`startViewTransition` 回调内 `await nextTick()`，截图前 DOM 已更新。
- **Svelte 转场路线**：`startViewTransition` 回调内 `await tick()`，截图前 DOM 已更新；受控模式 `isDark` 支持布尔与 `Readable<boolean>` store，返回值 `$isDark` 恒由外部源派生（点击不乐观覆盖，动态换绑自动重建订阅）。

## 🛡️ CSP

转场靠注入一个 `<style>`（蒙版关键帧 + `@property` 注册）并给 `::view-transition-new(root)`
动画 CSS 自定义属性实现，因此在严格 `Content-Security-Policy` 下需要：

- **`style-src 'unsafe-inline'`，或页面已有 nonce**。文档里任一 `script` / `style` 节点带
  `nonce` 属性（SSR 框架与 bundler 会注入）时，库会把该 nonce 复制到自己注入的 `<style>`
  上——基于 nonce 的策略无需额外配置。
- **`img-src data:`** —— 每个蒙版都是 `mask-image` 里引用的内联 SVG data URI。

样式被拦时主题照常切换、只是没有蒙版动画；`data:` 图片被拦时该帧的蒙版不可用，想要揭示
动画就保留 `data:`。

## 📄 License

[MIT](https://github.com/baiwumm/theme-switch-animation/blob/main/LICENSE)
