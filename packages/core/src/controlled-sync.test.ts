// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { THEME_SYNC_TIMEOUT_MS, waitForThemeSync } from './controlled-sync'

const html = () => document.documentElement

/** fake timers 下：推进 0ms 排空微任务（MutationObserver 回调），且不影响 300ms 兜底计时 */
const flushUnderFakeTimers = () => vi.advanceTimersByTimeAsync(0)

describe('waitForThemeSync（受控模式同步协议 §5.4）', () => {
  const KNOWN_ATTRIBUTES = ['data-theme', 'data-color-mode', 'data-mode']

  beforeEach(() => {
    html().className = ''
    for (const name of KNOWN_ATTRIBUTES) html().removeAttribute(name)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('默认兜底超时为 300ms', () => {
    expect(THEME_SYNC_TIMEOUT_MS).toBe(300)
  })

  it('目标状态已达成：立即 resolve(true)，不建立观察', async () => {
    html().className = 'dark'
    const observe = vi.spyOn(MutationObserver.prototype, 'observe')
    await expect(waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })).resolves.toBe(true)
    expect(observe).not.toHaveBeenCalled()
  })

  it('class 翻转到期望状态：及时 resolve(true)', async () => {
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    const settled = vi.fn()
    promise.then(settled)

    html().classList.add('dark')
    await expect(promise).resolves.toBe(true)
    expect(settled).toHaveBeenCalledTimes(1)
  })

  it('class 移除（暗→亮）也算翻转', async () => {
    html().className = 'dark'
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
    html().classList.remove('dark')
    await expect(promise).resolves.toBe(true)
  })

  it('data-theme 写入期望值：resolve(true)（data-theme 写入模式）', async () => {
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    html().setAttribute('data-theme', 'dark')
    await expect(promise).resolves.toBe(true)
  })

  it('无关 data-* 与错误主题值不假成功，300ms 后超时 false', async () => {
    vi.useFakeTimers()
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    const settled = vi.fn()
    promise.then(settled)

    html().setAttribute('data-scroll-locked', 'true')
    html().setAttribute('data-theme', 'light')
    await flushUnderFakeTimers()
    expect(settled).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(THEME_SYNC_TIMEOUT_MS)
    await expect(promise).resolves.toBe(false)
  })

  it('观察器只订阅 class 与已知主题属性', async () => {
    const observe = vi.spyOn(MutationObserver.prototype, 'observe')
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    expect(observe).toHaveBeenCalledWith(html(), {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'data-color-mode', 'data-mode'],
    })
    html().classList.add('dark')
    await promise
  })

  it('非主题属性（style 等）变化不触发，超时后 resolve(false)', async () => {
    vi.useFakeTimers()
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    const settled = vi.fn()
    promise.then(settled)

    html().style.color = 'red'
    await flushUnderFakeTimers()
    expect(settled).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(THEME_SYNC_TIMEOUT_MS)
    expect(settled).toHaveBeenCalledWith(false)
    await expect(promise).resolves.toBe(false)
  })

  it('外部系统不写 DOM：300ms 超时兜底 resolve(false)，不悬挂', async () => {
    vi.useFakeTimers()
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    const settled = vi.fn()
    promise.then(settled)

    await vi.advanceTimersByTimeAsync(THEME_SYNC_TIMEOUT_MS - 1)
    expect(settled).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toHaveBeenCalledWith(false)
    await expect(promise).resolves.toBe(false)
  })

  it('超时值可配置', async () => {
    vi.useFakeTimers()
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true, timeoutMs: 50 })
    const settled = vi.fn()
    promise.then(settled)

    await vi.advanceTimersByTimeAsync(49)
    expect(settled).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(settled).toHaveBeenCalledWith(false)
  })

  it('超时后 observer 断开：迟到的 class 变化不再触发', async () => {
    vi.useFakeTimers()
    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    const settled = vi.fn()
    promise.then(settled)

    await vi.advanceTimersByTimeAsync(THEME_SYNC_TIMEOUT_MS)
    await expect(promise).resolves.toBe(false)

    html().classList.add('dark')
    await flushUnderFakeTimers()
    expect(settled).toHaveBeenCalledTimes(1)
  })

  it('外部系统异常（从不写 class）时：超时降级，dev 环境给出可观测告警', async () => {
    vi.useFakeTimers()
    const proc = (globalThis as unknown as { process: { env: { NODE_ENV?: string } } }).process
    const originalNodeEnv = proc.env.NODE_ENV
    proc.env.NODE_ENV = 'development'
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    await vi.advanceTimersByTimeAsync(THEME_SYNC_TIMEOUT_MS)
    await expect(promise).resolves.toBe(false)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('跳过动画'))

    proc.env.NODE_ENV = originalNodeEnv
  })

  describe('属性受控暗→亮（审计 P0-02：禁止"缺 dark class 即成功"）', () => {
    it('初始 data-theme="dark" 无 dark class，目标亮：未写 light 前不得 resolve(true)，写入后 resolve(true)', async () => {
      vi.useFakeTimers()
      html().setAttribute('data-theme', 'dark')
      const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
      const settled = vi.fn()
      promise.then(settled)

      // 初始"没有 dark class"与 nextIsDark=false 一致，但 data-theme 仍是 dark → 必须继续等
      await flushUnderFakeTimers()
      expect(settled).not.toHaveBeenCalled()

      // 无关属性变化不算同步
      html().setAttribute('data-scroll-locked', 'true')
      await flushUnderFakeTimers()
      expect(settled).not.toHaveBeenCalled()

      html().setAttribute('data-theme', 'light')
      await flushUnderFakeTimers()
      await expect(promise).resolves.toBe(true)
      expect(settled).toHaveBeenCalledTimes(1)
      expect(settled).toHaveBeenCalledWith(true)
    })

    it('初始 data-theme="dark" 无 dark class，外部始终不写：300ms 超时 resolve(false)', async () => {
      vi.useFakeTimers()
      html().setAttribute('data-theme', 'dark')
      const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
      const settled = vi.fn()
      promise.then(settled)

      await vi.advanceTimersByTimeAsync(THEME_SYNC_TIMEOUT_MS - 1)
      expect(settled).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(settled).toHaveBeenCalledTimes(1)
      await expect(promise).resolves.toBe(false)
    })

    it('属性与目标冲突时，即使 class 已到目标也不判成功（属性优先无冲突校验）', async () => {
      vi.useFakeTimers()
      // class 已是亮（无 dark class），data-theme 仍是 dark
      html().setAttribute('data-theme', 'dark')
      const toLight = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
      const settledLight = vi.fn()
      void toLight.then(settledLight)
      await flushUnderFakeTimers()
      expect(settledLight).not.toHaveBeenCalled()
      html().setAttribute('data-theme', 'light')
      await flushUnderFakeTimers()
      await expect(toLight).resolves.toBe(true)

      // 反向：data-theme="light" 与 dark class 组合，目标是暗；先改属性，class 未加 dark 时不得提前成功？
      // class 不在场 + 属性已到 dark → 属性集成下合法成功（纯属性切暗不需要 dark class）
      const toDark = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
      html().setAttribute('data-theme', 'dark')
      await flushUnderFakeTimers()
      await expect(toDark).resolves.toBe(true)
    })

    it('class 与属性同时存在：二者都不得与目标冲突才算达成', async () => {
      vi.useFakeTimers()
      // 双信号都在场且都是 dark，目标 light：只改 class 不改 data-theme → data-theme 冲突 → 不 resolve
      html().className = 'dark'
      html().setAttribute('data-theme', 'dark')
      const first = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
      const settledFirst = vi.fn()
      void first.then(settledFirst)
      html().classList.remove('dark')
      await flushUnderFakeTimers()
      expect(settledFirst).not.toHaveBeenCalled()
      html().setAttribute('data-theme', 'light')
      await flushUnderFakeTimers()
      await expect(first).resolves.toBe(true)

      // 双信号反向：先改 data-theme=light，class 仍挂 dark → class 与亮目标冲突 → 不 resolve；移除 class 后达成
      html().className = 'dark'
      html().setAttribute('data-theme', 'dark')
      const second = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
      const settledSecond = vi.fn()
      void second.then(settledSecond)
      html().setAttribute('data-theme', 'light')
      await flushUnderFakeTimers()
      expect(settledSecond).not.toHaveBeenCalled()
      html().classList.remove('dark')
      await flushUnderFakeTimers()
      await expect(second).resolves.toBe(true)
    })

    it('data-color-mode / data-mode 同样按冲突规则判定', async () => {
      vi.useFakeTimers()
      html().setAttribute('data-color-mode', 'dark')
      const promise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
      const settled = vi.fn()
      void promise.then(settled)
      await flushUnderFakeTimers()
      expect(settled).not.toHaveBeenCalled()
      html().setAttribute('data-color-mode', 'light')
      await flushUnderFakeTimers()
      await expect(promise).resolves.toBe(true)

      html().setAttribute('data-mode', 'dark')
      const modePromise = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
      await vi.advanceTimersByTimeAsync(THEME_SYNC_TIMEOUT_MS)
      await expect(modePromise).resolves.toBe(false)
    })

    it('无 MutationObserver 时：目标未达成 resolve(false)，目标已达成仍立即 resolve(true)', async () => {
      html().setAttribute('data-theme', 'dark')
      vi.stubGlobal('MutationObserver', undefined)
      await expect(waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })).resolves.toBe(false)
      html().setAttribute('data-theme', 'light')
      await expect(waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })).resolves.toBe(true)
    })
  })

  it('无 MutationObserver 的环境：立即 resolve(false) 不悬挂', async () => {
    vi.stubGlobal('MutationObserver', undefined)
    await expect(waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })).resolves.toBe(false)
  })

  it('快速连点：并发的多个等待互不干扰，各自结算', async () => {
    vi.useFakeTimers()
    const first = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })
    const second = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })

    html().classList.add('dark')
    await flushUnderFakeTimers()
    // 两个等待可能被同一次翻转结算（外部已到达目标态）
    await expect(Promise.all([first, second])).resolves.toEqual([true, true])

    // 目标态已就位的新等待立即返回；反向等待则等下一次翻转
    await expect(waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: true })).resolves.toBe(true)
    const back = waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false })
    html().classList.remove('dark')
    await flushUnderFakeTimers()
    await expect(back).resolves.toBe(true)
  })
})
