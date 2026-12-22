# 全仓只读审计报告（2026-12-22）

> **一次性审计报告**：记录 2026-12-22 对仓库现状的审计结论，不随后续修复改写。
> 配套的修复优化计划见 [`audit-2026-12-22-remediation-plan.md`](./audit-2026-12-22-remediation-plan.md)。
> 按 `AGENTS.md` 的 docs 约定，报告与计划作为本次审计的一组归档文件放在 `docs/archive/`。

- **审计对象**：`theme-switch-animation` @ `62cfb24`（审计时 `HEAD == origin/main`）
- **版本状态**：`package.json` version `0.8.0`，最新 tag `v0.8.0`
- **工作树**：审计执行阶段开始与结束时（本报告落盘前）均干净；本报告落盘仅新增审计文档，不包含代码修复
- **审计维度**：核心动画几何、转场编排、框架适配、SSR/降级、测试与验收、发布链路、依赖与供应链、文档站、playgrounds、活文档与待办
- **取证方式**：源码逐行审查、多路交叉复核、只读门禁与运行时探针、现有发布产物校验、git/npm/changesets 状态核对

---

## 0. 总体结论

项目整体架构清晰，core 与框架适配层职责划分合理，降级路径、样式清理竞态、类型检查、单元测试和发布产物校验都有较好基础。

但本次审计确认了 **4 个高优先级功能缺陷**：

1. `CIRCLE_BLUR` 的终尺寸公式在常规角落触发和超大视口下欠覆盖，违反“末帧整平面实心”的硬约束。
2. 纯 `data-theme` 等属性受控模式在暗→亮时可能立即假同步，导致转场截到旧主题。
3. 非受控模式的“跨标签页同步”只回读本页 class，并未应用其它标签页的新主题。
4. Svelte boolean 受控模式会乐观改写本地状态，外部拒绝更新时界面可能与真实主题不一致。

此外：

- 多份设计、发布和需求文档已明显漂移，部分内容会误导后续修复或发布操作。
- 当前 `main` 有公开 API 类型新增，但没有对应 changeset，下一版发布流程存在阻塞风险。
- 测试虽然全绿，但若干测试只验证公式字符串、单向路径，甚至固化了错误行为。
- 现有待办不能真实清零：有 1 项实质设计工作和 2 项外部验证项仍未完成；本次审计还新增了必须处理的修复项。

**建议：在完成 P0 修复及对应真实浏览器/回归验证前，不发布新版本，也不继续宣称“所有类型末帧完全覆盖”“跨标签页/受控同步可靠”。**

---

## 1. 实际验证结果

| 检查 | 结果 |
|---|---|
| 根 `pnpm lint` | 通过 |
| 根 `pnpm typecheck` | 通过 |
| 根 `pnpm test` | **14 个测试文件、354 条测试全部通过** |
| `pnpm -C apps/docs lint` | 通过，Biome 检查 43 个文件 |
| `pnpm -C apps/docs typecheck` | 通过 |
| React / Vue / Svelte / Next playground typecheck | 全部通过 |
| `pnpm verify:package` | 通过，现有 `dist` 的 21 个发布文件、exports、Nuxt runtime 均符合预期 |
| 五个 package 子路径导入 | 通过 |
| `pnpm audit` / `pnpm audit --prod` | 当前无已知漏洞 |
| `pnpm exec changeset status --since=v0.8.0` | **失败：没有新增 changeset** |
| 审计执行阶段结束时（落盘前）工作树 | `git status --short` 无输出，保持干净 |

### 1.1 本次未执行的验证

为避免产生或覆盖构建产物，本次审计没有运行：

- `pnpm build`
- `pnpm -C apps/docs build`
- `pnpm test:acceptance`
- WebKit / Blink / Firefox 引擎矩阵
- Nuxt playground 的本地 typecheck（其流程会触发构建/prepare）

因此，本报告不声称已经完成真实浏览器视觉验收。

### 1.2 CI 静态核对

