import { THEME_STORAGE_KEY } from './types'

/** localStorage 中持久化的取值 */
export type StoredTheme = 'light' | 'dark'

function getStorage(doc: Document): Storage | null {
  try {
    return doc.defaultView?.localStorage ?? null
  } catch {
    // 隐私模式 / 禁用存储 / 跨域 iframe 等场景访问 localStorage 本身会抛错
    return null
  }
}

/** 读取持久化的主题；没有记录或值非法时返回 null */
export function readStoredTheme(doc: Document, key: string = THEME_STORAGE_KEY): StoredTheme | null {
  try {
    const raw = getStorage(doc)?.getItem(key)
    return raw === 'dark' || raw === 'light' ? raw : null
  } catch {
    return null
  }
}

/** 持久化主题；存储不可用时静默 */
export function writeStoredTheme(doc: Document, isDark: boolean, key: string = THEME_STORAGE_KEY): void {
  try {
    getStorage(doc)?.setItem(key, isDark ? 'dark' : 'light')
  } catch {
    // 配额耗尽 / 只读存储：状态仍以 class 为准，不影响本次切换
  }
}

export function hasThemeClass(doc: Document, className: string): boolean {
  return doc.documentElement.classList.contains(className)
}

/** 把 `documentElement` 上的暗色类名对齐到 `isDark`，不触碰其他 class */
export function applyThemeClass(doc: Document, isDark: boolean, className: string): void {
  doc.documentElement.classList.toggle(className, isDark)
}

/**
 * 挂载时恢复主题：读 localStorage，把 class 对齐到存储值并返回当前暗色状态。
 * 没有记录时返回 null 且不改动 DOM（沿用页面初始状态）。
 */
export function syncThemeOnMount(doc: Document, className: string, key: string = THEME_STORAGE_KEY): boolean | null {
  const stored = readStoredTheme(doc, key)
  if (stored === null) return null
  const isDark = stored === 'dark'
  applyThemeClass(doc, isDark, className)
  return isDark
}

/**
 * 以 `<html>` 上的暗色类名为事实源持续观察（非受控多实例 / 跨标签页同步）：
 * 同页任一实例切换 class 后所有观察者同步；其它标签页的切换经 storage 事件同步。
 * 立即回调一次当前状态；无 MutationObserver 的环境只保留初始回读。
 * 返回停止观察的函数。仅供客户端调用（内部会触碰 DOM 与 window 事件）。
 *
 * storage 事件策略（审计 P0-03）：
 * - 只处理 `storageArea` 为空或等于本页 `localStorage`（`sessionStorage` / 其它 Storage 忽略）、
 *   且 `key` 等于本 key（主题写入）或 `null`（`clear()`）的事件；
 * - 合法 `event.newValue`（`'dark'` / `'light'`）直接应用到本页 `<html>` 的 class——其它标签页的
 *   storage 事件不会替本页改 DOM，只回读旧 class 是审计发现的失效根因；
 * - 事件处理只改 class、**绝不写 localStorage**，因此不会再触发对端的 storage 事件，杜绝跨标签回环；
 * - `removeItem`（`newValue === null`）、`clear()`、非法值与未知主题值（`'blue'` / `'system'` 等）：
 *   不猜测默认主题、不改动本页 class，保持当前 DOM 主题不变（与 `syncThemeOnMount` 对无记录/非法值
 *   不动 DOM 的策略一致），仅回读一次 class 让观察者按 class 事实源去重；
 * - 应用 class 后同步 `read()` 通知本页观察者，随后的 MutationObserver 微任务回读因 `last` 去重不再重复回调。
 */
export function observeThemeClass(
  doc: Document,
  className: string,
  onChange: (isDark: boolean) => void,
  key: string = THEME_STORAGE_KEY,
): () => void {
  // 只在状态真变化时回调：无关 class 变更、storage 回读不变时不打扰观察者
  let last: boolean | undefined
  const read = () => {
    const dark = hasThemeClass(doc, className)
    if (dark !== last) {
      last = dark
      onChange(dark)
    }
  }
  read()
  let observer: MutationObserver | undefined
  if (typeof MutationObserver !== 'undefined') {
    observer = new MutationObserver(read)
    observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] })
  }
  const onStorage = (event: StorageEvent): void => {
    if (event.storageArea !== null) {
      const storage = getStorage(doc)
      if (!storage || event.storageArea !== storage) return
    }
    if (event.key !== null && event.key !== key) return
    if (event.key === key && (event.newValue === 'dark' || event.newValue === 'light')) {
      applyThemeClass(doc, event.newValue === 'dark', className)
    }
    read()
  }
  doc.defaultView?.addEventListener('storage', onStorage)
  return () => {
    observer?.disconnect()
    doc.defaultView?.removeEventListener('storage', onStorage)
  }
}
