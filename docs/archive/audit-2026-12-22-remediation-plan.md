# 审计修复优化计划（2026-12-22）

> 本计划配套 [`audit-2026-12-22-report.md`](./audit-2026-12-22-report.md)。
> 这是按 2026-12-22 审计基线制定的执行计划，不是已执行记录；完成状态应在合并时更新，或按仓库约定移出活动待办。

- **基线**：`62cfb24` / `0.8.0` / `v0.8.0`
- **总目标**：先恢复正确性与发布可信度，再修文档和示例，最后做体验与依赖优化。
- **非目标**：不新增动画类型，不重写已发生的历史报告，不为“待办清零”删除外部验证项，不做无关全站重构。

---

## 0. 执行原则

1. **P0 先修运行时，再发布。** 四项高优先级缺陷没有修复前，不建议发新版。
2. **几何问题必须像素取证。** 公式测试不能代替真实浏览器末帧 alpha 验证。
3. **一个缺陷至少一个反向或异常路径测试。** 不再只覆盖亮→暗、回调成功和中心点。
4. **行为变更必须同步 README、活文档、changeset。**
5. **小批合并。** 核心几何、受控同步、跨标签同步、Svelte 受控状态应可独立审查，避免混成一个超大 PR。
6. **保留历史。** `docs/archive/` 里的旧报告不改写；修的是活文档和新增修复记录。
7. **遵守现有工程约束。** Node≥22.13 开发环境、pnpm 版本以 packageManager 为准，提交遵循 conventional commits 和 AI trailer 规范。

---

## 1. P0：功能正确性修复

### P0-01 修正 CIRCLE_BLUR 末帧覆盖

**报告位置**：报告 §2.1
**主要文件**：

- `packages/core/src/masks.ts`
- `packages/core/src/masks.test.ts`
- `packages/core/src/geometry.test.ts`（如抽到共享几何函数）
- 真实引擎验证脚本及对应测试

**问题根因**：当前按最长边和 `2.5 × maxRadius` 求终尺寸，再封顶 8000；没有把“最远角 + 模糊实心余量”作为硬约束。

**实施要求**：

1. 以视口四角到圆心的最大距离计算基础半径。
2. 按当前 blur 参数保留终帧足够的不透明实心区域；不能只让名义圆边刚好到角点。
3. 重新评估 `8000` cap：
   - 若 cap 与覆盖冲突，不能继续静默截断；
   - 应调整 SVG 内部尺度/构造或明确安全降级；
   - 不允许用“边缘略重”替代末帧全实心标准。
4. 保留现有类型、公开参数和性能目标，不顺手改变其它动画类型。

**必加测试**：

- 800×600，触发点 `(0,0)` 和四角；
- 1920×1080，角落和偏心触发；
- 4000×3000 或等价 cap 激活场景；
- blur 最小值、默认值、较大值；
- expand / reverse 两类终态；
- 真实浏览器 `t=1` 四角和远角区域 alpha 全不透明。

**完成判据**：不再依赖公式字符串推断正确性；常规、偏心和 cap 场景均有数学断言与像素证据。

---

### P0-02 修正属性受控模式假同步

**报告位置**：报告 §2.2
**主要文件**：

- `packages/core/src/controlled-sync.ts`
- `packages/core/src/controlled-sync.test.ts`
- 三个适配层及其测试
- `docs/requirements.md` §6.2

**实施要求**：

1. 明确定义 class 与主题属性的优先级/事实源选择。
2. 已知主题属性存在且与目标冲突时，不得因为“缺失 dark class”而立即成功。
3. 同步完成、超时、无 MutationObserver 三条路径保持稳定。
4. 保持 React `flushSync`、Vue `nextTick` 与 Svelte 受控接入语义不变。
5. 同步修正“任意 `data-*` 变化即完成”的过期注释和文档。

**必加测试**：

```text
初始 <html data-theme="dark">，无 dark class
目标 nextIsDark=false
外部尚未写 light：promise 不得 resolve(true)
外部写入 light：resolve(true)
始终不写：300ms 后 resolve(false)，走安全降级
```

三个框架都补暗→亮异步更新；另补 class/attribute 同时存在和无关属性变化用例。

---

### P0-03 实现真正的跨标签页同步

**报告位置**：报告 §2.3
**主要文件**：

- `packages/core/src/uncontrolled.ts`
- `packages/core/src/uncontrolled.test.ts`
- 三个适配层的跨标签测试
- `docs/requirements.md`、中英文 README 中相关能力说明

**实施要求**：

1. 校验事件 key 与 `storageArea`。
2. 对合法 `event.newValue` 应用目标 class，而不是只回读旧 DOM。
3. 明确 `removeItem`、`clear()`、非法值和未知主题值的策略。
4. 不在事件处理过程中递归写 localStorage 或制造跨标签回环。
5. 继续以 class 作为本页观察者的事实源，保证按钮状态和 DOM 一致。

**必改测试**：删除“storage 事件后仍应保持 false，再由测试手工添加 class”的错误断言。

