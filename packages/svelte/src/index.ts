import { afterUpdate, onMount, tick } from 'svelte'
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
   * 受控模式下返回值 `$isDark` **始终由外部源派生**：点击只调用 `onChange`，不乐观改写返回值；
   * 传布尔值时支持可变 options 对象 / `$props()` / getter 对象的字段更新以及 store↔boolean 动态换绑
   * （字段变更立即跟踪，另以组件更新与低频兜底轮询覆盖代理对象）。
   */
  isDark?: boolean | Readable<boolean>
}

export interface CreateThemeAnimationResult<T extends HTMLElement = HTMLButtonElement> {
  /** 挂到触发元素上（Svelte 4 用 `use:trigger`；Svelte 5.29+ 通过 `fromAction(trigger)` 转 attachment）；CIRCLE 等中心扩散类以该元素中心为圆心 */
  trigger: Action<T, void>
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
 * 转场回调内调用 `onChange(next)` 并等待外部系统真实改写 DOM（class 与已知主题属性无冲突地到达目标，
 * 300ms 超时兜底）后再让浏览器截图。超时未同步时跳过动画直切（SKIP_TRANSITION），
 * 不播放"旧→旧"的空转动画。`isDark` 传 `Readable<boolean>` store 时 `$isDark` 订阅外部 store，传布尔时跟踪外部字段值——
 * 两种形态下 `$isDark` 都由外部事实源派生，点击不做乐观覆盖。
 *
 * **Svelte 转场路线**：`startViewTransition` 回调为 `async () => { …; await tick() }`——
 * 浏览器等 Svelte 的 DOM 更新完成后才对新状态截图。渲染阶段不触碰 `window` / `document` /
 * `localStorage`，`onMount` 在服务端是 no-op，可在 SvelteKit SSR 中安全执行。
 *
 * 必须在组件初始化期间同步调用（与 Vue 的 composable 需要 setup 上下文一致）：内部用
 * `onMount` 注册挂载恢复 / 观察器 / 卸载清理。返回的 `trigger` 兼容 Svelte 4 的 `use:` action（Svelte 5.29+
 * 通过 `fromAction(trigger)` 转为 attachment），卸载时清空
 * 触发元素引用（避免残留节点 `getBoundingClientRect()` 全 0 把圆心算到视口左上角）。
 */
export function createThemeAnimation<T extends HTMLElement = HTMLButtonElement>(
  options: CreateThemeAnimationOptions = {},
): CreateThemeAnimationResult<T> {
  const mode = resolveMode(options)

  // isDark 统一走内部 writable：非受控由 observeThemeClass 镜像 html class；受控只从外部源
  // （options.isDark 布尔或 Readable store）同步，点击永不调用 set(next) 乐观覆盖。对外只暴露 readonly。
  const isDark = writable(mode === 'controlled' ? readIsDarkOption(options) : false)
  // finished 用 store：每次切换替换值，消费方 `$finished` / get() 拿最新一轮
  const finished = writable<Promise<void>>(Promise.resolve())

  // darkClassName 在创建时锁定（审计 P1-04-2）：class 观察器、挂载恢复、toggle 必须共用
  // 同一个 token；运行中改它会让观察器盯旧 class 而 toggle 改新 class，镜像永久失步。
  // 含空白 / 空串由 core 统一回落默认（classList 只接受单 token）。
  const themeClass = resolveAnimationOptions(toAnimationOptions(options)).darkClassName

  if (mode === 'incomplete' && isDevEnvironment()) {
    console.warn(
      '[theme-switch-animation] isDark 与 onChange 需同时提供才进入受控模式；当前按非受控模式处理。',
    )
  }

  let mounted = false
  let syncing = false
  let stopObserving: (() => void) | undefined
  let unsubscribeExternal: (() => void) | undefined
  let subscribedStore: Readable<boolean> | undefined
  let externalStoreValue = false
  let pollTimer: ReturnType<typeof setInterval> | undefined
  /** `isDark` 的属性拦截是否装上：装上后普通赋值即走 setter，不再需要轮询兜底 */
  let tracksIsDark = false
  const restoreProperties: Array<() => void> = []

  let triggerEl: T | null = null
  const trigger: Action<T, void> = (node) => {
    triggerEl = node
    return {
      destroy() {
        if (triggerEl === node) triggerEl = null
      },
    }
  }

  function stopClassObserver(): void {
    stopObserving?.()
    stopObserving = undefined
  }

  function unsubscribeStore(): void {
    unsubscribeExternal?.()
    unsubscribeExternal = undefined
    subscribedStore = undefined
  }

  /**
   * 兜底轮询只在"拦不住"的受控源上启用（只读 getter 如 `$props()`/纯 getter、冻结对象、
   * Proxy trap 回滚）：这些场景外部换值不经过 setter，只能靠 afterUpdate + 轮询收敛。
   * 普通可变对象的赋值已由 setter 立即同步，非受控由 class 观察器覆盖——两者都不空转 50ms 定时器。
   */
  function ensurePoll(): void {
    const needed = mounted && !tracksIsDark && resolveMode(options) === 'controlled'
    if (needed && pollTimer === undefined) {
      pollTimer = setInterval(syncFromExternal, 50)
    } else if (!needed && pollTimer !== undefined) {
      clearInterval(pollTimer)
      pollTimer = undefined
    }
  }

  /**
   * 把订阅关系与返回值对齐到当前模式与受控源（幂等、可重入保护）：
   * - 非受控（含契约不完整回落）：确保只挂一份 observeThemeClass，并退订外部 store；返回值镜像 `<html>` class；
   * - 受控 + store：确保只订阅当前这份 store（换 store 先退旧的）；返回值镜像 store 最新值；
   * - 受控 + boolean：退订外部 store、停 class 观察器；返回值取当前外部 `options.isDark`。
   */
  function syncFromExternal(): void {
    if (!mounted || syncing) return
    ensurePoll()
    syncing = true
    try {
      const currentMode = resolveMode(options)
      if (currentMode !== 'controlled') {
        unsubscribeStore()
        if (!stopObserving) {
          stopObserving = observeThemeClass(document, themeClass, (dark) => {
            isDark.set(dark)
          })
        } else {
          isDark.set(hasThemeClass(document, themeClass))
        }
        return
      }

      stopClassObserver()
      const externalStore = isReadableStore(options.isDark) ? options.isDark : undefined
      if (externalStore) {
        if (subscribedStore !== externalStore) {
          unsubscribeExternal?.()
          unsubscribeExternal = undefined
          subscribedStore = externalStore
          unsubscribeExternal = externalStore.subscribe((dark) => {
            externalStoreValue = dark
            isDark.set(dark)
          })
        }
        isDark.set(externalStoreValue)
      } else {
        unsubscribeStore()
        isDark.set(typeof options.isDark === 'boolean' ? options.isDark : false)
      }
    } finally {
      syncing = false
    }
  }

  /**
   * 普通可变对象（含字面量与 getter/setter 对象）的就地字段赋值拦截：
   * 外部写 `options.isDark = ...`（含换成新 store）或 `options.onChange = ...` 时同步重建订阅与返回值。
   * 只读 getter（如 Svelte 5 `$props()` / 纯 getter）交给 afterUpdate 与兜底轮询；卸载时恢复原描述符。
   */
  function installPropertyTracking(): void {
    for (const key of ['isDark', 'onChange'] as const) {
      try {
        const desc = Object.getOwnPropertyDescriptor(options, key)
        if (desc && !desc.configurable) continue
        if (desc && desc.get && !desc.set) continue // 只读 getter：不可赋值，由 afterUpdate / 轮询覆盖
        let backing: unknown = desc && 'value' in desc ? desc.value : undefined
        const origGet = desc && 'get' in desc ? desc.get : undefined
        const origSet = desc && 'set' in desc ? desc.set : undefined

        Object.defineProperty(options, key, {
          configurable: true,
          enumerable: desc ? desc.enumerable : true,
          get() {
            return origGet ? origGet.call(options) : backing
          },
          set(value: unknown) {
            if (origSet) origSet.call(options, value)
            else backing = value
            syncFromExternal()
          },
        })

        // 防御 Proxy 的 defineProperty trap 未保留访问器描述符：校验失败立即回滚，改走轮询兜底
        const check = Object.getOwnPropertyDescriptor(options, key)
        if (!check || typeof check.get !== 'function') {
          if (desc) Object.defineProperty(options, key, desc)
          else delete (options as Record<string, unknown>)[key]
          continue
        }
        restoreProperties.push(() => {
          try {
            if (desc && 'value' in desc) Object.defineProperty(options, key, { ...desc, value: backing })
            else if (desc) Object.defineProperty(options, key, desc)
            else delete (options as Record<string, unknown>)[key]
          } catch {
            // 调用方在生命周期内把属性改成了不可配置：放弃恢复，不影响其余清理
          }
        })
        // 只有 isDark 的拦截能覆盖"赋值后立即同步"；onChange 拦截只是为了换回调。
        if (key === 'isDark') tracksIsDark = true
      } catch {
        // 冻结 / 不可配置对象：跳过属性拦截，由 afterUpdate 与兜底轮询保证最终一致
      }
    }
  }

  onMount(() => {
    mounted = true
    if (resolveMode(options) !== 'controlled') {
      const restored = syncThemeOnMount(document, themeClass)
      if (restored !== null) isDark.set(restored)
    }
    installPropertyTracking()
    syncFromExternal()
    // 是否挂轮询由 ensurePoll 按"拦截是否装上 + 当前模式"决定（见其注释）：值未变时
    // writable.set(同值布尔) 不触发订阅者，即便启用也只有读值开销；卸载即清理。
    ensurePoll()

    return () => {
      mounted = false
      stopClassObserver()
      unsubscribeStore()
      if (pollTimer !== undefined) {
        clearInterval(pollTimer)
        pollTimer = undefined
      }
      for (const restore of restoreProperties.splice(0)) restore()
    }
  })

  // 宿主组件每次更新后对齐一次（覆盖 $props() 响应式属性在父组件里换引用/换 store 的场景）。
  // SSR 或服务端/组件外直接调用 createThemeAnimation 时没有组件实例，afterUpdate 会抛错——捕获跳过。
  try {
    afterUpdate(() => {
      syncFromExternal()
    })
  } catch {
    // 非组件上下文：跳过
  }

  function toggleTheme(): void {
    syncFromExternal()
    const current = options
    const resolved = resolveAnimationOptions(toAnimationOptions(current))
    const currentMode = resolveMode(current)

    if (currentMode === 'controlled') {
      const next = !readIsDarkOption(current)
      const onChange = current.onChange!
      // 受控模式方向感知以调用方声明的目标状态为准：外部系统可能写 data-theme 而非 class
      finished.set(runThemeTransition({
        trigger: triggerEl,
        options: { ...resolved, darkClassName: themeClass },
        nextIsDark: next,
        domUpdate: async () => {
          // 只通知外部：不乐观改写 isDark、不改 class、不写 localStorage。
          // onChange 抛错时直接抛出（界面保持外部真值；错误经 finished reject，库内已挂静默 catch）。
          onChange(next)
          // onChange 同步更新了外部源时立即跟随；onChange 空操作时这里读到的仍是外部原值，保持不变。
          syncFromExternal()
          // 等外部系统真实改写 DOM（class 与已知主题属性无冲突）后再截图；
          // 超时未同步 → SKIP_TRANSITION 跳过动画直切
          const synced = await waitForThemeSync({
            doc: document,
            darkClassName: themeClass,
            nextIsDark: next,
          })
          if (!synced) return SKIP_TRANSITION
        },
      }).finished)
      return
    }

    finished.set(runThemeTransition({
      trigger: triggerEl,
      options: { ...resolved, darkClassName: themeClass },
      domUpdate: async () => {
        // 回调内以 <html> 上的 class 为准取反：读取时刻即变更时刻，连点与多实例不失步
        const next = !hasThemeClass(document, themeClass)
        applyThemeClass(document, next, themeClass)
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
