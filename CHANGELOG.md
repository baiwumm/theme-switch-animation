# theme-switch-animation

## 0.9.1

### Patch Changes

- f9316a1: Fix reverse-mode terminal frame coverage for CIRCLE, DIAMOND, HEXAGON, CLOCK_SWEEP, and TRIANGLE, correct the CLOCK_SWEEP reverse start frame, and add Chromium first/last-frame pixel evidence for all reverse-capable animation types to CI.

## 0.9.0

### Minor Changes

- e2828ad: Fix `CIRCLE_BLUR` end-frame coverage (audit P0-01): the final `mask-size` is now derived from the farthest-corner distance plus a 3σ blur solid-core margin, and conflicts with the size budget (`BLUR_MAX_MASK_SIZE`, raised from 8000 to 16384) degrade effective blur (or fall back to an unblurred circle for extreme blur / extreme corner distances) instead of silently truncating coverage. Adds `getBlurCircleEndState` and `getBlurCircleSolidRadius`.

### Patch Changes

- e2828ad: Fix controlled-mode sync for attribute-based themes switching dark → light (audit P0-02). `waitForThemeSync` now requires all present known theme attributes (`data-theme`, `data-color-mode`, `data-mode`) to match the target value and rejects a conflicting `dark` class instead of treating a missing `dark` class as synced. If the attribute is never updated, it resolves `false` after 300ms and the adapters skip the transition (`SKIP_TRANSITION`).
- 3bbf795: 补全 `ThemeAnimationDirection` 公开 JSDoc 与 `direction` / `easing` 选项注释（补上 CURTAIN 消费方与非法 / 非浏览器环境下静默回落默认的说明，仅类型声明注释修正，无运行时行为变化）。
- e2828ad: Fix uncontrolled cross-tab sync (audit P0-03). `observeThemeClass` now applies a valid `event.newValue` (`'dark'` / `'light'`) from matching `storage` events (validated by `key` and `storageArea`) to the local `<html>` class instead of only re-reading the unchanged class. It never writes back to `localStorage` (no cross-tab ping-pong loop), and `removeItem`, `clear()` or invalid/unknown values leave the current DOM theme unchanged.
- 356f9a5: CSP：转场注入的 `<style>` 会自动沿用页面已有的 nonce（`script[nonce]` / `style[nonce]`，含空串回落），基于 nonce 的严格 `Content-Security-Policy` 无需额外配置；没有凭据时行为不变，仍需 `style-src 'unsafe-inline'`。中英 README 补 CSP 说明（`style-src` / `img-src data:` 与两类拦截各自的表现）。
- c998534: 修正 Nuxt 模块在声明的 `@nuxt/kit >=3` 早期版本上无法加载：`addTypeTemplate` 到 kit 3.5.4 才导出，静态命名导入会让 3.0.0–3.5.3 在 ESM 链接阶段直接抛错。改为命名空间访问 + 运行时守卫：早期 3.x 仍可加载并保留 `defineNuxtModule` / `meta`，只是跳过全局类型补充，开发态提示升级。
- 3bbf795: Nuxt 模块在 `@nuxt/kit` 3.0.0–3.5.3 下通过 `addTemplate` + `prepare:types` 兼容注册补齐 `ThemeAnimationType` / `ThemeAnimationDirection` / `ThemeAnimationCellShape` 全局类型（此前因缺少 `addTypeTemplate` 被整体跳过），使 `>=3` 的 peer 区间与「全局类型免 import」契约在全区间一致。
- 62e2d93: Re-export `MaskGeometry` and `QrGridMaskSpec` from the package entry (audit P1-01). Both types already appeared in public option signatures (`ResolvedAnimationOptions`), so generated declarations could reference them by name; the missing entry re-export risks downstream `TS2742` under `rollup-plugin-dts`. Type-only change, runtime bytes unchanged.
- 402e31e: README 补充 Nuxt 自动导入清单中的 `ThemeAnimationDirection`，并同步文档示例的 `useTheme` / `finished` 说明与 Vue / Nuxt 的 `setTrigger` 示例（审计 P1-03 文档收尾；无运行时行为变化）。
- 44d4320: 修正四处运行时边界，并公开三个此前藏在私有包里的类型：
  
  - `domUpdate` 抛出的异常不再被浏览器掩盖的 `AbortError` 静默——`finished` reject 的是你的错误；`startViewTransition` 同步抛错时函数不再同步 throw，而是返回 rejected `finished`，两边同时失败时用 `AggregateError` 一并带上两个原因。
  - `darkClassName` 必须是单个 class token（含空白 / 空串回落 `dark`），并在 React / Vue / Svelte 适配层挂载时锁定：观察器与 toggle 共用同一 token，运行中改它需要重挂载。
  - `duration` 超过 `MAX_ANIMATION_DURATION`（60000ms）截断到上限，CSS 变量与清理定时器同源——避免 `setTimeout` 的 32 位溢出让样式在动画中途被清理。
  - 新增类型导出 `RunThemeTransitionParams` / `RunThemeTransitionResult` / `WaitForThemeSyncOptions`（另有运行时常量 `MAX_ANIMATION_DURATION` 与 `sanitizeDuration`）。