**验收**：用两个独立页面上下文同步切换；禁止由测试代做目标页的 class 更新。

---

### P0-04 修正 Svelte 受控状态与动态订阅

**报告位置**：报告 §2.4、§3
**主要文件**：

- `packages/svelte/src/index.ts`
- `packages/svelte/src/createThemeAnimation.test.ts`
- Svelte playground 与对应文档

**实施要求**：

1. 受控返回值必须由外部 `options.isDark` / store 派生。
2. 点击不得永久乐观覆盖外部受控状态。
3. `onChange` 不更新或抛错时，界面保持真实外部状态。
4. boolean→store、store→boolean、store→新 store、受控↔非受控切换均重新建立正确订阅，且不泄漏旧订阅。
5. 非受控行为保持不变。

**必加测试**：

- `onChange` 空操作与抛错；
- 外部独立修改 boolean；
- 动态替换 store；
- 连续切换受控模式；
- 断言按钮文案、真实 DOM、storage 和回调，而非只断言 class。

---

## 2. P1：发布、文档和示例止血

### P1-01 恢复 changesets 完整性

**主要文件/位置**：

- `.changeset/` 新增版本意图
- `.github/workflows/ci.yml`
- `.github/workflows/release.yml` 注释
- `.changeset/README.md`
- `docs/requirements.md` §9

**任务**：

1. 为 `v0.8.0...HEAD` 已合入的公开类型补充一个 `patch` changeset。
2. CI 对包含用户可见变化的 PR 执行：

   ```bash
   pnpm exec changeset status --since=origin/main
   ```

3. 设计好 docs-only / CI-only 变更的豁免方式，避免无意义强制版本提交。
4. 修正直推 main 的旧发布说明；统一为“PR 合并后，在 main 顶端打轻量 tag”。
5. 不在文档写死 changesets CLI 版本，统一以 lockfile 为准。

**验收**：在有公开变化但无 changeset 的模拟 PR 上检查失败；有 changeset 或明确豁免时通过。

---

### P1-02 修正活文档漂移

**优先级最高的四处**：

1. `docs/requirements.md` 的受控同步协议；
2. `docs/reverse-option-design.md` 的反向首帧；
3. `docs/requirements.md` 的 Nuxt runtime 与类型模板；
4. 发布文档中的直推 main。

**其余同步项**：

- requirements 页脚版本、0.7.1 修订、EdgeOne 流程、pnpm 下限、exports、peer、finished、RIPPLE/ref、CURTAIN 序号、已删除 Svelte 文档；
- roadmap 的六形状状态、RIPPLE 多圆心、QUAD、playground 数量；
- core 和三个适配层中的受控同步、方向集合、几何归属、reveal 接入、Nuxt 自动导入注释；
- 中文 README 的 roadmap 链接。

**完成判据**：活文档中的“当前状态”与代码和 workflow 一致；历史报告不被改写。

---

### P1-03 修复并编译所有可复制示例

**任务**：

1. 删除或改写 `toggleTheme(); await finished` 的旧闭包示例。
2. 将 `useNextThemes` 改为 `useTheme`，并用实际导入验证。
3. 为 Vue/Nuxt 示例补齐 `setTrigger`，或采用与真实 playground 一致的 ref 绑定。
4. 修正“点击位置”与“元素中心/viewport”的术语。
5. 将示例抽为可编译 fixture，纳入 typecheck；避免继续维护无编译保障的手写 token 片段。

**验收**：React、Vue、Svelte、Next、Nuxt 示例均能在对应 fixture/playground 中编译，trigger 和受控状态可运行验证。

---

### P1-04 修正其他运行时边界

建议拆成小提交，不与 P0 几何修复混在一起：

1. **AbortError**：在 `packages/core/src/orchestrate.ts` 关联回调错误与 `updateCallbackDone`，只豁免真实浏览器 skip，不吞用户异常。
2. **darkClassName**：明确动态重建或锁定策略，消除观察器与 toggle 使用不同类名的问题；校验单 token，非法值提供一致降级。
3. **duration**：定义 core 与适配层共享的合理上限，避免 setTimeout 溢出；文档说明边界。
4. **二次异常**：处理同步 start 抛错后的 `domUpdate` 双故障和未处理 rejection。
5. **公开类型**：评估导出 `RunThemeTransitionParams`、`RunThemeTransitionResult`、`WaitForThemeSyncOptions`。

每项都需要独立回归测试；如涉及公开行为，补 changeset 和 README。

---

## 3. P2：质量、体验与依赖优化

### P2-01 补齐实机验收覆盖

**文件**：`scripts/cdp-*.mjs`、引擎验证脚本及实测页面。

- 保留现有挂载、状态一致性、错误收集、零样本和性能阈值断言；
- 为纯 data-attribute 暗→亮增加真实浏览器用例；
- 为跨标签页增加两个独立页面上下文的端到端用例；
- 将 CIRCLE_BLUR 四角和末帧 alpha 纳入明确的像素验收；
- 输出每个新增验收项的明确 pass/fail 和退出码。

