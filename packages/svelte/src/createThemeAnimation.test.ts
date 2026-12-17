// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { get, writable } from 'svelte/store'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ViewTransitionLike } from '@theme-switch-animation/core'
import { removeAnimationStyle } from '@theme-switch-animation/core'
import { THEME_STORAGE_KEY, ThemeAnimationType } from './index'
import type { CreateThemeAnimationOptions } from './index'
import ControlledToggle from './__tests__/ControlledToggle.svelte'
import FinishedProbe from './__tests__/FinishedProbe.svelte'
import ThemeButton from './__tests__/ThemeButton.svelte'

const html = () => document.documentElement
const getButton = () => document.querySelector('[data-testid="toggle"]') as HTMLButtonElement

/** 等待 Svelte 调度器排空（store 更新 → DOM 提交） */
const flush = async () => {
  await tick()
  await tick()
}

/** 记录 startViewTransition 收到的转场回调；autoRun 时异步执行（模拟浏览器尽快调用回调），否则由测试手动触发以验证时序 */
function installFakeViewTransition(options: { autoRun?: boolean } = {}) {
  const updates: Array<() => void | Promise<unknown>> = []
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    writable: true,
    value: (update: () => void | Promise<unknown>): ViewTransitionLike => {
      updates.push(update)
      if (options.autoRun) void update()
      return { finished: Promise.resolve() }
    },
  })
  return { updates }
}

