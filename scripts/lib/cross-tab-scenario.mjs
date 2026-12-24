/**
 * 跨标签页同步验收的判定层（审计 P0-03）。
 *
 * 与浏览器解耦的原因：真实运行要两个 Page（`verify-cross-tab.mjs` 用 Playwright 驱动），
 * 判定顺序、等待点、阈值却都是纯逻辑——用假 page 库（本目录测试里的双 tab 状态机）
 * 就能回归“断言本身是否真的能抓到回环 / 缺同步 / 非法值被采纳”。
 *
 * driver 契约：
 * - state(tab)               → { darkClass, text, stored }
 * - metrics(tab)             → { storageEvents, classMutations }
 * - click(tab)               → 点该页的切换按钮
 * - waitFor(tab, kind)       → kind: 'dark' | 'light' | 'stored-light'，超时由 driver 自行吞掉
 * - settle(ms)               → 等页面事件派发稳定
 * - resetMetrics(tab)
 * - storage(tab, op)         → op: { kind: 'set', value } | { kind: 'remove' } | { kind: 'clear' }
 * - errors()                 → 全程 console.error / pageerror 文本
 *
 * 关键约定：测试**绝不**在 B 页手工 add/remove class、不代写 B 的状态——
 * 一旦代写，P0-03 那个“缺 class 即成功”的假同步就会被测试自己掩盖（审计已踩过一次）。
 */
export async function runCrossTabScenario(driver) {
  const steps = []
  const check = (name, cond, detail) => {
    steps.push({ name, pass: !!cond, detail })
  }

  // 两个页面都从 light 起步：只写存储，class 由各自页面的观察者经 storage 事件同步过来。
  await driver.storage('A', { kind: 'clear' })
  await driver.storage('A', { kind: 'set', value: 'light' })
  await driver.waitFor('B', 'stored-light')
  await driver.resetMetrics('B')

  // 1. A 点击切到 dark → B 自动进入 dark，且 B 只收到一次事件、只改一次 class（无回环）。
  await driver.click('A')
  await driver.waitFor('B', 'dark')
  await driver.settle(300)
  const a1 = await driver.state('A')
  const b1 = await driver.state('B')
  const m1 = await driver.metrics('B')
  check('A 点击切到 dark：B 的 html class / 按钮文案自动同步', a1.darkClass && b1.darkClass && b1.text === '🌙' && a1.stored === 'dark', {
    a: a1,
    b: b1,
  })
  check('A→B 同步无回环：B 的 storage 事件数为 1、class 变更数为 1（稳定 300ms 后不再自触发）', m1.storageEvents === 1 && m1.classMutations === 1, m1)

  // 2. B 点击切回 light → A 自动回到 light。
  await driver.resetMetrics('B')
  await driver.resetMetrics('A')
  await driver.click('B')
  await driver.waitFor('A', 'light')
  await driver.settle(300)
  const a2 = await driver.state('A')
  const b2 = await driver.state('B')
  const m2 = await driver.metrics('A')
  check(
    'B 点击切回 light：A 的 html class / 按钮文案自动同步且无回环',
    !a2.darkClass && a2.text === '☀️' && !b2.darkClass && b2.text === '☀️' && m2.storageEvents === 1 && m2.classMutations === 1,
    { a: a2, b: b2 },
  )

  // 3. 先让两页都回到 dark，再逐条核对“不该动的情况一律不动”。
  await driver.click('A')
  await driver.waitFor('B', 'dark')

  await driver.storage('A', { kind: 'remove' })
  await driver.settle(300)
  const bRemove = await driver.state('B')
  check('removeItem（newValue=null）：B 保持当前 dark 主题不变、不崩', bRemove.darkClass && bRemove.text === '🌙', bRemove)

  await driver.storage('A', { kind: 'set', value: 'blue' })
  await driver.settle(300)
  const bInvalid = await driver.state('B')
  check("非法值 'blue'：B 忽略并保持当前 dark 主题", bInvalid.darkClass && bInvalid.text === '🌙', bInvalid)

  await driver.storage('A', { kind: 'clear' })
  await driver.settle(300)
  const bClear = await driver.state('B')
  check('clear()（key=null）：B 保持当前 dark 主题不变', bClear.darkClass && bClear.text === '🌙', bClear)

  // 4. 存储恢复合法值后同步继续正常（A 当前 dark，点击写 light 并同步 B）。
  await driver.click('A')
  await driver.waitFor('B', 'light')
  const aEnd = await driver.state('A')
  const bEnd = await driver.state('B')
  check('存储恢复合法值后：跨标签同步继续正常（双向一致）', !aEnd.darkClass && !bEnd.darkClass && aEnd.text === '☀️' && bEnd.text === '☀️', {
    a: aEnd,
    b: bEnd,
  })

  check('全程无 console.error / pageerror', driver.errors().length === 0, driver.errors())

  return { steps, pass: steps.every((s) => s.pass) }
}