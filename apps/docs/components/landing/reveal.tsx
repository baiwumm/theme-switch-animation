'use client'

import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

import { EASE_OUT } from '@/lib/motion'

type Props = {
  children: ReactNode
  delay?: number
  className?: string
}

/** 滚动入场：上移淡入一次（模板同款 0.45s / EASE_OUT）；reduced-motion 直接静态呈现 */
export function Reveal({ children, delay = 0, className }: Props) {
  const reduce = useReducedMotion()

  return (
    <motion.div
      className={className ? `reveal ${className}` : 'reveal'}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.45, ease: EASE_OUT, delay }}
    >
      {children}
    </motion.div>
  )
}
