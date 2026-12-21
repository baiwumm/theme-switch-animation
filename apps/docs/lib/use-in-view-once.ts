'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * 进入视口一次即触发的哨兵(替代 motion 的 useInView):IntersectionObserver
 * 直连,reduce-motion 下跳过观察直接置真——入场过渡交给 CSS 全局兜底压成瞬时。
 */
export function useInViewOnce<T extends HTMLElement>(threshold = 0.15) {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setInView(true)
      return
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true)
          io.disconnect()
        }
      },
      { threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])

  return { ref, inView }
}