- 898aeea: Svelte 5.63 迁移：`trigger` 补齐 `Action<T, void>` 类型以兼容 Svelte 5 的 `fromAction(trigger)`，同时保留 Svelte 4 `use:trigger` 的运行时兼容；README 与示例改用 `{@attach}` / `class` 对象写法。开发依赖 Svelte 升级至 5.63.0，无运行时行为变化。
- e2828ad: Fix Svelte controlled `isDark` derivation and dynamic subscriptions (audit P0-04). In controlled mode `$isDark` is derived from the external `isDark` option or `Readable<boolean>` store instead of being optimistically overwritten on click — a no-op or throwing `onChange` leaves `$isDark`, `<html>` and `localStorage` consistent with the external truth (errors still reject `finished` without unhandled rejections). Rebinding between booleans and stores, replacing one store with another, and switching controlled ↔ uncontrolled now re-establish subscriptions and release old ones on change and on unmount. Browser-only subscriptions and lifecycle hooks stay SSR-safe.

## 0.8.0

### Minor Changes

- 739f472: 新增 Svelte 4+（含 SvelteKit）适配：`theme-switch-animation/svelte` 导出 `createThemeAnimation`（store + action，转场回调内 `await tick()`），支持非受控与受控模式（`isDark` 支持布尔与 `Readable<boolean>` store）。

## 0.7.1

### Patch Changes

- 65c00e6: 统一 duration 输入校验，CSS 与清理定时器共用合法时长，非法值静默回落 750ms。
- 162065a: 修复 theme-switch-animation/nuxt 类型声明的重复导出与压缩别名泄漏，并把自动导入面收窄到模块实际声明的值与类型。
- b5d2366: 为四个子路径补 default 条件，并增加顶层 main/types 与 package.json 导出，兼容 CJS 与 node10 解析。
- 7991f37: 收紧受控模式主题同步观察范围，并仅在接受期望主题值时判定成功，避免无关 data-* 变更造成假同步。
- 6c4f8b8: QR_GRID_CELL_PX 改为复用 CELL_SIZE_DEFAULT，统一 QR_GRID 默认格距的单一来源。
- 45ad911: 统一降级路径的错误语义：domUpdate 同步抛错时返回会 reject 的 finished，正常更新仍保持同步落地。
- 5a4108d: 将 isDevEnvironment 收敛到 core 并公开导出，React 与 Vue 适配层复用同一实现。
- c13a65a: 校验 animationType 与 easing 输入，非法值静默回落默认值，避免 CSS 注入面。
- 7487edd: 为 blurMaskCache 增加 64 条 LRU 上限，避免长时间运行或反复调参时模块级缓存无界增长。
- 615b94a: 补充 @nuxt/schema optional peerDependency，确保 Nuxt 模块声明可被消费者解析。
- 5b4e60d: React 与 Vue 适配层在切换到受控模式时停止主题类观察器，避免双模式镜像互相覆盖。

## 0.7.0

### Minor Changes

- cd33445: `reverse` 补接 `HEXAGON`（接入面 10 → 11 个类型）：尖顶朝上的六边形洞从视口六边向触发点收拢。
  
  - **构造**：三条透明芯条带默认 `add`——轴取 90° / 150° / 210°（90° 法向水平 ⇒ 左右竖直边、上下出顶点 = 尖顶，与正向蒙版朝向一致），每层 `linear-gradient(Adeg, #000 0 calc(S−v×0.8661−0.5px), transparent …, #000 calc(S+v×0.8661+0.5px))`，透明区取交集 = 六边形洞，免 `@supports`；与 DIAMOND 的洞式条带同一构造类。边心距 `a = ceil4(cos30°) × v = 0.8661v`，向上取整防欠覆盖（round2 的 0.87 会让内切半径小 0.4%）。
  - **几何**：`S = L/2 + (触发点 − 视口中心)·u` 烘进 px 常量；条带是**双侧**约束，`needed = max over (视口角 p, 轴法向 u) of |(p−c)·u|`（与 TRIANGLE 半平面的单侧 needed 不同）、`from = 1.05 × needed / 0.8661`、`to = 0`——不复用正向欧氏外接圆余量（多留 14.7%，起手空转 125ms → 240ms）。
  - **范围决策（P3-11 补全，2026-11-23）**：预检（同 `TRIANGLE` 一份报告）早已逐像素过关；首轮「只接 TRIANGLE」因 HEXAGON 与 CIRCLE 同帧区分度仅 6.75% / 15.87（略高于 DIAMOND vs CIRCLE 基线 7.06% / 16.84），本次需求方改判都接、连同发版。`STAR` 真凹维持不做：add / intersect / subtract 三种合成的构造空间已穷举（交集恒凸；过中心扇区并集 = FAN@5 撞车；subtract 近似伤中腔）。文档站画廊 HEXAGON 卡挂 `Reverse` 三档控件。
