'use client'

// 回到顶部（token-usage 同款）：页面滚动过阈值后浮出，点击平滑回顶
// （reduced-motion 下瞬时跳转）。显隐、悬停、按压全部走 CSS 过渡
// （globals.css 的 .back-to-top），滚动监听用 rAF 节流，一帧最多一次 state 读取。
//
// 幅度刻意收小：进入位移 6px、缩放 95% → 100%，200ms 缓出；悬停不再
// 整体上浮，只换描边与文字色；按压 scale(0.96)。
// 收起态保持 invisible + inert，不进无障碍树也不可聚焦。

import { ArrowUp } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

/** 滚过这一步才浮出；Hero 约一屏高，避免一进页就出现。 */
const SHOW_AFTER_PX = 480

export function BackToTop() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let frame = 0

    const update = () => {
      frame = 0
      setVisible(window.scrollY > SHOW_AFTER_PX)
    }
    const schedule = () => {
      if (frame) return
      frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })

    return () => {
      window.removeEventListener('scroll', schedule)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  const scrollToTop = useCallback(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  }, [])

  return (
    <button
      type="button"
      className="back-to-top"
      data-visible={visible}
      inert={!visible}
      aria-label="回到顶部"
      onClick={scrollToTop}
    >
      <ArrowUp aria-hidden="true" className="size-4.5" />
    </button>
  )
}