describe('createThemeAnimation（Svelte 适配层）', () => {
  beforeEach(() => {
    localStorage.clear()
    html().className = ''
    delete (document as unknown as Record<string, unknown>).startViewTransition
  })

  afterEach(() => {
    cleanup()
    removeAnimationStyle(document)
    document.body.innerHTML = ''
  })

  describe('初始状态读取（非受控）', () => {
    it('没有存储记录：isDark=false，不改 DOM', async () => {
      render(ThemeButton)
      await flush()

      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })

    it('localStorage 为 dark：挂载后恢复 isDark=true 并补 class', async () => {
      localStorage.setItem(THEME_STORAGE_KEY, 'dark')
      render(ThemeButton)
      await flush()

      expect(getButton().textContent).toBe('🌙')
      expect(html().classList.contains('dark')).toBe(true)
    })

    it('localStorage 为 light：清除残留 class', async () => {
      html().className = 'dark'
      localStorage.setItem(THEME_STORAGE_KEY, 'light')
      render(ThemeButton)
      await flush()

      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)
    })
  })

  describe('降级路径（jsdom 无 View Transitions，即真实浏览器降级形态）', () => {
    it('点击：状态翻转、class 切换、localStorage 写入，Svelte DOM 同步更新', async () => {
      render(ThemeButton)
      await flush()

      await fireEvent.click(getButton())
      await flush()
      expect(getButton().textContent).toBe('🌙')
      expect(html().classList.contains('dark')).toBe(true)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

      await fireEvent.click(getButton())
      await flush()
      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    })
  })

  describe('动画路径（模拟支持 View Transitions）', () => {
    it('转场回调为 async（await tick 路线）：Promise 结算前 class 与 Svelte DOM 均已更新', async () => {
      const { updates } = installFakeViewTransition()
      render(ThemeButton)
      await flush()

      await fireEvent.click(getButton())

      // 回调已捕获但未执行：DOM 仍旧主题（截图前的旧状态）
      expect(updates).toHaveLength(1)
      expect(html().classList.contains('dark')).toBe(false)
      expect(getButton().textContent).toBe('☀️')

      // 浏览器执行转场回调：class 翻转 + Svelte DOM 更新（tick）完成后 Promise 才结算
      await updates[0]!()
      expect(html().classList.contains('dark')).toBe(true)
      expect(getButton().textContent).toBe('🌙')
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    })

    it.each(Object.values(ThemeAnimationType))('%s：注入对应 keyframes 样式', async (type) => {
      installFakeViewTransition({ autoRun: true })
      render(ThemeButton, {
        options: { animationType: type, duration: 450, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
      })
      await flush()

      await fireEvent.click(getButton())
      await flush()

      const style = document.getElementById('theme-switch-animation')
      expect(style).not.toBeNull()
      const css = style!.textContent ?? ''
      expect(css).toContain(`@keyframes theme-switch-${type} {`)
      expect(css).toContain('--theme-switch-duration: 450ms;')
      expect(css).toContain('--theme-switch-easing: cubic-bezier(0.4, 0, 0.2, 1);')
    })

    it('快速连点：html class 交替翻转，最终与按钮文案一致', async () => {
      const { updates } = installFakeViewTransition()
      render(ThemeButton)
      await flush()

      await fireEvent.click(getButton())
      await fireEvent.click(getButton())
      expect(updates).toHaveLength(2)

      await updates[0]!()
      await flush()
      expect(html().classList.contains('dark')).toBe(true)

      await updates[1]!()
      await flush()
      expect(html().classList.contains('dark')).toBe(false)
      expect(getButton().textContent).toBe('☀️')
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    })
  })

  describe('受控模式（§5.2 / §5.4）', () => {
    it('isDark + onChange 同时提供：点击只调 onChange，不碰 localStorage、不自行改 class', async () => {
      installFakeViewTransition({ autoRun: true })
      const calls: boolean[] = []
      render(ThemeButton, {
        options: {
          isDark: false,
          onChange: (next: boolean) => {
            calls.push(next)
          },
        },
      })
      await flush()

      await fireEvent.click(getButton())
      // 受控协议：onChange 被调用 → 外部系统未写 class → 300ms 同步超时兜底
      await new Promise((r) => setTimeout(r, 350))

      expect(calls).toEqual([true])
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })

    it('外部系统写 class（受控完整链路）：协议观察到翻转后 resolve，样式注入正常', async () => {
      installFakeViewTransition({ autoRun: true })
      const calls: boolean[] = []
      render(ControlledToggle, { onChangeSpy: (next: boolean) => calls.push(next) })
      await flush()

      await fireEvent.click(getButton())
      await flush()

      expect(calls).toEqual([true])
      expect(html().classList.contains('dark')).toBe(true)
      expect(getButton().textContent).toBe('🌙')
      expect(document.getElementById('theme-switch-animation')).not.toBeNull()
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })

    it('只提供 isDark：dev 告警，按非受控处理', async () => {
      const proc = (globalThis as unknown as { process: { env: { NODE_ENV?: string } } }).process
      const originalNodeEnv = proc.env.NODE_ENV
      proc.env.NODE_ENV = 'development'
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      render(ThemeButton, { options: { isDark: true } })
      await flush()

      expect(warn).toHaveBeenCalledWith(expect.stringContaining('受控模式'))

      // 非受控行为：点击走 class + localStorage
      await fireEvent.click(getButton())
      await flush()
      expect(html().classList.contains('dark')).toBe(true)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

      warn.mockRestore()
      proc.env.NODE_ENV = originalNodeEnv
    })

    it('只提供 onChange：同样告警并按非受控处理', async () => {
      const proc = (globalThis as unknown as { process: { env: { NODE_ENV?: string } } }).process
      const originalNodeEnv = proc.env.NODE_ENV
      proc.env.NODE_ENV = 'development'
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const onChange = vi.fn()
      render(ThemeButton, { options: { onChange } })
      await flush()

      expect(warn).toHaveBeenCalledWith(expect.stringContaining('受控模式'))

      await fireEvent.click(getButton())
      await flush()
      expect(onChange).not.toHaveBeenCalled()
      expect(html().classList.contains('dark')).toBe(true)

      warn.mockRestore()
      proc.env.NODE_ENV = originalNodeEnv
    })

    it('外部系统写 data-theme 而非 class：协议命中 data-* 变化，不越权写 class', async () => {
      installFakeViewTransition({ autoRun: true })
      render(ThemeButton, {
        options: {
          isDark: false,
          onChange: () => {
            html().setAttribute('data-theme', 'dark')
          },
        },
      })
      await flush()

      await fireEvent.click(getButton())
      await flush()
      await new Promise((r) => setTimeout(r, 20))

      expect(html().getAttribute('data-theme')).toBe('dark')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })

    it('非受控转受控：切换时停止 observeThemeClass，避免双模式镜像互相覆盖', async () => {
      const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect')
      try {
        const options: CreateThemeAnimationOptions = {}
        render(ThemeButton, { options })
        await flush()
        expect(disconnect).not.toHaveBeenCalled()

        options.isDark = false
        options.onChange = () => {}
        await fireEvent.click(getButton())
        await flush()
        expect(disconnect).toHaveBeenCalledTimes(1)
      } finally {
        disconnect.mockRestore()
      }
    })

    it('动态模式切换：先非受控运行，补上 isDark + onChange → 行为与 isDark 来源随新模式走', async () => {
      installFakeViewTransition({ autoRun: true })
      const options: CreateThemeAnimationOptions = {}
      render(ThemeButton, { options })
      await flush()

      // 非受控阶段：点击写 class + localStorage
      await fireEvent.click(getButton())
      await flush()
      expect(getButton().textContent).toBe('🌙')
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

      // 动态补全受控契约（options 按引用保留，切换时懒读）
      options.isDark = true
      options.onChange = (next) => {
        options.isDark = next
        html().classList.toggle('dark', next)
      }
      await flush()
      expect(getButton().textContent).toBe('🌙') // 初始 isDark=true 的镜像

      await fireEvent.click(getButton()) // 受控：next = false，class 由"外部系统"写入
      await flush()
      await new Promise((r) => setTimeout(r, 20))
      expect(html().classList.contains('dark')).toBe(false)
      expect(getButton().textContent).toBe('☀️')
      // 受控模式不碰 localStorage：仍是非受控阶段写入的 dark
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    })

    it('同一页面多个实例：任一实例切换后，所有实例的 isDark 同步（html class 事实源）', async () => {
      installFakeViewTransition({ autoRun: true })
      render(ThemeButton, { testId: 'toggle-a' })
      render(ThemeButton, { testId: 'toggle-b' })
      await flush()

      const btnA = document.querySelector('[data-testid="toggle-a"]') as HTMLButtonElement
      const btnB = document.querySelector('[data-testid="toggle-b"]') as HTMLButtonElement

      await fireEvent.click(btnA)
      await flush()
      expect(btnA.textContent).toBe('🌙')
      // B 未被点击，但镜像了 html class 的翻转：不再各自为政
      expect(btnB.textContent).toBe('🌙')

      await fireEvent.click(btnB)
      await flush()
      expect(btnA.textContent).toBe('☀️')
      expect(btnB.textContent).toBe('☀️')
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    })

    it('受控 + Readable<boolean> store：$isDark 跟随外部状态，点击回写 onChange', async () => {
      installFakeViewTransition({ autoRun: true })
      const external = writable(false)
      const calls: boolean[] = []
      render(ThemeButton, {
        options: {
          isDark: external,
          onChange: (next: boolean) => {
            calls.push(next)
            external.set(next)
            html().classList.toggle('dark', next)
          },
        },
      })
      await flush()
      expect(getButton().textContent).toBe('☀️')

      // 外部状态变化（非点击触发）→ $isDark 自动跟随
      external.set(true)
      await flush()
      expect(getButton().textContent).toBe('🌙')

      await fireEvent.click(getButton())
      await flush()
      expect(calls).toEqual([false])
      expect(get(external)).toBe(false)
      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })
  })

  describe('finished 暴露（动画结束时机）', () => {
    it('降级路径：finished 立即结算', async () => {
      const { component } = render(FinishedProbe)
      await flush()
      expect(typeof component.currentFinished).toBe('function')

      await fireEvent.click(getButton())
      await flush()
      await expect(component.currentFinished()).resolves.toBeUndefined()
    })

    it('动画路径：finished 随转场结束结算', async () => {
      let resolveFinish!: () => void
      const pending = new Promise<void>((r) => {
        resolveFinish = r
      })
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: (): ViewTransitionLike => ({ finished: pending }),
      })

      const { component } = render(FinishedProbe)
      await flush()
      await fireEvent.click(getButton())
      await flush()

      let settled = false
      void component.currentFinished().then(() => {
        settled = true
      })
      await new Promise((r) => setTimeout(r, 0))
      expect(settled).toBe(false)

      resolveFinish()
      await new Promise((r) => setTimeout(r, 0))
      expect(settled).toBe(true)
    })
  })
})
