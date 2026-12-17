import { onMount, tick } from 'svelte'
import type { Action } from 'svelte/action'
import { get, readonly, writable } from 'svelte/store'
import type { Readable } from 'svelte/store'

import {
  SKIP_TRANSITION,
  THEME_STORAGE_KEY,
  ThemeAnimationDirection,
  ThemeAnimationType,
  applyThemeClass,
  hasThemeClass,
  isDevEnvironment,
  observeThemeClass,
  resolveAnimationOptions,
  runThemeTransition,
  syncThemeOnMount,
  waitForThemeSync,
  writeStoredTheme,
} from '@theme-switch-animation/core'
import type {
  ResolvedAnimationOptions,
  ThemeAnimationCellShape,
  ThemeAnimationOptions,
} from '@theme-switch-animation/core'

// 先 import 再 export（而非 `export … from`）：dts 打包时 core 的类型才会被内联进 svelte.d.ts，
// 而不是留下一个指向私有 workspace 包的引用。
export { SKIP_TRANSITION, THEME_STORAGE_KEY, ThemeAnimationDirection, ThemeAnimationType, observeThemeClass }
export type { ResolvedAnimationOptions, ThemeAnimationCellShape, ThemeAnimationOptions }

export type CreateThemeAnimationOptions = Omit<ThemeAnimationOptions, 'isDark'> & {
  /**
   * 受控模式：外部暗色状态。与 `onChange` 同时提供才进入受控模式。
   *
   * Svelte 版额外接受 `Readable<boolean>` store——外部状态变化时 `$isDark` 自动跟随。
   * 传布尔值时按懒读 options 取最新值（getter 对象 / 可变 options 对象 / Svelte 5 `$props()`
   * 对象均可；普通对象字面量按创建时的快照工作，与 Vue 版注意点同构）。
   */
  isDark?: boolean | Readable<boolean>
}

export interface CreateThemeAnimationResult<T extends HTMLElement = HTMLButtonElement> {
  /** 挂到触发元素上（`use:trigger`）；CIRCLE 等中心扩散类以该元素中心为圆心 */
  trigger: Action<T>
  toggleTheme: () => void
  /** 当前暗色状态；非受控多实例间以 html class 为事实源自动同步 */
  isDark: Readable<boolean>
  /**
   * 最近一次切换的动画结束 Promise（每次切换更新，模板里 `$finished` 读取最新一轮）。
   * 降级（无动画）时立即结算。除转场被跳过（AbortError）外，错误会令 finished reject；
   * 库内已挂静默 catch 避免全局 unhandledrejection 噪音，显式 await 仍需自行捕获。
   */
  finished: Readable<Promise<void>>
}

type ThemeSwitchMode = 'uncontrolled' | 'controlled' | 'incomplete'

/** §5.2 模式判定：isDark 与 onChange 同时提供 → 受控；都缺省 → 非受控；只提供其一 → 契约不完整 */
function resolveMode(options: CreateThemeAnimationOptions): ThemeSwitchMode {
  const hasIsDark = options.isDark !== undefined
  const hasOnChange = typeof options.onChange === 'function'
  if (hasIsDark && hasOnChange) return 'controlled'
  if (hasIsDark || hasOnChange) return 'incomplete'
  return 'uncontrolled'
}

function isReadableStore(value: unknown): value is Readable<boolean> {
  return typeof value === 'object' && value !== null && typeof (value as Readable<boolean>).subscribe === 'function'
}

/** 读取受控模式的当前暗色状态：store 取值，布尔直接返回（options 可能带 getter，每次切换重新读） */
function readIsDarkOption(options: CreateThemeAnimationOptions): boolean {
  const value = options.isDark
  if (isReadableStore(value)) return get(value)
  return value ?? false
}

/**
 * 交给 core 的 options 只保留动画参数：Svelte 版 isDark 还可能是 Readable store，
 * 与 core 的 ThemeAnimationOptions 结构不兼容（core 本身不消费 isDark，仅做参数解析）。
 */
function toAnimationOptions(options: CreateThemeAnimationOptions): ThemeAnimationOptions {
  const { isDark: _isDark, ...animationOptions } = options
  return animationOptions
}

