import { hasThemeClass } from './uncontrolled'
import { isDevEnvironment } from './types'

/**
 * 受控模式同步协议的兜底超时（§5.4 v1.1 修订 #1）。
 * MutationObserver 是 DOM 变更后的微任务，通常远快于此值；
 * next-themes（passive effect）与 @nuxtjs/color-mode（插件 watch）写 class 也很快，
 * 但并非绝对，300ms 提供余量。若实测频繁触发超时，按 §5.4 备选方案切换混合模式。
 */
export const THEME_SYNC_TIMEOUT_MS = 300

export interface WaitForThemeSyncOptions {
  doc: Document
  /** 外部主题系统持有的暗色类名 */
  darkClassName: string
  /** 本次切换期望达到的暗色状态 */
  nextIsDark: boolean
  /** 兜底超时 ms，默认 300 */
  timeoutMs?: number
}

/**
 * 受控模式同步协议（§5.4）：等待外部主题系统把 DOM 真实改写后再让浏览器截图。
 *
 * 事实源优先级（v1.29 / 审计 P0-02）——`<html>` 上可能同时存在 class 与主题属性，按"无冲突才确认"判定：
 * 1. **已知主题属性优先检查冲突**：`data-theme` / `data-color-mode` / `data-mode` 中只要有一个存在
 *    且值与目标不符（如目标是亮、属性仍是 `'dark'`），一律视为未同步——不能因为"没有 dark class"
 *    就误判成功。纯属性集成（不挂 dark class）在暗→亮时必须等属性真正改写成 `'light'`。
 * 2. **属性不冲突时，class 也不得反向冲突**：属性已到目标但 `<html>` 仍挂着暗色 class（切亮场景）
 *    时同样继续等——此时页面视觉主题仍是暗的，截图会截到旧主题。
 * 3. 以上两条都通过后，class 状态符合目标、或存在至少一个已知主题属性（其值已确认符合目标）→ 达成。
 *    纯 class 集成（无任何已知主题属性）只看 `classList.contains(darkClassName)` 是否等于目标。
 *
 * 只监听 `documentElement` 的 `class` 与上述三个已知主题属性（**不是任意 `data-*`**），
 * 无关属性（如 `data-scroll-locked`、`style`）变化不会触发成功：
 * - 达成目标 → resolve(true)；初始即达成（同步写入的外部系统）→ 立即 resolve(true)；
 * - 超时（默认 300ms）时再复查一次目标状态，仍未达成 → resolve(false)：调用方返回
 *   SKIP_TRANSITION 让转场跳过——此刻新截图必然还是旧主题，播放动画只会得到"旧→旧"的空转；
 * - 无 MutationObserver 的环境无法等待：立即 resolve(false)（目标已达成时上面已提前返回 true），不悬挂。
 *
 * 库自身不改 class、不碰 localStorage——DOM 归属外部，这里只"等"。
 */
export function waitForThemeSync({
  doc,
  darkClassName,
  nextIsDark,
  timeoutMs = THEME_SYNC_TIMEOUT_MS,
}: WaitForThemeSyncOptions): Promise<boolean> {
  const themeAttributes = ['data-theme', 'data-color-mode', 'data-mode']
  const attributeMatches = (value: string | null) =>
    nextIsDark ? value === 'dark' || value === darkClassName : value === 'light'
  const synced = (): boolean => {
    const el = doc.documentElement
    const present = themeAttributes.filter((name) => el.getAttribute(name) !== null)
    // 1. 任一已存在的已知主题属性与目标冲突 → 未同步（覆盖"缺 dark class 即成功"的假同步）
    if (present.some((name) => !attributeMatches(el.getAttribute(name)))) return false
    // 2. 属性未冲突但 dark class 与"切亮"目标冲突（属性切了 class 还没切）→ 继续等
    if (!nextIsDark && hasThemeClass(doc, darkClassName)) return false
    // 3. 无冲突前提下：class 已到目标，或属性在场（其值已通过第 1 步校验 = 符合目标）→ 达成
    return hasThemeClass(doc, darkClassName) === nextIsDark || present.length > 0
  }

  if (synced()) return Promise.resolve(true)

  // 无 MutationObserver 的环境无法等待：立即放行，等同超时降级，保证不悬挂
  if (typeof MutationObserver === 'undefined') return Promise.resolve(false)

  return new Promise<boolean>((resolve) => {
    let settled = false
    const observer = new MutationObserver(() => {
      if (synced()) settle(true)
    })
    const timer = setTimeout(() => settle(synced()), timeoutMs)

    function settle(value: boolean): void {
      if (settled) return
      settled = true
      observer.disconnect()
      clearTimeout(timer)
      if (!value && isDevEnvironment()) {
        console.warn(
          `[theme-switch-animation] ${timeoutMs}ms 内未观察到主题同步（class / data-theme / data-color-mode / data-mode），本次切换跳过动画、直切处理。`,
        )
      }
      resolve(value)
    }

    observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['class', ...themeAttributes] })
  })
}
