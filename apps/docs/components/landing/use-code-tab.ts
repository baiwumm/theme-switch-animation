'use client'

import { useSyncExternalStore } from 'react'

import type { CodeFramework } from '@/constants/content'

/**
 * 代码示例的框架 tab 状态:模块级单源 + useSyncExternalStore,
 * 页面级状态不需要 context 也不需要 Provider(模板同款做法)。
 */
let lang: CodeFramework = 'react'
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getLang(): CodeFramework {
  return lang
}

export function setLang(next: CodeFramework) {
  if (next === lang) return
  lang = next
  listeners.forEach((listener) => {
    listener()
  })
}

export function useCodeTab() {
  return useSyncExternalStore(subscribe, getLang, getLang)
}
