import { describe, expect, it } from 'vitest'

import { runControlledAttributeScenario } from './controlled-attribute-scenario.mjs'

// 假 driver：复刻真实探针页在一次 runThemeTransition 后给出的观测记录。
// “判定能否抓到假同步 / 空转 / 越权”必须在这里回归——审计 §2.2 的原 bug 就是
// 测试里自己补 class 把库的假同步盖住了。
const BASE_RUNS = {
  async: {
    synced: true,
    attrAtUpdate: 'dark',
    attrAtSettle: 'light',
    elapsedMs: 127,
    animated: true,
    skipCalls: 0,
    nativeOutcome: 'ok',
    finished: 'resolved',
    maxPseudoAnimations: 4,
    finishedElapsedMs: 630,
  },
  never: {
    synced: false,
    attrAtUpdate: 'dark',
    attrAtSettle: 'dark',
    elapsedMs: 304,
    animated: true,
    skipCalls: 1,
    nativeOutcome: 'ok',
    finished: 'resolved',
    maxPseudoAnimations: 0,
    finishedElapsedMs: 318,
  },
  sync: {
    synced: true,
    attrAtUpdate: 'dark',
    attrAtSettle: 'light',
    elapsedMs: 1,
    animated: true,
    skipCalls: 0,
    nativeOutcome: 'ok',
    finished: 'resolved',
    maxPseudoAnimations: 4,
    finishedElapsedMs: 508,
  },
}

const makeDriver = ({ runs = {}, statePatch = {}, errors = [] } = {}) => {
  const state = { themeAttr: 'dark', hasDarkClass: false, stored: null }
  return {
    reset: async () => {
      state.themeAttr = 'dark'
      state.hasDarkClass = false
      state.stored = null
    },
    run: async (mode) => {
      const rec = { mode, ...BASE_RUNS[mode], ...(runs[mode] ?? {}) }
      // 真实页里只有“同步成立且属性到位”的路径才会让 data-theme 变成 light。
      if (rec.synced && rec.attrAtSettle === 'light') state.themeAttr = 'light'
      Object.assign(state, statePatch[mode] ?? {})
      return rec
    },
    state: async () => ({ ...state }),
    settle: async () => {},
    errors: () => errors,
  }
}

const failedNames = (result) =>
  result.steps
    .filter((step) => !step.pass)
    .map((step) => step.name)

describe('runControlledAttributeScenario', () => {
  it('正常观测记录：9 条断言全 PASS', async () => {
    const result = await runControlledAttributeScenario(makeDriver())
    expect(failedNames(result)).toEqual([])
    expect(result.pass).toBe(true)
    expect(result.steps).toHaveLength(9)
  })

  it('旧实现的 0ms 假同步（synced=true 但 data-theme 仍是 dark）被判红', async () => {
    const result = await runControlledAttributeScenario(
      makeDriver({ runs: { async: { synced: true, attrAtSettle: 'dark', elapsedMs: 1 } } }),
    )
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('等到属性真正到位'))).toBe(true)
  })

  it('超时后没有调用 skipTransition：空转的过渡被判红', async () => {
    const result = await runControlledAttributeScenario(makeDriver({ runs: { never: { skipCalls: 0, nativeOutcome: 'ok' } } }))
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('真正跳过转场'))).toBe(true)
  })

  it('超时后 finished 以 rejected 结束（原生中止没被库消化成正常 resolve）被判红', async () => {
    const result = await runControlledAttributeScenario(
      makeDriver({ runs: { never: { finished: 'rejected:AbortError' } } }),
    )
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('真正跳过转场'))).toBe(true)
  })

  it('超时后仍出现了 ::view-transition 伪元素动画（空转）被判红', async () => {
    const result = await runControlledAttributeScenario(makeDriver({ runs: { never: { maxPseudoAnimations: 2 } } }))
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('真正跳过转场'))).toBe(true)
  })

  it('超时后 finished 跑满了动画时长（没有立即收束）被判红', async () => {
    const result = await runControlledAttributeScenario(makeDriver({ runs: { never: { finishedElapsedMs: 820 } } }))
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('真正跳过转场'))).toBe(true)
  })

  it('超时却假报同步成功（synced=true, attrAtSettle=dark）被判红', async () => {
    const result = await runControlledAttributeScenario(makeDriver({ runs: { never: { synced: true } } }))
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('不把旧 dark 当成功'))).toBe(true)
  })

  it('早于外部系统写属性就落定（elapsedMs 过小）被判红', async () => {
    const result = await runControlledAttributeScenario(
      makeDriver({ runs: { async: { elapsedMs: 50 } } }),
    )
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('等到属性真正到位'))).toBe(true)
  })

  it('等得比外部系统写入更久但确实观察到了 light：不算失败（观察机制可能晚一拍）', async () => {
    const result = await runControlledAttributeScenario(makeDriver({ runs: { async: { elapsedMs: 310 } } }))
    expect(result.pass).toBe(true)
  })

  it('成功路径被误判不同步而跳过（skipCalls>0 / nativeOutcome=skipped）被判红', async () => {
    const result = await runControlledAttributeScenario(
      makeDriver({ runs: { async: { skipCalls: 1, nativeOutcome: 'skipped' } } }),
    )
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('转场真实播放'))).toBe(true)
  })

  it('转场期间没有任何 ::view-transition 伪元素动画（空动画）被判红', async () => {
    const result = await runControlledAttributeScenario(makeDriver({ runs: { async: { maxPseudoAnimations: 0 } } }))
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('::view-transition 动画出现'))).toBe(true)
  })

  it('同步路径白等超时才落定（elapsedMs>=ASYNC_UPDATE_MS）被判红', async () => {
    const result = await runControlledAttributeScenario(makeDriver({ runs: { sync: { elapsedMs: 305 } } }))
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('立即判同步（不白等超时）'))).toBe(true)
  })

  it('同步路径结束后 data-theme 仍停在 dark 被判红', async () => {
    const result = await runControlledAttributeScenario(makeDriver({ statePatch: { sync: { themeAttr: 'dark' } } }))
    expect(result.pass).toBe(false)
    expect(failedNames(result).some((name) => name.includes('同步路径结束后'))).toBe(true)
  })

  it('库越权写了 dark class / localStorage 被判红', async () => {
    const result = await runControlledAttributeScenario(
      makeDriver({ statePatch: { async: { hasDarkClass: true, stored: 'light' } } }),
    )
    expect(result.pass).toBe(false)
    const failed = failedNames(result)
    expect(failed.some((name) => name.includes('库不碰外部系统的状态'))).toBe(true)
    expect(failed).toHaveLength(1)
  })

  it('全程出现 pageerror / console.error 被判红', async () => {
    const result = await runControlledAttributeScenario(
      makeDriver({ errors: ['pageerror: AbortError: Transition was skipped'] }),
    )
    expect(result.pass).toBe(false)
    expect(failedNames(result)).toEqual(['全程无 pageerror / console.error'])
  })
})
