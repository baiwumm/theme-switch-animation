import { describe, expect, it } from 'vitest'

import { runCrossTabScenario } from './cross-tab-scenario.mjs'

// 假的双 tab 状态机：A/B 共享 store，写存储时只向**另一个** tab 派发一次 storage 事件。
// 真浏览器由 verify-cross-tab.mjs 驱动，但“判定顺序能不能抓到假同步 / 回环”必须在这里回归——
// 审计里 P0-03 的测试就是因为自己补 class 而盖掉了这个 bug。
const makeDriver = (opts = {}) => {
  const env = { store: null, ignoreStorage: !!opts.ignoreStorage, loop: !!opts.loop }
  const tabs = {
    A: { dark: false, text: '☀️', storageEvents: 0, classMutations: 0 },
    B: { dark: false, text: '☀️', storageEvents: 0, classMutations: 0 },
  }
  const other = (tab) => (tab === 'A' ? 'B' : 'A')
  const legal = (v) => v === 'dark' || v === 'light'
  const apply = (tab, dark) => {
    const t = tabs[tab]
    if (t.dark === dark) return
    t.dark = dark
    t.text = dark ? '🌙' : '☀️'
    t.classMutations++
  }
  const deliver = (to, value) => {
    const t = tabs[to]
    t.storageEvents++
    if (env.ignoreStorage || !legal(value)) return
    apply(to, value === 'dark')
    // 回环演示：接收方应用后又被自触发一次（第二次事件），用于验证判定会把事件数 >1 判红
    if (env.loop) t.storageEvents++
  }
  const write = (from, value) => {
    env.store = value
    deliver(other(from), value)
  }
  return {
    state: async (tab) => ({ darkClass: tabs[tab].dark, text: tabs[tab].text, stored: env.store }),
    metrics: async (tab) => ({ storageEvents: tabs[tab].storageEvents, classMutations: tabs[tab].classMutations }),
    click: async (tab) => {
      const next = !tabs[tab].dark
      apply(tab, next)
      write(tab, next ? 'dark' : 'light')
    },
    waitFor: async () => {},
    settle: async () => {},
    resetMetrics: async (tab) => {
      tabs[tab].storageEvents = 0
      tabs[tab].classMutations = 0
    },
    storage: async (tab, op) => {
      if (op.kind === 'clear' || op.kind === 'remove') {
        env.store = null
        deliver(other(tab), null)
        return
      }
      write(tab, op.value)
    },
    errors: () => [],
  }
}

describe('runCrossTabScenario（P0-03 跨标签同步验收的判定层）', () => {
  it('真实同步的页面：8 条检查全过（含 remove / 非法值 / clear 不误改主题）', async () => {
    const result = await runCrossTabScenario(makeDriver())
    expect(result.steps).toHaveLength(8)
    expect(result.steps.filter((s) => !s.pass)).toEqual([])
    expect(result.pass).toBe(true)
  })

  it('接收方不应用 storage（旧实现的“缺 class 即成功”）：同步检查判红', async () => {
    const result = await runCrossTabScenario(makeDriver({ ignoreStorage: true }))
    expect(result.pass).toBe(false)
    const sync = result.steps.find((s) => s.name.includes('B 的 html class'))
    expect(sync?.pass).toBe(false)
  })

  it('回环（接收方自触发第二次事件）：事件数检查判红', async () => {
    const result = await runCrossTabScenario(makeDriver({ loop: true }))
    expect(result.pass).toBe(false)
    const loop = result.steps.find((s) => s.name.includes('无回环'))
    expect(loop?.pass).toBe(false)
    expect(loop?.detail.storageEvents).toBeGreaterThan(1)
  })
})