- 2297d4b: `reverse` 补接 `TRIANGLE`（接入面 9 → 10 个类型）：顶点朝上的等边三角形洞从视口三边向触发点收拢。
  
  - **构造**：三个半平面默认 `add`——三条边取内法向 0° / 120° / 240° 的 `linear-gradient`（边界靠视口外一侧 `#000`、洞内一侧 `transparent`），透明区取交集 = 三角形洞，免 `@supports`；与 DIAMOND 的洞式条带同一构造类（**凸多边形 = 半平面/条带的交集**）。内切半径 `a = v × 0.5`（外接圆 = 2a）；±0.5px 斜坡是洞边抗锯齿，同 DIAMOND。
  - **几何**：`S = L/2 + (触发点 − 视口中心)·u` 烘进 px 常量（`L = |W·sinA| + |H·cosA|`）；`from = 1.05 × needed / 0.5`（`needed = max over (视口角 p, 内法向 u) of −(p−c)·u`，洞盖满视口的充要条件）、`to = 0`——不复用正向欧氏外接圆余量（照抄多留 ~12%，起手空转 125ms → 240ms）。
  - **范围决策（P3-11 预检，2026-11-23）**：只接 `TRIANGLE`。预检同时证明 `HEXAGON` 构造可接（同为凸多边形），但与 `CIRCLE` 同帧区分度仅 6.75% / 15.87（基线 DIAMOND vs CIRCLE 7.06% / 16.84），收益不足未接；`STAR` 真凹、无半平面构造，维持不做。原「形状族斜线轮廓无静止盒子绕路」的理由经预检证伪，分界修正为**凸 vs 凹**（roadmap §4 / requirements §7 已同步）。文档站画廊 TRIANGLE 卡挂 `Reverse` 三档控件。

## 0.6.2

### Patch Changes

- 0482a31: 修正 npm 包页显示的语言：中文 README 移到 `docs/README.zh-CN.md`。0.6.1 把中英两份都放在包根目录，npm registry 把 `README.zh-CN.md` 误当成包页 readme（线上显示的是 228 行中文版）；挪进 `docs/` 后 tarball 只含英文 `README.md`，中文全文仍随仓库提供。

## 0.6.1

### Patch Changes

- 0c66551: README 拆成英文精简版 + 中文全文两份：`README.md` 改为英文（GitHub 与 npm 默认展示，npm 只渲染这一份），原中文全文移入 `README.zh-CN.md`，两份顶部各带语言切换。英文版只保留稳定骨架（安装 / 最小示例 / 类型表 / options 表 / 契约），0.1.x / 0.2.0 / 0.3.x 迁移历史与逐类参数细节只留在中文版。包内容新增 `README.zh-CN.md`，`verify:package` 白名单同步放行。

## 0.6.0

### Minor Changes

- c4c83bd: **Breaking（仅类型面）**：移除 11 个仓内与公开面均无消费的类型导出——`ShapeAnimationType`、`MaskGeometry`、`Point`、`QrGridMaskSpec`、`Size`、`BuildAnimationCSSParams`、`DomUpdateResult`、`RunThemeTransitionParams`、`RunThemeTransitionResult`、`StoredTheme`、`WaitForThemeSyncOptions`。它们仍是内部实现的一部分（多为公开函数的参数/返回值签名），结构类型推断不受影响，仅不能再从包入口按名 `import type`。运行时行为与全部值导出零变化。0.x 阶段按 minor 承载破坏性变更（沿 0.2.0 删四向类型、0.4.0 删 `CIRCLE_REVERT` 的先例）。

## 0.5.1

### Patch Changes

- 9f4d4ec: 修 npm 包首页的裂图，并把 README 门面换成宣传片封面。
  
  - **裂图根因**：`package.json` 的 `files: ['dist']`，`assets/` 不进 tarball，而 npm 的 README 渲染不解析
    `./assets/...` 相对路径——同一份 Markdown 在 GitHub 正常、在 npm 页面是裂图。门面图片与两处 `LICENSE`
    链接一并改为绝对地址（图片走 `raw.githubusercontent.com`，链接走 GitHub blob 页）。
  - **门面改版**：删掉 `## 📸 预览` 小节（文档站首页截图 `assets/screen.jpg` 一并移除，README 不再需要静态截图），
    改为一张 16:9 宣传片封面整块可点，跳转抖音；上方补一行居中的入口链接（文档站 / 宣传片 / npm / 开发规范）。
  - **影响面**：`dist/` 产物逐字节不变，本版本只改随包发布的 README。

## 0.5.0

### Minor Changes