/**
 * 主题切换动画的 Svelte 适配（行为契约与 React / Vue 版对齐，§5.2 / §5.3 / §5.4）。
 *
 * **非受控模式（默认）**：库内部管理状态——`onMount` 时从 localStorage（key `theme-switch-animation`）
 * 恢复并对齐 `<html>` 上的 `darkClassName`；切换时写回 localStorage 并同步 toggle class。
 * 多实例共享同一事实源（html class）：任一实例切换后，所有实例的 `$isDark` 都会同步
 * （含其它标签页经 storage 事件）。
 *
 * **受控模式**（`isDark` + `onChange` 同时提供）：库不碰 localStorage、不自行改 class——
 * 转场回调内调用 `onChange(next)` 并等待外部系统真实改写 DOM（class 翻转或 data-* 变化，
 * 300ms 超时兜底）后再让浏览器截图。超时未同步时跳过动画直切（SKIP_TRANSITION），
 * 不播放"旧→旧"的空转动画。`isDark` 可传 `Readable<boolean>` store 让 `$isDark` 跟随外部状态，
 * 或传布尔（按懒读 options 取最新值）。
 *
 * **Svelte 转场路线**：`startViewTransition` 回调为 `async () => { …; await tick() }`——
 * 浏览器等 Svelte 的 DOM 更新完成后才对新状态截图。渲染阶段不触碰 `window` / `document` /
 * `localStorage`，`onMount` 在服务端是 no-op，可在 SvelteKit SSR 中安全执行。
 *
 * 必须在组件初始化期间同步调用（与 Vue 的 composable 需要 setup 上下文一致）：内部用
 * `onMount` 注册挂载恢复 / 观察器 / 卸载清理。返回的 `trigger` 是 `use:` action，卸载时清空
 * 触发元素引用（避免残留节点 `getBoundingClientRect()` 全 0 把圆心算到视口左上角）。
 */
export function createThemeAnimation<T extends HTMLElement = HTMLButtonElement>(
  options: CreateThemeAnimationOptions = {},
): CreateThemeAnimationResult<T> {
  const mode = resolveMode(options)

  // isDark 统一走内部 writable：非受控由 observeThemeClass 镜像 html class；受控时 store / 布尔
  // 都归一到同一出口，模板里 $isDark 在两种模式下写法一致。对外只暴露 Readable（readonly）。
  const isDark = writable(mode === 'controlled' ? readIsDarkOption(options) : false)
  // finished 用 store：每次切换替换值，消费方 `$finished` / get() 拿最新一轮
  const finished = writable<Promise<void>>(Promise.resolve())

  if (mode === 'incomplete' && isDevEnvironment()) {
    console.warn(
      '[theme-switch-animation] isDark 与 onChange 需同时提供才进入受控模式；当前按非受控模式处理。',
    )
  }

  let stopObserving: (() => void) | undefined
  let unsubscribeExternal: (() => void) | undefined

  let triggerEl: T | null = null
  const trigger: Action<T> = (node) => {
    triggerEl = node
    return {
      destroy() {
        if (triggerEl === node) triggerEl = null
      },
    }
  }

  onMount(() => {
    const className = resolveAnimationOptions(toAnimationOptions(options)).darkClassName
    if (resolveMode(options) !== 'controlled') {
      const restored = syncThemeOnMount(document, className)
      if (restored !== null) isDark.set(restored)
      // 非受控模式以 html class 为事实源（同页多实例 + 跨标签页 storage 同步）
      stopObserving = observeThemeClass(document, className, (dark) => {
        isDark.set(dark)
      })
    } else if (isReadableStore(options.isDark)) {
      // 受控 + store：外部状态变化时镜像到 $isDark；卸载时退订
      const external = options.isDark
      unsubscribeExternal = external.subscribe((dark) => {
        isDark.set(dark)
      })
    }

    return () => {
      stopObserving?.()
      stopObserving = undefined
      unsubscribeExternal?.()
      unsubscribeExternal = undefined
    }
  })

  function toggleTheme(): void {
    const current = options
    const resolved = resolveAnimationOptions(toAnimationOptions(current))
    const currentMode = resolveMode(current)

    if (currentMode === 'controlled') {
      const next = !readIsDarkOption(current)
      const onChange = current.onChange!
      // 动态从非受控补全为受控时停掉旧观察器（与 Vue 版 watch(mode) 同语义），
      // 避免外部写入 class 后观察器把 isDark 拉回非受控镜像
      stopObserving?.()
      stopObserving = undefined
      // 受控模式方向感知以调用方声明的目标状态为准：外部系统可能写 data-theme 而非 class
      finished.set(runThemeTransition({
        trigger: triggerEl,
        options: resolved,
        nextIsDark: next,
        domUpdate: async () => {
          onChange(next)
          isDark.set(next)
          // 等外部系统真实改写 DOM（class 翻转或 data-* 变化）后再截图；
          // 超时未同步 → SKIP_TRANSITION 跳过动画直切
          const synced = await waitForThemeSync({
            doc: document,
            darkClassName: resolved.darkClassName,
            nextIsDark: next,
          })
          if (!synced) return SKIP_TRANSITION
        },
      }).finished)
      return
    }

    finished.set(runThemeTransition({
      trigger: triggerEl,
      options: resolved,
      domUpdate: async () => {
        // 回调内以 <html> 上的 class 为准取反：读取时刻即变更时刻，连点与多实例不失步
        const next = !hasThemeClass(document, resolved.darkClassName)
        applyThemeClass(document, next, resolved.darkClassName)
        writeStoredTheme(document, next)
        isDark.set(next)
        // 浏览器等 Svelte 的 DOM 更新（组件树内 isDark 文案等）完成后再截图
        await tick()
      },
    }).finished)
  }

  return {
    trigger,
    toggleTheme,
    isDark: readonly(isDark),
    finished: readonly(finished),
  }
}
