'use client'

import type { ComponentType } from 'react'

import {
  NextMark,
  NuxtMark,
  ReactMark,
  SvelteMark,
  VueMark,
} from '@/components/landing/framework-glyphs'
import { setLang, useCodeTab } from '@/components/landing/use-code-tab'
import type { CodeFramework } from '@/constants/content'
import { codePanel } from '@/constants/content'

const marks: Record<CodeFramework, ComponentType<{ className?: string }>> = {
  react: ReactMark,
  vue: VueMark,
  svelte: SvelteMark,
  nuxt: NuxtMark,
  next: NextMark,
}

/**
 * 框架 tab(零 motion):下划线只渲染在活动 tab 上,切换即重挂载,
 * globals.css 的 underline-in 弹入替代 layoutId 滑动;方向键可循环切换。
 */
export function TabSwitch() {
  const lang = useCodeTab()

  function move(from: CodeFramework, delta: number) {
    const current = codePanel.tabs.findIndex((item) => item.id === from)
    const next =
      codePanel.tabs[
        (current + delta + codePanel.tabs.length) % codePanel.tabs.length
      ]
    setLang(next.id)
    document.getElementById(`tab-${next.id}`)?.focus()
  }

  return (
    <div className="tabs" role="tablist" aria-label="代码示例框架">
      {codePanel.tabs.map((tab) => {
        const active = tab.id === lang
        const Mark = marks[tab.id]
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={active}
            aria-controls="code-sample"
            tabIndex={active ? 0 : -1}
            className="tab"
            onClick={() => setLang(tab.id)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
                return
              }
              event.preventDefault()
              move(tab.id, event.key === 'ArrowRight' ? 1 : -1)
            }}
          >
            <Mark />
            {tab.label}
            {active ? (
              <span className="tab-underline" aria-hidden="true" />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