- 15f4ead: 参数化小项（不占类型名额）：`CURTAIN` 接入 `direction`，`QR_GRID` 格距与格子形状放开为选项。
  
  - **`CURTAIN` + `direction`**（v1.15 前对该类型静默）：`direction` 在 CURTAIN 上映射的是**开合轴**而非四向——`ltr` / `rtl` → 水平幕布（左右开，观感一致，中线对称没有左右之分）、`ttb` / `btt` → **垂直幕布**（上下开），即只有两种视觉形态。默认 `ltr` 下注入 CSS 与此前逐字节一致。`reverse` 的两层板随轴切换（垂直轴 = 上板 180deg + 下板 0deg 向中线合拢）。
  - **`QR_GRID` + `cellSize`**（px，合法区间 `[16, 200]`，默认 `64`，越界静默回落）：格距是每格方块/圆点的边长与平铺周期，软边按叶片同款比例策略收缩。
  - **`QR_GRID` + `cellShape: 'square' | 'dot'`**（默认 `'square'`，非法值静默回落）：`'dot'` 为单层平铺 `radial-gradient` 圆点格，免 `@supports`（不需要双层 `intersect`），圆点直径终值 ≥ 格距 × √2 保证末帧无缝；圆点从每格中心**同步**生长，`direction` 对圆点格静默（单层平铺没有推进轴，四向观感一致）。
- 893d080: `reverse` 补接 `DIAMOND`（接入面 8 → 9 个类型）：菱形洞从视口四边向触发点收拢。
  
  - **构造**：两条对角「洞式条带」默认 `add`——透明区 = 两芯交集 = 菱形（`max(|dx+dy|, |dx−dy|) = |dx|+|dy|` 恒等式），条带两端实心保证末帧零残留；免 `@supports`（设计阶段猜测的 intersect + 门控被预检证伪：intersect 给出的是两芯并集 = 八角星）。
  - **几何**：触发点投影 `S = L/2 + (触发点 − 视口中心)·u` 烘进 px 常量；`from = 1.05 × v0`（`v0` = 四角 (|dx|+|dy|)/√2 最大值，菱形盖住视口的充要条件）、`to = 0`。
  - **预检**：jitter-lab 与 CIRCLE reverse / SQUARE reverse / DIAMOND 正向同时间轴 A/B——帧证据（菱形洞顶点精确命中预测位置、四条 45° 直边收缩）+ 与 CIRCLE-reverse 区分度（5.0–6.4%）≈ 已发布家族自身量级（SQUARE-vs-CIRCLE 正向 1.1–7.2%）。文档站画廊 DIAMOND 卡挂 `Reverse` 三档控件。
- 7bc4e58: `reverse` 补接 `SQUARE` / `RECTANGLE` / `CIRCLE_BLUR`（接入面 5 → 8 个类型），三者的反向构造是**静止盒子 + 渐变补集**（蒙版盒子完全静止、只动注册属性），不碰正向那条 `mask-size` / `mask-position` 路径，因此不引入设备像素对齐抖动：
  
  - **SQUARE / RECTANGLE**：四块边缘板 `add`（默认合成，免 `@supports`），中心掏「触发点 ± 半宽」的洞从全屏收到 0。RECTANGLE 的洞按轴归一保持视口比例，不与 SQUARE 的正方形洞撞观感。
  - **CIRCLE_BLUR**：径向洞 + 宽羽化，羽化宽度对齐正向 `feGaussianBlur` 的像素 σ，收拢软边与正向模糊边观感一致；末帧过冲一整段羽化宽，零残留。
  
  三类型探针实测首帧全隐 / 末帧零残留 / 推进单调（6400 采样点），引擎矩阵 WebKit / Chrome / Firefox 录像全绿。形状族其余 4 个（`DIAMOND` / `HEXAGON` / `TRIANGLE` / `STAR`）维持不接入：静止盒子绕路依赖轴对齐洞边界，对斜线轮廓不成立。文档站画廊三张卡同步挂 `Reverse` 三档控件。

## 0.4.0

### Minor Changes

