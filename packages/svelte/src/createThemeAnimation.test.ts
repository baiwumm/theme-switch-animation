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
import ControlledFinished from './__tests__/ControlledFinished.svelte'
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
    html().removeAttribute('data-theme')
    html().removeAttribute('data-color-mode')
    html().removeAttribute('data-mode')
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

    it('纯 data-theme 暗→亮异步更新：外部未写 light 前不得判同步，写入后完成且不碰 class/storage（P0-02）', async () => {
      html().setAttribute('data-theme', 'dark')
      const skipTransition = vi.fn()
      const updates: Array<() => void | Promise<unknown>> = []
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: (update: () => void | Promise<unknown>): ViewTransitionLike => {
          updates.push(update)
          return { finished: Promise.resolve(), skipTransition }
        },
      })
      const options: CreateThemeAnimationOptions = { isDark: true, onChange: () => {} }
      render(ThemeButton, { options })
      await flush()

      await fireEvent.click(getButton())
      expect(updates).toHaveLength(1)
      let updateSettled = false
      const updateDone = Promise.resolve(updates[0]!()).then(() => {
        updateSettled = true
      })
      await new Promise((r) => setTimeout(r, 50))
      expect(updateSettled).toBe(false)
      expect(html().getAttribute('data-theme')).toBe('dark')

      html().setAttribute('data-theme', 'light')
      await updateDone
      expect(updateSettled).toBe(true)
      expect(skipTransition).not.toHaveBeenCalled()
      expect(html().getAttribute('data-theme')).toBe('light')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })

    it('纯 data-theme 暗→亮端到端（onChange 后 30ms 异步写属性 + 外部 store 更新）：协议等属性到位后完成', async () => {
      html().setAttribute('data-theme', 'dark')
      installFakeViewTransition({ autoRun: true })
      const external = writable(true)
      const options: CreateThemeAnimationOptions = {
        isDark: external,
        onChange: (next) => {
          setTimeout(() => {
            html().setAttribute('data-theme', next ? 'dark' : 'light')
            external.set(next)
          }, 30)
        },
      }
      render(ThemeButton, { options })
      await flush()
      expect(getButton().textContent).toBe('🌙')

      await fireEvent.click(getButton())
      await new Promise((r) => setTimeout(r, 120))
      await flush()
      expect(html().getAttribute('data-theme')).toBe('light')
      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })

    it('纯 data-theme 暗→亮外部始终不写 light：300ms 超时 SKIP_TRANSITION 安全降级', async () => {
      html().setAttribute('data-theme', 'dark')
      const skipTransition = vi.fn()
      const updates: Array<() => void | Promise<unknown>> = []
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: (update: () => void | Promise<unknown>): ViewTransitionLike => {
          updates.push(update)
          return { finished: Promise.resolve(), skipTransition }
        },
      })
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      render(ThemeButton, { options: { isDark: true, onChange: () => {} } })
      await flush()

      await fireEvent.click(getButton())
      await updates[0]!()
      expect(skipTransition).toHaveBeenCalledTimes(1)
      expect(html().getAttribute('data-theme')).toBe('dark')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
      warn.mockRestore()
    })

    it('跨标签页同步（storage 事件 newValue）：按钮文案与 html class 同步变化，不代写 localStorage（P0-03）', async () => {
      render(ThemeButton)
      await flush()
      expect(getButton().textContent).toBe('☀️')

      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'dark', storageArea: localStorage }),
      )
      await flush()
      expect(getButton().textContent).toBe('🌙')
      expect(html().classList.contains('dark')).toBe(true)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()

      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'light', storageArea: localStorage }),
      )
      await flush()
      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)

      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'blue', storageArea: localStorage }),
      )
      await flush()
      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)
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

  describe('受控派生与动态订阅（P0-04）', () => {
    /** 模拟浏览器的转场：domUpdate 异步执行，回调抛错经 transition.finished 结算（orchestrate 内部已接管 rejection） */
    function installBrowserLikeViewTransition() {
      const skipTransition = vi.fn()
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        writable: true,
        value: (update: () => void | Promise<unknown>): ViewTransitionLike => {
          const finished = Promise.resolve().then(async () => {
            await update()
          })
          return { finished, skipTransition }
        },
      })
      return { skipTransition }
    }

    it('onChange 空操作（boolean 受控）：点击不乐观翻转按钮文案，界面保持外部真值，不碰 class 与 storage', async () => {
      installBrowserLikeViewTransition()
      const onChange = vi.fn()
      render(ThemeButton, { options: { isDark: false, onChange } })
      await flush()
      expect(getButton().textContent).toBe('☀️')

      await fireEvent.click(getButton())
      await flush()
      // 不等 300ms 超时：点击后下一拍界面就必须保持外部真值 false，而不是先显示 🌙 再跳回
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith(true)
      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })

    it('onChange 空操作（store 受控）：点击不得覆盖 store 的值，按钮文案跟随 store', async () => {
      installBrowserLikeViewTransition()
      const external = writable(false)
      const onChange = vi.fn()
      render(ThemeButton, { options: { isDark: external, onChange } })
      await flush()

      await fireEvent.click(getButton())
      await flush()
      expect(onChange).toHaveBeenCalledWith(true)
      expect(get(external)).toBe(false)
      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()

      // 外部真更新 store：按钮跟随外部
      external.set(true)
      await flush()
      expect(getButton().textContent).toBe('🌙')
    })

    it('onChange 抛错：错误经 finished reject 原始错误、不成为未处理 rejection，按钮/DOM/storage 保持外部真值', async () => {
      installBrowserLikeViewTransition()
      const unhandled: unknown[] = []
      const onUnhandled = (e: PromiseRejectionEvent) => {
        unhandled.push(e.reason)
        e.preventDefault()
      }
      window.addEventListener('unhandledrejection', onUnhandled)
      try {
        const calls: boolean[] = []
        const { component } = render(ControlledFinished, {
          options: {
            isDark: false,
            onChange: (next: boolean) => {
              calls.push(next)
              throw new Error('external rejected')
            },
          },
        })
        await flush()

        await fireEvent.click(getButton())
        await flush()
        await expect(component.currentFinished()).rejects.toThrow('external rejected')
        await new Promise((r) => setTimeout(r, 20))

        expect(calls).toEqual([true])
        expect(getButton().textContent).toBe('☀️')
        expect(html().classList.contains('dark')).toBe(false)
        expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
        expect(unhandled).toEqual([])
      } finally {
        window.removeEventListener('unhandledrejection', onUnhandled)
      }
    })

    it('外部独立修改 boolean（不经点击）：$isDark 跟随外部 options.isDark，不触发回调、不改 DOM/storage', async () => {
      const onChange = vi.fn()
      const options: CreateThemeAnimationOptions = { isDark: false, onChange }
      render(ThemeButton, { options })
      await flush()
      expect(getButton().textContent).toBe('☀️')

      options.isDark = true
      await flush()
      expect(getButton().textContent).toBe('🌙')
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
      expect(onChange).not.toHaveBeenCalled()

      options.isDark = false
      await flush()
      expect(getButton().textContent).toBe('☀️')
    })

    it('受控源动态换绑：boolean→store、store→新 store、store→boolean 全部重新订阅且旧订阅不泄漏', async () => {
      const onChange = vi.fn()
      const storeA = writable(false)
      const storeB = writable(true)
      const options: CreateThemeAnimationOptions = { isDark: false, onChange }
      render(ThemeButton, { options })
      await flush()
      expect(getButton().textContent).toBe('☀️')

      // boolean → storeA
      options.isDark = storeA
      await flush()
      expect(getButton().textContent).toBe('☀️')
      storeA.set(true)
      await flush()
      expect(getButton().textContent).toBe('🌙')

      // storeA → storeB：storeB 当前为 true，随后改旧 storeA 不得再影响 $isDark
      options.isDark = storeB
      await flush()
      expect(getButton().textContent).toBe('🌙')
      storeA.set(false)
      await flush()
      expect(getButton().textContent).toBe('🌙') // 若仍订阅旧 storeA，这里会掉回 ☀️
      storeB.set(false)
      await flush()
      expect(getButton().textContent).toBe('☀️')
      storeB.set(true)
      await flush()
      expect(getButton().textContent).toBe('🌙')

      // storeB → boolean：旧 storeB 订阅必须退订
      options.isDark = false
      await flush()
      expect(getButton().textContent).toBe('☀️')
      storeB.set(false)
      storeB.set(true)
      await flush()
      expect(getButton().textContent).toBe('☀️')
      options.isDark = true
      await flush()
      expect(getButton().textContent).toBe('🌙')

      // 全程换绑未触发 onChange、未碰 DOM class 与 storage
      expect(onChange).not.toHaveBeenCalled()
      expect(html().classList.contains('dark')).toBe(false)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    })

    it('连续切换受控↔非受控：模式切换后 isDark 来源、订阅与写入归属随新模式走', async () => {
      installFakeViewTransition({ autoRun: true })
      const options: CreateThemeAnimationOptions = {}
      const externalCalls: boolean[] = []
      render(ThemeButton, { options })
      await flush()

      // 1. 非受控：点击写 class + storage
      await fireEvent.click(getButton())
      await flush()
      expect(getButton().textContent).toBe('🌙')
      expect(html().classList.contains('dark')).toBe(true)
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

      // 2. 切到受控（外部 boolean 为 false）：$isDark 立即改由外部 false 派生（不再跟随 html class）
      options.isDark = false
      options.onChange = (next: boolean) => {
        externalCalls.push(next)
        options.isDark = next
        html().classList.toggle('dark', next)
      }
      await flush()
      expect(getButton().textContent).toBe('☀️')
      expect(html().classList.contains('dark')).toBe(true) // class 仍保留非受控阶段留下的值，库不代改

      await fireEvent.click(getButton())
      await flush()
      expect(externalCalls).toEqual([true]) // next = !options.isDark(false) = true
      expect(html().classList.contains('dark')).toBe(true)
      expect(getButton().textContent).toBe('🌙')
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark') // 受控不写 storage

      // 3. 受控 boolean → 受控 store：切到 store 后按钮跟随 store，不跟随 html class
      const store = writable(false)
      options.isDark = store
      await flush()
      expect(getButton().textContent).toBe('☀️')
      store.set(true)
      await flush()
      expect(getButton().textContent).toBe('🌙')

      // 4. 受控 → 非受控：清掉契约后重新以 html class 为事实源，点击重新写 storage
      options.isDark = undefined
      options.onChange = undefined
      await flush()
      expect(getButton().textContent).toBe('🌙') // 当前 html 有 dark class
      expect(html().classList.contains('dark')).toBe(true)
      await fireEvent.click(getButton())
      await flush()
      expect(html().classList.contains('dark')).toBe(false)
      expect(getButton().textContent).toBe('☀️')
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
      expect(externalCalls).toEqual([true]) // 非受控阶段未调 onChange
    })

    it('兜底轮询按需启用：普通可变对象不空转 50ms 定时器，只读 getter 宿主才挂（受控模式）', async () => {
      // 50ms 轮询只兜"拦不住"的受控源（只读 getter / 冻结对象 / Proxy trap 回滚）；
      // 普通可变对象的赋值走 setter 立即同步，不该留下空转定时器。
      const intervalSpy = vi.spyOn(globalThis, 'setInterval')
      const pollCount = () => intervalSpy.mock.calls.filter(([, ms]) => ms === 50).length
      try {
        render(ThemeButton, { options: { isDark: false, onChange: vi.fn() } })
        await flush()
        expect(pollCount()).toBe(0)

        cleanup()
        // ControlledToggle 用 getter 暴露 isDark（等价于 Svelte 5 `$props()` / 纯 getter）：
        // 装不上属性拦截，必须保留轮询
        render(ControlledToggle)
        await flush()
        expect(pollCount()).toBe(1)
      } finally {
        intervalSpy.mockRestore()
      }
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

describe('darkClassName 在创建时锁定（审计 P1-04-2）', () => {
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

  it('创建后改 darkClassName：观察器与 toggle 仍使用创建时的 token', async () => {
    installFakeViewTransition({ autoRun: true })
    const options: CreateThemeAnimationOptions = { darkClassName: 'dark' }
    render(ThemeButton, { options })
    await flush()

    options.darkClassName = 'night'
    await fireEvent.click(getButton())
    await flush()

    expect(html().classList.contains('dark')).toBe(true)
    expect(html().classList.contains('night')).toBe(false)
  })
})