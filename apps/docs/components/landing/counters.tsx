'use client'

import { useInView, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

import { counters } from '@/constants/content'

function Counter({
  value,
  suffix,
  caption,
}: {
  value: number
  suffix: string
  caption: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.5 })
  const reduce = useReducedMotion()
  const decimals = Number.isInteger(value) ? 0 : 1
  const [display, setDisplay] = useState(reduce ? value : 0)

  useEffect(() => {
    if (!inView) return
    if (reduce) {
      setDisplay(value)
      return
    }
    let frame = 0
    const start = performance.now()
    const duration = 600
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      setDisplay(value * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
      else setDisplay(value)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [inView, reduce, value])

  return (
    <div className="counter" ref={ref}>
      <p className="counter-figure" aria-hidden="true">
        {display.toFixed(decimals)}
        {suffix}
        <span className="counter-dot" aria-hidden="true" />
      </p>
      <span className="sr-only">{`${value.toFixed(decimals)}${suffix}`}</span>
      <p className="counter-caption">{caption}</p>
    </div>
  )
}

/** 数据带:全部可查证的事实,滚入视口后 600ms 数完(0 保持为 0) */
export function Counters() {
  return (
    <div className="counters">
      <div className="container-page">
        <div className="counters-grid">
          {counters.map((counter) => (
            <Counter key={counter.caption} {...counter} />
          ))}
        </div>
      </div>
    </div>
  )
}