- 92b8d13: 新增 `reverse` 选项（反向揭开），并移除 `ThemeAnimationType.CIRCLE_REVERT` 类型与导出函数 `getCircleRevertMaskGeometry`（**breaking**，动画类型 16 → 15 种）：
  
  - **三态取值** `boolean | 'auto'`，默认 `false`：
    - `false` —— 总是正向（现状行为，不变）
    - `true` —— 总是反向：新主题从四周显出、向触发点收拢
    - `'auto'` —— 切暗正向、切亮收起，即 `CIRCLE_REVERT` 原本的语义
  - **迁移**：`{ animationType: ThemeAnimationType.CIRCLE_REVERT }` → `{ animationType: ThemeAnimationType.CIRCLE, reverse: 'auto' }`。注入的 CSS 只在 keyframes 名上不同（`theme-switch-circle-revert` → `theme-switch-circle`），逐帧观感一致。想无论切哪个方向都收拢，写 `reverse: true`——那是 0.3.x 没有的形态。完整说明见 README「从 0.3.x 升级（0.4.0 破坏性变更）」。
  - **为什么不是布尔**：`CIRCLE_REVERT` 的语义是"跟随切换方向"，布尔的两个值都不等于它。做成布尔就只能让类型和选项两套写法并存，反而更乱；三态才删得掉那个类型。
  - **与 `direction` 正交**：`direction` 决定推进轴，`reverse` 决定从内还是从外揭开。`BLINDS` / `SCAN` / `QR_GRID` 有意不接入——它们的 `direction` 已经覆盖了那根轴，再接入会留下重复组合。
  - **`CIRCLE` / `FAN` / `RIPPLE` / `CLOCK_SWEEP` / `CURTAIN` 五个生效**（依次：圆面向内收拢 / 扇叶合拢 / 水面内收 / **逆时针扫开** / 两扇幕布向中线合拢），其余 10 个类型传了静默忽略、非法值静默回落 `false`。
  - **为什么形状族 6 个不能反向**：反向必须动 `mask-size`，而那正是此前排查过的蒙版层设备像素对齐抖动病根，做不到无副作用。`CURTAIN` 一度也按这条被判"做不到"（24px 羽化的对称透明带塌到零宽时两侧斜坡交叉出凹陷，末帧留约 38px 居中半透明带），**那是错判**——单渐变取补确实无解，换两层 + 默认 `mask-composite: add`（取最大 alpha）后末帧零残留。`FAN` 能做是因为它硬边无羽化：两组 stop 同归 0deg，带子塌零而不留缝。教训：证伪一个方案之前要先穷举构造空间。
  - **`getCircleRevertHoleGeometry`（洞式收起的几何）保留原名导出**，现在由 `CIRCLE + reverse` 消费；`styles.ts` 一并删掉 V1.5 那条"收起挂旧截图层 + `z-index: 1`"的路径与 `revertDirection` 参数（V1.6 起洞式已是默认，那条分支只有公开 API 走得到）。
  - 文档同步：README 类型表 / options 表 / 新增升级一节，需求文档 §10 v1.10–v1.13，文档站与四个 playground 的上述五个卡各加 `Reverse` 三档控件（CIRCLE_REVERT 卡移除），门面截图重拍。

## 0.3.0

### Minor Changes

- 5997b7c: 新增第 16 种动画类型 `ThemeAnimationType.CURTAIN`（双开门）：
  
  - **观感**：新主题自屏幕中线向两侧对称推开，像拉开幕布。起始帧中缝先透出一道约 24px 的光，随后向两边展开。
  - **零新机制、零新参数**：属于"px 驱动 + 无触发点"一族，直接落进现成的 `isRevealAnimationType` / `getRevealMaskSpec` 分发器——`orchestrate.ts` 与 `styles.ts` 一行未改。不消费 `direction`（中线对称没有方向语义），也不消费触发元素几何。
  - **新增导出**：`getCurtainRevealSpec` 与常量 `CURTAIN_FEATHER_PX`（软边宽度 24px；末帧要 `to = 视口宽 + 2 × 软边` 才能把两条软边都推出画面）。
  - 非破坏性：其余 15 种类型的行为不变。
  - 顺带：README 不再写死动画类型数量（特性清单与 options 表改成"分族 + 指向下方类型表"，首段枚举加"等"字），文档站 hero 仍保留数字作为门面卖点。
  - 文档同步：README 类型表、需求文档 §10 v1.9、文档站 hero / features / SEO、画廊第 16 张卡、四个 playground 类型清单与文案、门面截图按既有规格重出。
- 60a3377: 新增第 13 种动画类型 `ThemeAnimationType.RIPPLE`（水滴涟漪）与配套选项 `waveWidth`：
  
  - **观感**：新主题仍以触发点为圆心向外揭开，但揭开前缘不是一条干净的边，而是主波峰 + 两圈衰减余波构成的环带（α 依次 0.5 / 0.275 / 0.151），呈水滴落入水面的涟漪感。`waveWidth`（默认 18，合法区间 `[8, 60]`，越界静默回落）控制相邻两圈波峰的间距。
  - **零新机制**：复用 BLINDS / SCAN 那套属性驱动揭开（`@property --theme-switch-reveal` + 完全静止的蒙版盒子），只是渐变换成 `radial-gradient` 并把波源中心写进串里——浏览器支持面与 BLINDS / SCAN 完全一致；`@property` 不可用时同样退化为直切，状态仍然正确。
  - **新增导出**：`getRippleRevealSpec` / `isRippleAnimationType` / `getRippleFrontExtentPx`，常量 `RIPPLE_TRAIL_COUNT` / `RIPPLE_CREST_ALPHA` / `WAVE_WIDTH_DEFAULT` / `MIN_WAVE_WIDTH` / `MAX_WAVE_WIDTH`。余波圈数与衰减系数固化为常量、未开放为选项（沿 `SCAN_BAND_*` / `QR_GRID_CELL_PX` 的先例）。
  - 非破坏性：其余 12 种类型的行为与选项语义不变，`direction` 对 `RIPPLE` 静默无效；`ResolvedAnimationOptions` 多一个 `waveWidth` 字段。
  - 文档同步：README 类型表与 options 表、需求文档 §10 v1.7、文档站画廊第 13 张卡（卡内波长档位 10 / 18 / 34px）与 hero / features / SEO 文案、四个 playground 的类型清单与 `waveWidth` 控件。
