'use client'

import type { LucideIcon } from 'lucide-react'
import {
  Braces,
  Link2,
  PlugZap,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { useEffect, useRef } from 'react'

import type { FeatureIcon } from '@/constants/content'

const icons: Record<FeatureIcon, LucideIcon> = {
  braces: Braces,
  sparkles: Sparkles,
  'plug-zap': PlugZap,
  link: Link2,
  shield: ShieldCheck,
  sliders: SlidersHorizontal,
}

type Props = {
  icon: FeatureIcon
  title: string
  copy: string
}

export function FeatureCard({ icon, title, copy }: Props) {
  const Icon = icons[icon]
  const iconRef = useRef<SVGSVGElement>(null)

  // 把所有描边段归一到 pathLength=1,hover 的 stroke-dashoffset 1→0
  // 才能无视图标真实几何、统一跑 620ms 的「重绘」动画
  useEffect(() => {
    const svg = iconRef.current
    if (!svg) return
    svg
      .querySelectorAll<SVGGeometryElement>(
        'path, circle, line, rect, polyline, polygon',
      )
      .forEach((shape) => {
        if (shape.getAttribute('stroke') === 'none') return
        shape.setAttribute('pathLength', '1')
      })
  }, [])

  return (
    <article className="feature-card">
      <span className="feature-icon">
        <Icon ref={iconRef} size={22} strokeWidth={2} aria-hidden="true" />
      </span>
      <h3 className="feature-title">{title}</h3>
      <p className="feature-copy">{copy}</p>
    </article>
  )
}