[`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) 已包含：

- Node 22 / 24 双矩阵；
- 根 lint / typecheck / test / build / verify:package；
- 文档站 lint 和 **Build docs**；
- 文档站与全部五个 playground 的 typecheck，包括 Nuxt。

所以“CI 没有文档站构建”不是本仓库当前问题。真正的缺口是 changeset 完整性、真实浏览器验收和若干针对性回归用例。

---

## 2. P0：高优先级功能缺陷

### 2.1 `CIRCLE_BLUR` 末帧存在确定性欠覆盖

位置：[`packages/core/src/masks.ts:263-317`](../../packages/core/src/masks.ts#L263-L317)

当前构造：

- SVG `viewBox=100`，圆半径 `r=25`，所以未模糊圆半径为 `endSize / 4`。
- 终尺寸为：

```text
min(8000, max(4 × (longestSide + 200), 2.5 × maxRadius))
```

它既没有严格按最远角距离反推，又没有为高斯模糊保留足够实心区域，8000 封顶还会进一步截断。

几何复核结果：

| 场景 | 最远角距离 | 最终名义圆半径 | 结果 |
|---|---:|---:|---|
| 800×600，触发点 `(0,0)` | 1000px | 1000px | 角点恰在圆边，高斯模糊后不可能完全不透明 |
| 1920×1080，触发点 `(0,0)` | 2202.91px | 2000px | 未计模糊已缺约 **202.91px** |
| 4000×3000，中心触发 | 2500px | 2000px | 未计模糊已缺 **500px** |

默认 `blurAmount=2` 时，800×600 角落场景的模糊 σ 约为 96px，因此这不是“边缘观感略重”，而是四角可能仍混有旧主题。

现有测试 [`packages/core/src/masks.test.ts:301-314`](../../packages/core/src/masks.test.ts#L301-L314) 只验证中心点尺寸字符串和 8000 数字，没有验证：

- 角落或偏心触发；
- 模糊后的 alpha；
- cap 激活后的四角覆盖。

源码注释把 cap 后的问题描述为“模糊边缘略重，可接受”，与项目的末帧硬约束冲突。

**修复方向：**

1. 按 `maxRadius + 足够羽化余量` 反推终尺寸，不能依赖 `longestSide` 或当前的 `2.5 × maxRadius` 兜底。
2. 8000 上限与覆盖冲突时，应改变内部构造或明确降级，不能静默欠覆盖。
3. 增加常规分辨率四角、偏心触发、超大视口，以及真实浏览器 `t=1` 像素测试。

### 2.2 纯 `data-theme` 模式暗→亮会假同步

位置：[`packages/core/src/controlled-sync.ts:43-49`](../../packages/core/src/controlled-sync.ts#L43-L49)

当前判断是：

```text
class 状态符合目标 OR 任一主题属性符合目标
```

在纯属性集成中，旧 DOM 为：

```html
<html data-theme="dark"></html>
```

准备切到亮色时：

- `nextIsDark=false`；
- 根元素本来就没有 `dark` class；
- 因而“没有 dark class === false”立即成立；
- 即使外部系统尚未写入 `data-theme="light"`，也会直接返回同步成功。

React、Vue、Svelte 都复用该逻辑，所以三者都会受影响。

只读运行时探针已复现：

```json
{"syncResult":true,"attribute":"dark"}
```

即属性仍是旧的 `dark`，同步函数却已经返回成功。

现有测试 [`packages/core/src/controlled-sync.test.ts:44-55`](../../packages/core/src/controlled-sync.test.ts#L44-L55) 分别测试 class 暗→亮和属性亮→暗，恰好漏掉了属性暗→亮。

**修复方向：**

- 明确当前事实源；存在已知主题属性且与目标冲突时，不能仅凭缺失 class 判成功。
- 增加属性暗→亮的“更新前不得 resolve、更新后 resolve、未更新超时 false”测试。
- 三个适配层分别补反向异步更新用例。

### 2.3 “跨标签页同步”没有应用其它标签页的新主题

位置：[`packages/core/src/uncontrolled.ts:69-84`](../../packages/core/src/uncontrolled.ts#L69-L84)

`storage` 事件处理器目前只调用 `read()`，而 `read()` 仅回读本页 class：

- 没有读取 `event.newValue` 或新的 storage 值；
- 没有调用 `applyThemeClass`；
- 其它标签页的 storage 事件本身也不会替本页修改 `<html>`。

运行时探针结果：

```json
{"observed":[false],"hasDarkClass":false}
```

收到 `newValue='dark'` 后，本页仍未进入暗色。

更严重的是，[`packages/core/src/uncontrolled.test.ts:160-177`](../../packages/core/src/uncontrolled.test.ts#L160-L177) 明确断言收到事件后仍保持 false，然后由测试手工添加 class，等于固化了错误契约。

**修复方向：**

- 校验 `key` 和 `storageArea`；
- 读取合法目标值并应用到本页 class；
- 再由 class 事实源通知观察者；
- 明确定义删除、非法值、`clear()` 的行为；
- 增加两个独立页面上下文的端到端测试，禁止测试代做 class 更新。

### 2.4 Svelte 受控状态会乐观误显

位置：[`packages/svelte/src/index.ts:117-218`](../../packages/svelte/src/index.ts#L117-L218)

boolean 受控模式下，返回值中的 `isDark`：

- 创建时读取一次 `options.isDark`；
- 点击时直接执行 `isDark.set(next)`；
- 外部单独修改 `options.isDark` 不会同步；
- `onChange` 拒绝更新或报错时，界面仍可能已经显示新主题。

因此外部主题实际没变时，按钮图标却可能先翻转，违背受控模式“外部状态是唯一事实源”的约定。

**修复方向：**

- 返回值中的 `isDark` 应由外部受控源派生，点击不能永久乐观覆盖；
- 动态 boolean/store 切换应重新订阅；
- 增加“onChange 不更新 / 抛错 / 外部独立改变 / store 换绑”测试，并断言按钮文案，而不只断言 class。

---

## 3. 其他代码问题

| 级别 | 问题 | 证据与建议 |
|---|---|---|
| 中 | 用户回调抛出的 `AbortError` 被误当浏览器 skip 吞掉 | [`orchestrate.ts:146-151`](../../packages/core/src/orchestrate.ts#L146-L151)、[`orchestrate.ts:272-289`](../../packages/core/src/orchestrate.ts#L272-L289) 只按 name/message 判断。应关联回调错误与 `updateCallbackDone`，只豁免真实 skip |
| 中 | 动态修改 `darkClassName` 后观察与写入分叉 | React/Vue/Svelte 挂载观察器锁定旧类名，toggle 却读取最新 options。应统一定义“动态重建”或“锁定类名”契约 |
| 中 | Svelte 受控源动态换绑不完整 | boolean→store 可能不订阅，store→boolean 可能继续保留旧 store；模式切换后需重建统一状态订阅 |
| 中 | 严格 CSP 下动画样式会被拦截 | [`styles.ts:252-258`](../../packages/core/src/styles.ts#L252-L258) 总是注入无 nonce 的内联 style。至少文档说明 CSP 要求，最好提供 nonce 通道 |
| 中 | 超大 duration 可导致清理定时器溢出 | [`types.ts:207-210`](../../packages/core/src/types.ts#L207-L210) 只校验有限非负；`2^31ms` 等值可能让 CSS 时长与清理时序分离。应定义共享上限 |
| 低 | `darkClassName` 未校验单 token | 空串、`'dark mode'` 会在 `classList.toggle` 抛出 `SyntaxError` / `InvalidCharacterError`，应校验或降级 |
| 低 | `startViewTransition` 同步抛错后的二次异常处理不完整 | [`orchestrate.ts:262-269`](../../packages/core/src/orchestrate.ts#L262-L269) 直接再次调用 `domUpdate()`，可能覆盖原错或产生未处理 rejection |
| 低 | 部分公开 API 参数/结果类型未从 core 入口导出 | `RunThemeTransitionParams`、`RunThemeTransitionResult`、`WaitForThemeSyncOptions` 不能直接导入，只能绕用 `Parameters<typeof ...>` |

除 `CIRCLE_BLUR` 外，本轮没有确认其它已接入几何类型的新末帧数学缺陷。STAR 的最近边界计算经复核成立；不建议借本次审计新增动画类型。

---

## 4. 文档漂移

### 4.1 必须优先修正的高风险漂移

#### 受控同步规范与实现不一致

[`docs/requirements.md:147-155`](../requirements.md#L147-L155) 仍描述：

- React/Vue，而未包含 Svelte；
- 任意 `data-*` 变化即完成；
- 300ms 超时也 resolve 并继续截图。

现行实现则只观察 class 和三个已知主题属性，超时返回 false 并走 `SKIP_TRANSITION`。这会直接误导受控同步缺陷的修复。

#### Nuxt 规范仍是旧结构

[`docs/requirements.md:230-255`](../requirements.md#L230-L255) 仍写：

- `runtime/composables`；
- 无 `addTypeTemplate`；
- 发布 `index.js`。

当前实现已使用 `nuxt-runtime/composables`、全局主题类型模板和 `mjs/d.ts`。

#### reverse 首帧说明写反

[`docs/reverse-option-design.md:142`](../reverse-option-design.md#L142) 把反向首帧写成“新层全可见”。

实际反向首帧是：

```text
洞覆盖全屏 → 新层全隐藏
末帧洞为 0 → 新层完全覆盖
```

这会误导后续像素验收，应优先修正。

#### 发布文档违反现行分支保护

[`.github/workflows/release.yml:12-16`](../../.github/workflows/release.yml#L12-L16) 和 [`.changeset/README.md:8-10`](../../.changeset/README.md#L8-L10) 仍要求直推 main。

正确流程应是：

```text
changeset → 经 PR 合并 → 在 main 合并顶端打轻量 v* tag
```

两份文档还把 CLI 版本写死为 3.0.2，当前是 ^3.2.0，应统一改为“以 lockfile 为准”。

### 4.2 其他明确漂移

- [`docs/requirements.md`](../requirements.md) 仍有以下过期快照：
  - 页脚 `0.7.0 / v1.27`，实际 `0.8.0 / v1.28`；
  - 漏记 0.7.1；
  - EdgeOne Pages 直接构建旧流程；
  - `pnpm>=9`，实际 `pnpm>=11`；
  - exports / peer 范围落后；
  - 仍列出已删除的 Svelte 评估文档；
  - `finished` rejection 描述不准确；
  - RIPPLE 唯一消费 ref、CURTAIN 序号等旧描述。
- [`docs/animation-roadmap.md:109`](../animation-roadmap.md#L109) 仍称六个形状做不到，后文却已全部落地。
- 同一份 roadmap 对 RIPPLE 多圆心、QUAD 和 playground 数量的不同段落互相矛盾。
- 源码注释仍写“任意 `data-*` 变化即同步”：
  - [`packages/react/src/index.ts:67-70`](../../packages/react/src/index.ts#L67-L70)
  - [`packages/vue/src/index.ts:141-145`](../../packages/vue/src/index.ts#L141-L145)
  - [`packages/svelte/src/index.ts:96-100`](../../packages/svelte/src/index.ts#L96-L100)
- core 的 `direction` 注释漏 CURTAIN；`MaskGeometry` 字段归属、`reveal` 接入集合、Nuxt 自动导入注释也有局部漂移。
- [`docs/README.zh-CN.md:183`](../README.zh-CN.md#L183) 的 roadmap 路径没有做成链接。

CHANGELOG 中已发生的历史、归档报告和历史验收记录不应回填改写；应修的是活文档中的“当前状态”。

---

## 5. 示例代码与文档站问题

### 5.1 用户可直接复制到的错误

1. [`docs/README.zh-CN.md:68-72`](../README.zh-CN.md#L68-L72)：

   ```ts
   toggleTheme()
   await finished
   ```

   `finished` 来自当前 render，React 更新前的旧闭包拿到的是旧 Promise，不能可靠等待本轮切换。

2. [`docs/README.zh-CN.md:91`](../README.zh-CN.md#L91) 的 `useNextThemes` 是不存在的 API，应为 `useTheme`。

3. 文档站 Vue/Nuxt 示例使用 `:ref="setTrigger"`，却没有定义 `setTrigger`：
   - [`apps/docs/constants/content.ts:138-175`](../../apps/docs/constants/content.ts#L138-L175)
   - [`apps/docs/constants/content.ts:221-257`](../../apps/docs/constants/content.ts#L221-L257)

   复制后 trigger 不会绑定，圆心退化为 viewport。

建议把这些示例抽成可编译 fixture，纳入 typecheck，而不是继续维护不可执行的手写 token 数组。

### 5.2 文档站优化项

- 多处“当前点击位置”实际应为“绑定的触发元素中心，未绑定时为 viewport”。
- [`apps/docs/components/landing/copy-button.tsx:20-39`](../../apps/docs/components/landing/copy-button.tsx#L20-L39) 已有剪贴板异常回退和 `aria-live`，但回退忽略 `document.execCommand('copy')` 的布尔返回值；返回 false 时仍会显示“已复制”。
- [`apps/docs/app/globals.css:5-20`](../../apps/docs/app/globals.css#L5-L20) 对应的字体文件实测 **1,772,496 bytes（约 1.77MB）**，并在首页 preload，是首要传输优化对象。
- 字体声明标明 OFL-1.1，但分发物中没有对应 OFL 许可文本，存在合规风险，应补齐并随部署输出。

---

## 6. 测试、CI 与发布链路

### 6.1 当前 main 缺少 changeset

`v0.8.0...HEAD` 新增了多个公开类型，但 `.changeset/` 只有配置和说明，没有待消费条目。

这意味着当前状态无法正确产生下一版版本号与 CHANGELOG。建议补一条 `patch` changeset，至少覆盖 [`packages/core/src/index.ts:109-117`](../../packages/core/src/index.ts#L109-L117) 新增的 `MaskGeometry` / `QrGridMaskSpec` 公开 re-export。

同时建议 CI 在包含用户可见变更时执行：

```bash
pnpm exec changeset status --since=origin/main
```

避免再次合入“有公开变化、无版本意图”的提交。

### 6.2 测试绿但仍缺的关键覆盖

- `CIRCLE_BLUR` 四角、模糊 alpha、cap 覆盖。
- data-attribute 暗→亮。
- 真正双页面跨标签同步。
- Svelte 受控拒绝更新和动态受控源。
- 用户 `AbortError` 与真实浏览器 skip 的区分。
- 实际编译文档示例。
- 受支持的最低框架版本。

当前 peer 范围写的是 React≥18、Vue≥3、Svelte≥4、Nuxt≥3，但 CI 实际使用 React 19、Vue 3.5、Svelte 5、Nuxt 4，最低兼容范围主要是静态推断，建议增加最低版本矩阵。

### 6.3 实机验收已有断言，但覆盖边界仍需补齐

当前 `pnpm test:acceptance` 串联 8 个 `scripts/cdp-*.mjs` 脚本。复核确认：

- [`scripts/cdp-consistency.mjs:25-35`](../../scripts/cdp-consistency.mjs#L25-L35) 有挂载失败断言，并在连点后检查 storage / class / 按钮状态；
- [`scripts/cdp-measure.mjs:96-107`](../../scripts/cdp-measure.mjs#L96-L107) 已将零样本、超时率和 p95 超阈值列为失败；
- Vue/Svelte rapid 监听浏览器错误并以非零退出码失败；Nuxt 脚本收集状态/keyframes 断言失败并设置退出码，但没有同等的浏览器错误监听。

所以不能把现有 acceptance 描述为“只打印、不失败”。真正的缺口是：

- 这些脚本默认依赖本机 Chrome/CDP，未在根 CI 中执行；
- `cdp-measure` 主要观察 html class 翻转，没有覆盖纯 data-attribute 假同步；
- 当前序列不包含跨标签页双页面端到端验证；
- 动画末帧的像素验收依赖单独的引擎矩阵，不在根 `pnpm test` 中。

CI 已执行文档站构建，不需要重复补这一项；应优先补的是 changeset 检查、上述针对性回归和真实浏览器验收。

### 6.4 供应链与依赖

- 当前 audit 无已知漏洞，这是正面项。
- 工作流中的 `actions/checkout@v7`、`actions/setup-node@v7`、`pnpm/action-setup@v6` 是主版本浮动标签，建议固定到可审计的 SHA；[`release.yml:60-62`](../../.github/workflows/release.yml#L60-L62) 的 `npm install -g npm@^11.5.1` 建议固定为精确 npm 版本。
- 可另行评估：
  - `vite 8.4.4 → 8.4.5`
  - `@vitejs/plugin-vue 6.1.1 → 6.1.2`
  - `vue / @vue/server-renderer 3.5.47 → 3.5.48`
  - `vue-tsc 3.4.3 → 3.4.4`
  - `svelte 5.61.1 → 5.63.0`
- TypeScript 7 跨主版本升级应单独验证，不建议和本次运行时修复混批。

---

## 7. 待办事项能否清零

**现在不能。**

[`docs/next-steps.md`](../next-steps.md) 中：

1. **LOGO_MASK 消毒规则设计**仍是实质开放工作，设计文档尚未产出。
2. **OS 缩放 125% / 150%** 是等待真机反馈的外部验证项，不是已验证完成。
3. **Safari / iOS 真机**同样未覆盖，不能凭 Playwright WebKit 结果核销。
4. 其中“圆心跟随点击位置”的验收文案本身也需要修正。

已经完成的历史归档和 Svelte 接入不应重新打开，但也不能为了“清零”而删除上述开放项。

建议把待办重新分为：

- **Active：必须修复**——本次 P0、changeset、活文档漂移；
- **Waiting external：有反馈再处理**——OS 缩放、Safari/iOS；
- **Design candidate：讨论后立项**——LOGO_MASK。

这样 Active 可以真正清零，外部等待项和设计候选不必伪装成已完成。

---

## 8. 建议修复顺序

### 第一批：P0 功能正确性

1. 修正 `CIRCLE_BLUR` 覆盖公式并做真实像素验收。
2. 修正属性受控暗→亮假同步。
3. 修正跨标签页应用逻辑。
4. 修正 Svelte 受控状态派生。
5. 为每一项补反向、拒绝更新和异常路径测试。

### 第二批：发布与文档止血

1. 补 changeset 和 CI 检查。
2. 修正 requirements、reverse 设计、发布文档、roadmap 现状栏。
3. 修正 README 与文档站可复制示例，并将示例纳入编译。
4. 同步核心与适配层注释。

### 第三批：质量与体验优化

1. 区分用户异常与浏览器 skip。
2. 明确 CSP、duration、`darkClassName` 边界。
3. 保持现有 acceptance 断言，补 data-attribute、跨标签和末帧像素覆盖，并纳入适当 CI 环境。
4. 补最低 peer 版本与浏览器覆盖矩阵。
5. 处理字体许可、加载性能、复制失败反馈和可访问性。
6. 最后单独做依赖更新。

---

## 9. 正面结论与复核排除

- SSR、无 View Transitions、reduced-motion 降级路径整体清晰。
- 异步 Vue DOM 等待、显式 `nextIsDark` 的 `reverse:auto` 方向判定合理。
- 旧层完整垫底、样式节点身份守卫、按 Document 隔离清理、同 id 非 style 防误删均有针对性实现。
- `ready` / `updateCallbackDone` rejection 接管与 blur SVG LRU=64 均有测试。
- 除本报告明确列出的问题外，没有确认其它已接入几何类型的新末帧数学缺陷。
- 本次审计不提议新增动画类型，不改变 2026-09-24 的类型冻结决定。
- 当前 npm audit 无已知漏洞，现有发布产物清单与五个子路径导入校验通过。

**本次仅审计并新增本报告及配套计划，没有修改任何运行时代码。**