- c322383: 新增角度驱动族两个类型 `ThemeAnimationType.CLOCK_SWEEP`（时钟扇形）与 `ThemeAnimationType.FAN`（扇叶旋开），以及配套选项 `bladeCount`：
  
  - **`CLOCK_SWEEP`**：新主题以触发点为轴心，从 12 点方向顺时针扫出扇形，前缘带 12° 软尾（`CLOCK_SWEEP_TAIL_DEG`）。
  - **`FAN`**：`bladeCount` 片楔形扇叶（默认 8，合法区间 `[4, 16]` 的**整数**，非法静默回落）同时从各自周期的起始边旋开，末帧拼成整屏。观感是"扇叶旋开"而不是相机光圈的"中央孔径收缩"——后者需要半径维度，conic 表达不了，故定名 FAN。
  - **注册属性分名**：角度族用新的 `--theme-switch-sweep`（`@property` 的 syntax 一经注册不可改，`<angle>` 不能与 `<length>` 的 `--theme-switch-reveal` 同名）。为此 `buildRevealAnimationCSS` 不再把单位写死，改由蒙版规格的 `varName` / `unit` 决定——px 族（BLINDS / SCAN / RIPPLE）的输出逐字节不变。
  - **角度族免掉覆盖半径计算**：conic 覆盖的是角度而不是面积，扫满一周即盖住整平面，不存在 CIRCLE 家族那套"终半径要够到视口最远角"的系数。
  - **新增导出**：`getClockSweepRevealSpec` / `getFanRevealSpec` / `getFanBladeStepDeg` / `getSweepMaskSpec` / `isSweepAnimationType`，常量 `SWEEP_VAR` / `FULL_CIRCLE_DEG` / `CLOCK_SWEEP_TAIL_DEG` / `BLADE_COUNT_DEFAULT` / `MIN_BLADE_COUNT` / `MAX_BLADE_COUNT`。
  - 非破坏性：其余 13 种类型的行为不变，`direction` / `waveWidth` 对这两个新类型静默无效。旋转方向（顺 / 逆）暂未开放，也没新增参数。
  - 文档同步：README 类型表与 options 表、需求文档 §10 v1.8、文档站画廊第 14–15 张卡（FAN 卡带扇叶数 6 / 8 / 12 档位）与 hero / features / SEO 文案、四个 playground 的类型清单与 `bladeCount` 控件；门面截图按既有规格重出。

### Patch Changes

