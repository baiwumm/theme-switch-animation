'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { CodeLine, lineText } from '@/components/landing/code-line'
import { TabSwitch } from '@/components/landing/tab-switch'
import { useCodeTab } from '@/components/landing/use-code-tab'
import { WindowChrome } from '@/components/landing/window-chrome'
import { codePanel } from '@/constants/content'

/** output 注释行的打字时长 */
const TYPE_MS = 500

/**
 * 五框架代码窗(零 motion):tab 切换经 key={lang} 重挂载 <pre>,
 * 滑入动画由 globals.css 的 code-in 重放;output 行打字机是纯 rAF + setState,
 * reduce-motion 直接呈现全文。
 */
export function CodePanel() {
  const lang = useCodeTab()
  const lines = codePanel.samples[lang]

  const { total, offsets } = useMemo(() => {
    let running = 0
    const map = new Map<number, number>()
    lines.forEach((line, index) => {
      if (line.output) {
        map.set(index, running)
        running += lineText(line).length
      }
    })
    return { total: running, offsets: map }
  }, [lines])

  const [typed, setTyped] = useState(total)

  // biome-ignore lint/correctness/useExhaustiveDependencies: lang 是刻意触发器——切 tab 时重启打字动画,体内无需引用
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTyped(total)
      return
    }
    setTyped(0)
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / TYPE_MS)
      setTyped(Math.round(progress * total))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [lang, total, setTyped])

  const scrollRef = useRef<HTMLDivElement>(null)

  // biome-ignore lint/correctness/useExhaustiveDependencies: lang 是刻意触发器——切 tab 后复位横向滚动
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = 0
  }, [lang])

  return (
    <div className="code-panel">
      <WindowChrome title={codePanel.title} />

      <div className="code-tabs-row">
        <TabSwitch />
        <span className="caption hidden sm:inline">{codePanel.caption}</span>
      </div>

      <div
        className="code-scroll"
        id="code-sample"
        role="tabpanel"
        aria-labelledby={`tab-${lang}`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: tabpanel 可聚焦是模板的键盘可达设计
        tabIndex={0}
        ref={scrollRef}
      >
        <pre key={lang} className="code-block">
          {lines.map((line, index) => {
            const offset = offsets.get(index)
            return (
              <CodeLine
                // biome-ignore lint/suspicious/noArrayIndexKey: 行集合随 tab 静态重建,key 已含 lang
                key={`${lang}-${index}`}
                line={line}
                typed={
                  offset === undefined
                    ? undefined
                    : Math.max(
                        0,
                        Math.min(lineText(line).length, typed - offset),
                      )
                }
              />
            )
          })}
        </pre>
      </div>
    </div>
  )
}
