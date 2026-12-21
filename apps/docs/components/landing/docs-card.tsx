'use client'

import { ArrowRight } from 'lucide-react'
import { useEffect, useState } from 'react'

import { docs } from '@/constants/content'

const TOC_MS = 6000

/**
 * 目录 mock(纯装饰):绿色指示条每 6s 换到下一行,hover/暂停时停住;
 * 指示条随活动行重挂载,展开动画在 globals.css(toc-rule-in),零 motion。
 */
function TocMock() {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => {
      setActive((index) => (index + 1) % docs.toc.length)
    }, TOC_MS)
    return () => window.clearInterval(timer)
  }, [paused])

  return (
    <div
      className="toc"
      aria-hidden="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {docs.toc.map((row, index) => {
        const isActive = index === active
        return (
          <div key={row.label} className="toc-row" data-active={isActive}>
            {isActive ? <span className="toc-rule" aria-hidden="true" /> : null}
            <span>{row.label}</span>
            <span className="toc-minutes">{row.minutes}</span>
          </div>
        )
      })}
    </div>
  )
}

export function DocsCard() {
  return (
    <div className="panel-card">
      <h3 className="h3">{docs.title}</h3>
      <p className="panel-line">{docs.line}</p>
      <TocMock />
      <a className="btn btn-secondary btn-sm" href={docs.cta.href}>
        {docs.cta.label}
        <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
      </a>
    </div>
  )
}