CI 已有文档站 build，不需要重复增加。应评估在具备浏览器环境的 CI 中运行严格 acceptance，并保留仓库约定的引擎矩阵顺序。

### P2-02 扩展兼容矩阵

- 为 React≥18、Vue≥3、Svelte≥4、Nuxt≥3 增加最低支持版本验证。
- 保留 Node 22 / 24 双矩阵。
- 在可用环境补真实 Chrome / Edge / WebKit / Firefox。
- OS 缩放与 Safari/iOS 真机仍归外部输入触发项，不虚构完成状态。

### P2-03 CSP 与部署说明

- 评估 style nonce 或受控样式注入通道。
- 文档明确内联 style 的 CSP 要求和降级行为。
- 将 `actions/checkout@v7`、`actions/setup-node@v7`、`pnpm/action-setup@v6` 固定为可审计的 SHA，并将 release workflow 的 `npm install -g npm@^11.5.1` 固定为精确 npm 版本。

### P2-04 文档站体验、合规与性能

- CopyButton 保留现有异常回退和 `aria-live`，检查 `document.execCommand('copy')` 的布尔结果；两种复制方式都失败时不显示“已复制”。
- 补齐 Maple Mono 的 OFL 许可文本并确保部署输出。
- 评估字体按页面字符集分片或进一步子集化；以 LCP、传输体积和回退效果验收，不能只删 preload。

### P2-05 依赖更新单独成批

优先小范围验证：

- Vite 8.4.4→8.4.5；
- @vitejs/plugin-vue 6.1.1→6.1.2；
- Vue / @vue/server-renderer 3.5.47→3.5.48；
- vue-tsc 3.4.3→3.4.4；
- Svelte 5.61.1→5.63.0。

TypeScript 7 等跨主版本升级另开专项，不与功能修复混合。

---

## 4. 推荐合并批次

| 批次 | 内容 | 主要验收 |
|---|---|---|
| PR 1 | CIRCLE_BLUR 几何与像素测试 | 单测 + 真浏览器末帧 + 引擎矩阵 |
| PR 2 | controlled-sync 属性反向同步 | core + 三框架反向/超时测试 |
| PR 3 | 跨标签同步 | 双页面端到端测试 |
| PR 4 | Svelte 受控状态与动态订阅 | 拒绝更新、异常、换绑、UI 一致性 |
| PR 5 | changeset + 发布文档 + CI 完整性 | changeset 正反例、发布流程审查 |
| PR 6 | 活文档、README、示例 fixture | 文档审查 + 示例编译 |
| PR 7 | AbortError、options、公开类型等边界 | 各项专项回归 |
| PR 8+ | acceptance、浏览器矩阵、CSP、文档站体验、依赖 | 分批门禁与实测 |

可以根据维护者时间安排合并相邻 PR，但不建议把 P0 四项压成一个无法独立回滚的大提交。

---

## 5. 每批统一验证清单

### 所有运行时代码批次

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm verify:package
```

### 涉及文档站或 playground

```bash
pnpm -C apps/docs lint
pnpm -C apps/docs typecheck
pnpm -C apps/docs build
pnpm -C <affected-playground> typecheck
```

### 涉及动画几何或转场

- `pnpm test:acceptance`
- WebKit / Blink 引擎验证
- Firefox 按仓库既有录像流程验证
- CIRCLE_BLUR 必须额外保存末帧四角/远角 alpha 证据

### 涉及公开行为或类型

- 新 changeset；
- 中英文 README 与对应活文档；
- 发布前 `pnpm exec changeset status --since=origin/main`；
- 发版 commit 仍走 PR，合并后再打 tag。

---

## 6. 活动待办整理方案

将 `docs/next-steps.md` 分成三类，而不是直接清空：

### Active

本次 P0、changeset、活文档漂移和示例修复；完成后逐项移除。

### Waiting external

- OS 缩放 125% / 150%；
- Safari / iOS 真机。

保留触发条件和验证清单，不计入“活动开发未完成”。

### Design candidate

- LOGO_MASK 消毒规则设计。

先产出 `docs/logo-mask-design.md` 并讨论，再决定是否立项；不借本次修复新增动画类型。

同时修正 Safari 清单里的“圆心跟随点击位置”，改成实际 trigger 中心/viewport 契约。

---

## 7. 总体验收定义

只有同时满足以下条件，才能宣布本轮修复完成：

- [ ] 四项 P0 均有代码修复和针对性回归测试；
- [ ] CIRCLE_BLUR 常规/偏心/大视口末帧有真实像素证据；
- [ ] data-attribute 暗→亮、跨标签、Svelte 拒绝更新均通过；
- [ ] 根门禁、文档站构建、相关 playground 和引擎矩阵通过；
- [ ] changeset 能正确产生下一版本；
- [ ] 活文档、README、源码注释和示例不再描述旧协议；
- [ ] 所有可复制示例通过真实编译；
- [ ] Active 待办清零，外部等待项和设计候选仍如实保留；
- [ ] 没有新增动画类型，没有改写历史审计报告。

**本计划落盘不代表任何修复已经执行。**
