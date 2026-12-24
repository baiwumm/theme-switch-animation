/**
 * 受控模式「纯 data-theme 暗→亮」验收的判定层（审计 P2-01）。
 *
 * 被验的库行为：React/Vue/Svelte 的受控 `onChange` 不写任何 class / localStorage，主题由外部系统
 * 自己落地。真实集成里外部系统（next-themes 的 `attribute="data-theme"` 等）往往只在**异步 tick**
 * 里才把 `data-theme` 改成目标值，甚至根本拒绝这次切换。旧实现里 `synced()` 只要看到
 * `present.length > 0` 就直接 true——`data-theme="dark"` → `light` 的第一次帧检查立即通过，
 * 转场截到旧主题（审计 §2.2）。
 *
 * 与浏览器解耦的原因和跨标签脚本相同：真实运行要 Playwright（`verify-controlled-attribute.mjs`），
 * 判定顺序、时间口径与每条断言的语义都在这里，用假 driver 回归“断言能否真的抓到假同步 / 空转 / 越权”。
 *
 * driver 契约（每个方法都可返回 Promise）：
 * - reset()       → 重新加载探针页：`<html data-theme="dark">`，无 dark class、无 localStorage、无残留
 * - run(mode)     → mode: 'async' | 'sync' | 'never'，返回一次 `runThemeTransition` 观测记录：
 *                   { mode, synced, attrAtUpdate, attrAtSettle, elapsedMs, animated, skipCalls,
 *                     nativeOutcome: 'ok' | 'skipped' | 'rejected:*', finished: 'resolved' | 'rejected:*',
 *                     maxPseudoAnimations, finishedElapsedMs }
 *                   - attrAtUpdate：调 onChange 前一刻的 data-theme（应仍是 dark，库不能代写）
 *                   - attrAtSettle：waitForThemeSync 的 Promise 真正落定时 data-theme 的值
 *                   - elapsedMs：从 runThemeTransition 调用到落定的毫秒数
 *                   - skipCalls：传给库的 ViewTransition 上 skipTransition 被调用次数（测试侧仪器）
 *                   - nativeOutcome：原生 vt.finished 的结局（只作记录：Chromium 在 update callback
 *                     阶段被 skip 时 finished 仍 resolve，不会 reject AbortError）
 *                   - finished：库返回的 finished 的结局；被跳过的原生中止应被库正常消化为 resolve
 *                   - maxPseudoAnimations：转场期间采到的 ::view-transition 伪元素动画峰值（跳过路径应为 0）
 *                   - finishedElapsedMs：从调用到库 finished 落定的毫秒数（跳过路径不应跑满动画时长）
 *                   - 说明：`animated` 在 startViewTransition 成功返回时已固定为 true，看不出随后被 skip；
 *                     “真正跳过”以 skipCalls≥1 + maxPseudoAnimations===0 + finishedElapsedMs 未跑满为准
 * - state()       → { themeAttr, hasDarkClass, stored }
 * - settle(ms)    → 等浏览器事件派发稳定
 * - errors()      → 全程 pageerror / console.error 文本
 *
 * 关键约定：探针**绝不**挂 dark class，外部系统的写属性动作只发生在我们自己的回调里——
 * 一旦由 driver 在别处代写，旧实现的假同步就会被测试自己掩盖（同 P0-03 的教训）。
 */

/** 外部系统在 onChange 之后异步写属性的延迟（探针页里的 setTimeout） */
export const ASYNC_UPDATE_MS = 120
/** `waitForThemeSync` 的默认超时（`THEME_SYNC_TIMEOUT_MS`），超时判定以它为准 */
export const SYNC_TIMEOUT_MS = 300