- eaa2e3d: 文档站首页 UI 层迁到 [beUI](https://beui.dev)（shadcn registry `@beui`，copy-paste 源码落在 `apps/docs/components/motion/**`）。**npm 包产物不变**，本条只记录门面与文档站的变更：
  
  - FAQ 换 `BouncyAccordion`（弹簧高度 + 分组圆角），框架切换换 `Tabs`（共享布局滑块），复制按钮换 `StatefulButton`（复制 → 已复制），Hero 标题/副标题换 `TextReveal`（逐词 / 逐字级联），眉标与卡片标签换 `AnimatedBadge`
  - 顶栏改胶囊圆角、锚点全部改用 beUI `Button`、新增 npm 入口，并支持滚动到哪一节高亮跟随；窄屏只保留 GitHub 图标以免 logo 折行
  - Quick Start 代码块加语法高亮（`prism-react-renderer`，配色挂 CSS 变量，暗色切换不重渲染、不闪未着色代码；内置包缺 `vue` 语法，用 `markup` + `typescript` 注册了一个）
  - 品牌图标自建（simple-icons 的 GitHub / npm 路径），替换已废弃的 lucide 品牌图标
  - 滚动条改细（10px 轨道 / 6px 圆角滑块）、颜色跟随主题、hover 加深，代码块一并纳入自绘
  - Hero 与 Quick Start / Playground 文案精简；`ThemeToggle` 的 ref 改为无条件挂载——motion 组件只转发一次 ref，原先延迟传法会让库拿不到触发元素、动画回落到视口中心
  
  依赖面：移除 `@radix-ui/react-accordion`、`@radix-ui/react-slot`、`class-variance-authority`（beUI 只用到已有的 `clsx` / `tailwind-merge` / `motion` / `lucide-react`），新增 `prism-react-renderer`。

## 0.2.0

### Minor Changes

- caefb1b: 新增三种属性驱动动画类型与 `direction` / `slatWidth` 选项，并移除四向擦除类型（**breaking**）：
  
  - `BLINDS` 百叶窗：叶片逐条揭开，`direction` 控制叶片方向与扫开方向（LTR/RTL/TTB/BTT），`slatWidth` 控制叶片宽度（16–200px，默认 72，越界静默回落默认）
  - `SCAN` 扫描：硬边扫开 + 前缘半透明光束带，`direction` 控制扫开方向
  - `QR_GRID` 方块格子：百叶窗的二维版——"列约束 ∩ 行约束"双层渐变蒙版 intersect 出逐格方块，方块随动画同步生长、末帧融为整屏；`direction` 决定锚定方位（LTR 左上 / RTL 右上 / TTB 顶边中点 / BTT 底边中点）；经 `@supports (mask-composite: intersect)` 门控，不支持的引擎自动降级为推进轴单层条带（观感同百叶窗），状态始终正确
  - 新增 `direction` 选项（`ThemeAnimationDirection` 常量，默认 `ltr`），当前由以上三种类型消费，后续类型可复用；三种类型均无触发点、不消费 `ref` 中心
  
  **Breaking**：移除 `ThemeAnimationType.LTR / RTL / TTB / BTT` 四个类型与 `DirectionalAnimationType` 类型、`BAR_MASK_IMAGE` / `BAR_START_PX` / `getDirectionalMaskGeometry` / `isDirectionalAnimationType` 导出。四向扫开能力由 `SCAN` + `direction` 承接（SCAN 额外带前缘光束；如需纯硬边，视觉差异仅前缘 12px 光束带）。
  
  实现机制：三者为仓库首批"注册属性驱动"常规类型（`@property --theme-switch-reveal` + 静止蒙版盒子），与 CIRCLE_REVERT 收起方向的洞式蒙版同一机制。

## 0.1.0

### Minor Changes

- 67f59a8: 新增 8 种动画类型（总 5 → 13）：`CIRCLE_REVERT`（方向感知的暗色圆：切到暗色时暗色圆从点击点扩散，切回亮色时暗色圆收起进点击点，来回切换自然产生一次扩散、一次收起）、`CIRCLE_BLUR`（圆形模糊扩散，新增 `blurAmount` 选项默认 2，模糊蒙版仅挂新截图层、旧层完整垫底）与 6 种中心扩散形状 `SQUARE` / `DIAMOND` / `RECTANGLE` / `HEXAGON` / `TRIANGLE` / `STAR`（观感对齐 magicui，内切半径保证完全覆盖视口）。全部仍走 mask 动画，Safari 兼容约束不变；React / Vue / Nuxt 适配层零改动，Nuxt 自动导入对新增类型值/类型自动生效。
  
  **行为变更**：`duration` 默认值 400 → 750（体感反馈：400ms 偏快）；样式表内 `var(--theme-switch-duration, …)` 兜底同步。显式传入 `duration` 的调用方不受影响。
- 33077d4: **首次发布 0.1.0**：跨框架主题切换动画库。用户点击切换 light / dark 时，新主题以指定形状"揭开"覆盖旧主题，而非生硬跳变。
  
  - **实现路线**：基于 View Transitions API（`document.startViewTransition`），向 `<head>` 注入临时样式，对 `::view-transition-new(root)` 做 **mask 动画**；不使用 clip-path / WAAPI，兼容 Safari 18+（Chrome / Edge 111+、Firefox 144+）。
  - **单包多入口**：`theme-switch-animation`（框架无关 core）/ `theme-switch-animation/react` / `theme-switch-animation/vue` / `theme-switch-animation/nuxt`，覆盖 React 18+、Vue 3+、Next.js（App Router，复用 `/react`）与 Nuxt 3+（模块 + 自动导入）。
  - **13 种动画类型**（`ThemeAnimationType`）：圆形扩散 / 收起 / 模糊（`CIRCLE` / `CIRCLE_REVERT` / `CIRCLE_BLUR`）、四向擦除（`LTR` / `RTL` / `TTB` / `BTT`）、形状扩散（`SQUARE` / `DIAMOND` / `RECTANGLE` / `HEXAGON` / `TRIANGLE` / `STAR`）；中心扩散类以触发元素中心为圆心。
  - **非受控模式**（默认）：库内管理 `localStorage`（key `theme-switch-animation`）与 `<html>` 上的 `darkClassName`，零配置开箱即用；多实例与跨标签页自动同步。
  - **受控模式**：同时传 `isDark` + `onChange` 即接入 `next-themes`、`@nuxtjs/color-mode` 等外部主题状态；库不碰存储与类名，以 MutationObserver 等待外部 DOM 同步后截图，300ms 超时兜底直切。
  - **降级**：不支持 View Transitions、`prefers-reduced-motion: reduce`、SSR 渲染阶段均直接切换，状态始终正确；Next RSC / Nuxt SSR 无 hydration 报错。
  - **可定制**：`duration`（默认 750ms）/ `easing`（任意合法 CSS timing-function，经 CSS 变量注入）/ `darkClassName` / `blurAmount`；底层 `runThemeTransition`、蒙版几何与样式构建函数亦从主入口公开导出，供自定义集成。
- 551bdde: 可靠性与一致性修复，及小幅 API 增强（core / React / Vue / Nuxt）：
  
  **行为修复**
  
  - **Vue 适配层模式快照脱钩**：`mode` 改为动态判定（computed）——options 传响应式来源时，先按非受控使用、后补上 `isDark` + `onChange` 转受控，`isDark` 返回值与真实切换路径不再脱钩；移除永不触发的死 `watch`。
  - **CIRCLE_REVERT 方向感知在受控模式下失准**：`runThemeTransition` 新增 `nextIsDark` 参数，适配层受控模式显式传入目标状态。此前从 `<html>` class 反推，`data-theme` 型外部系统（如 color-mode `attribute="data-theme"`）永远没有 dark class，方向恒判"扩散"。
  - **动画样式清理定时器跨文档互删**：清理定时器按 document 记账——此前 iframe / 多文档场景下，B 文档的转场会取消 A 文档的清理定时器，导致 A 的 `::view-transition-*` 样式永久残留。
  - **受控模式超时降级语义**：外部系统 300ms 未同步时立即 `skipTransition()` 跳过转场，不再播放一段"旧→旧"的空转动画；超时结算前会复查一次目标状态（观察回调异常或极端时序的兜底）。
  
  **API 增强**
  
  - `useThemeAnimation`（React / Vue）返回值新增 **`finished`**：最近一次切换动画的结束 Promise，可用于动画期间禁用按钮等；库内已消化 rejection，不产生 unhandledrejection 噪音。
  - 新增公开导出 **`SKIP_TRANSITION`**：`domUpdate` 返回它表示"新截图尚未就绪"，`runThemeTransition` 会立即跳过转场（自定义集成场景用）。
  - 新增公开导出 **`observeThemeClass`**：以 `<html>` 暗色类名为事实源的观察器（含 storage 跨标签页同步）。
  - **非受控多实例 / 跨标签页状态同步**：同页多个 `useThemeAnimation` 实例的 `isDark` 现以 html class 为事实源镜像（此前各自为政，只有被点击的实例更新）；其它标签页的切换经 storage 事件同步。
  
  **防御性修复**
  
  - 样式注入 / 清理只匹配 `<style>` 节点（固定 id 与页面元素撞名时不误删）；转场样式身份判定改用节点引用。
  - `startViewTransition` 同步抛错时回滚已注入样式，`domUpdate` 仍按降级语义执行一次，错误原样冒泡。
  - 修正 `CIRCLE_BLUR` 的注释漂移（模糊蒙版只挂新截图层，旧层完整垫底）。
  
  **打包**
  
  - peerDependencies 补 **`react-dom: ">=18"`**（optional，与 `react` 同级）：`theme-switch-animation/react` 在转场回调内经 `react-dom` 的 `flushSync` 同步渲染，此前只声明了 `react`，pnpm 严格隔离（`node-linker=isolated` + `hoist=false`）等布局下子路径可能解析不到 `react-dom`。npm / yarn 与 pnpm 默认布局不受影响。

### Patch Changes

- 8eec036: 修复 `CIRCLE_REVERT` 收起（暗 → 亮）时的抖动与横带闪烁：收起方向不再给旧截图层加蒙版并 `z-index: 1` 置顶，改为在**新截图层**上用"反向蒙版（圆内透明、圆外不透明）"露出旧主题——层序回到 UA 默认，与 `CIRCLE` 的渲染结构完全一致。
  
  同时把蒙版盒子完全静止（`mask-size: 100% 100%` / `mask-position: 0 0`），只动画一个新注册的自定义属性 `--theme-switch-radius`（`@property` 注册为 `<length>`）来改变"洞"的半径。原先逐帧动画 `mask-size` / `mask-position` 会被合成器按设备像素对齐，实测圆心每帧被推 0.5–1px（`σ 0.329px`），改为静止盒子后降到 `σ 0.011px`；逐像素回归对比两种实现的渲染差异 ≤0.068/255（仅圆弧 1px 抗锯齿边不同），视觉等价。
  
  - 新增导出：`HOLE_RADIUS_VAR`、`getCircleRevertHoleGeometry`；`buildAnimationCSS` 新增可选参数 `holeGeometry`
  - `::view-transition-old(root)` 在收起方向不再被加蒙版（仅保留 `animation: none` / `mix-blend-mode: normal` 重置）
  - 兼容性：`@property` 在 Chrome 85+ / Safari 16.4+ / Firefox 128+ 均可用，覆盖全部支持 View Transition 的版本；仍是纯 mask 实现（无 clip-path / WAAPI），但"在 view-transition 伪元素上动画注册自定义属性"尚未在 Safari 真机验证
