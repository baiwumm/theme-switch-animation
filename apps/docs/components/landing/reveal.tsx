'use client'

import type { CSSProperties, ReactNode } from 'react'

import { useInViewOnce } from '@/lib/use-in-view-once'

type Props = {
  children: ReactNode
  delay?: number
  className?: string
}

/**
 * 滚动入场(零依赖版):进入视口挂 .is-visible,上浮过渡与错峰延迟
 * 全在 globals.css(--reveal-delay)。与 motion 版 API 一致,模板曲线相同。
 */
export function Reveal({ children, delay = 0, className }: Props) {
  const { ref, inView } = useInViewOnce<HTMLDivElement>()

  return (
    <div
      ref={ref}
      className={
        className
          ? `reveal ${inView ? 'is-visible' : ''} ${className}`
          : `reveal ${inView ? 'is-visible' : ''}`
      }
      style={
        delay ? ({ '--reveal-delay': `${delay}s` } as CSSProperties) : undefined
      }
    >
      {children}
    </div>
  )
}