export async function runControlledAttributeScenario(driver) {
  const steps = []
  const check = (name, cond, detail) => {
    steps.push({ name, pass: !!cond, detail: detail ?? null })
  }

  // ---------- 1. 暗→亮，外部系统 120ms 后才把 data-theme 写成 light ----------
  await driver.reset()
  const asyncRun = await driver.run('async')
  const afterAsync = await driver.state()

  check(
    '暗→亮 · 外部系统 120ms 后才写 data-theme=light：等到属性真正到位才判同步（不能 0ms 假同步）',
    asyncRun.synced === true &&
      asyncRun.attrAtUpdate === 'dark' &&
      asyncRun.attrAtSettle === 'light' &&
      asyncRun.elapsedMs >= ASYNC_UPDATE_MS - 20,
    asyncRun,
  )
  check(
    '暗→亮 · 同步成立后转场真实播放：未见 skipTransition、原生 finished=ok、库 finished=resolved、::view-transition 动画出现',
    asyncRun.animated === true &&
      asyncRun.skipCalls === 0 &&
      asyncRun.nativeOutcome === 'ok' &&
      asyncRun.finished === 'resolved' &&
      asyncRun.maxPseudoAnimations >= 1,
    asyncRun,
  )
  check(
    '暗→亮 · 落定后 data-theme=light、无 dark class、localStorage 仍为空（库不碰外部系统的状态）',
    afterAsync.themeAttr === 'light' && afterAsync.hasDarkClass === false && afterAsync.stored === null,
    afterAsync,
  )

  // ---------- 2. 暗→亮，外部系统始终不写（拒绝切换）→ 超时必须判失败并跳过转场 ----------
  await driver.reset()
  const neverRun = await driver.run('never')
  const afterNever = await driver.state()

  check(
    '暗→亮 · 外部系统从不写 light：300ms 超时返回 synced=false，不把旧 dark 当成功',
    neverRun.synced === false &&
      neverRun.attrAtUpdate === 'dark' &&
      neverRun.attrAtSettle === 'dark' &&
      neverRun.elapsedMs >= SYNC_TIMEOUT_MS - 20,
    neverRun,
  )
  check(
    '暗→亮 · 超时后真正跳过转场：skipTransition 被调用、::view-transition 动画峰值为 0、库 finished 正常 resolve 且未跑满动画时长',
    neverRun.skipCalls >= 1 &&
      neverRun.maxPseudoAnimations === 0 &&
      neverRun.finished === 'resolved' &&
      neverRun.finishedElapsedMs >= SYNC_TIMEOUT_MS - 20 &&
      neverRun.finishedElapsedMs < SYNC_TIMEOUT_MS + 250,
    neverRun,
  )
  check(
    '暗→亮 · 超时后主题保持 dark、无 dark class、localStorage 仍为空（库不越权替外部系统改 DOM）',
    afterNever.themeAttr === 'dark' && afterNever.hasDarkClass === false && afterNever.stored === null,
    afterNever,
  )

  // ---------- 3. 暗→亮，外部系统在 onChange 内同步写 light → 立即同步、正常播放 ----------
  await driver.reset()
  const syncRun = await driver.run('sync')
  const afterSync = await driver.state()

  check(
    '暗→亮 · 外部系统在 onChange 内同步写 light：立即判同步（不白等超时）并正常播放转场',
    syncRun.synced === true &&
      syncRun.attrAtUpdate === 'dark' &&
      syncRun.attrAtSettle === 'light' &&
      syncRun.elapsedMs < ASYNC_UPDATE_MS &&
      syncRun.skipCalls === 0 &&
      syncRun.nativeOutcome === 'ok' &&
      syncRun.finished === 'resolved' &&
      syncRun.maxPseudoAnimations >= 1,
    syncRun,
  )
  check('暗→亮 · 同步路径结束后 data-theme=light、无 dark class、localStorage 仍为空', afterSync.themeAttr === 'light' && afterSync.hasDarkClass === false && afterSync.stored === null, afterSync)

  // ---------- 4. 全程无脚本异常 ----------
  await driver.settle(80)
  const errors = driver.errors()
  check('全程无 pageerror / console.error', errors.length === 0, errors)

  return { steps, pass: steps.every((step) => step.pass) }
}
