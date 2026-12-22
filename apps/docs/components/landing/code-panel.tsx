'use client'

import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { CodeLine, lineText } from '@/components/landing/code-line'
import { TabSwitch } from '@/components/landing/tab-switch'
import { useCodeTab } from '@/components/landing/use-code-tab'
import { WindowChrome } from '@/components/landing/window-chrome'
import { codePanel } from '@/constants/content'
import { EASE_IO } from '@/lib/motion'

/** output 注释行的打字时长 */
const TYPE_MS = 500

/** 五框架代码窗:tab 滑动下划线 + 切换滑入 + output 行逐字打出 */
export function CodePanel() {
  const lang = useCodeTab()
  const reduce = useReducedMotion()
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

  const [typed, setTyped] = useState(() => (reduce ? total : 0))

  useEffect(() => {
    if (reduce) {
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
  }, [total, reduce])

  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = 0
  }, [])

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
        <AnimatePresence mode="wait" initial={false}>
          <motion.pre
            key={lang}
            className="code-block"
            initial={reduce ? false : { opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -8 }}
            transition={{ duration: 0.22, ease: EASE_IO }}
          >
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
          </motion.pre>
        </AnimatePresence>
      </div>
    </div>
  )
}
