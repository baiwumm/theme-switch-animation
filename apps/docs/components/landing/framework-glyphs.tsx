/**
 * 五个入口的手绘单色标记：React / Vue / Svelte / Nuxt 适配 + Next.js 客户端组件用法。
 * 出自视觉模板（为辨识而画，非官方品牌资源拷贝），与模板的 mono 手绘语言一致。
 */

type MarkProps = { className?: string }

const base = {
  width: 18,
  height: 18,
  viewBox: '0 0 18 18',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
}

export function ReactMark({ className }: MarkProps) {
  return (
    <svg {...base} aria-hidden="true" className={className}>
      <circle cx="9" cy="9" r="1.4" fill="currentColor" stroke="none" />
      <ellipse cx="9" cy="9" rx="7" ry="2.7" />
      <ellipse cx="9" cy="9" rx="7" ry="2.7" transform="rotate(60 9 9)" />
      <ellipse cx="9" cy="9" rx="7" ry="2.7" transform="rotate(120 9 9)" />
    </svg>
  )
}

export function VueMark({ className }: MarkProps) {
  return (
    <svg {...base} aria-hidden="true" className={className}>
      <path d="M1.8 3.8h3.5L9 9.1l3.7-5.3h3.5L9 15.2Z" />
      <path d="M5.3 3.8h2.3L9 6.1l1.4-2.3h2.3" />
    </svg>
  )
}

export function SvelteMark({ className }: MarkProps) {
  return (
    <svg {...base} aria-hidden="true" className={className}>
      <path d="M12.4 2.6c-2.6-.3-5 1-5.9 3.2-.6 1.5-.2 2.9.8 4 .6.8.6 1.6 0 2.2-1 1-2.4 1-3.4.2 1.1 1.9 3.4 2.7 5.4 2 1.8-.6 2.9-2.3 2.8-4.1-.1-1.3-.7-2.2-1.1-3.1-.3-.8-.2-1.7.3-2.4.3-.4.7-.7 1.1-.9.1-.2.3-.4 0-1.1Z" />
      <path d="M7.2 12.9c.9.2 1.8 0 2.4-.6" />
    </svg>
  )
}

export function NuxtMark({ className }: MarkProps) {
  return (
    <svg {...base} aria-hidden="true" className={className}>
      <path d="M1.6 13.2 6.4 4.4l3.1 5.5 1.3-2.3 4.6 5.6Z" />
      <path d="M5.1 11.6h3.2" />
    </svg>
  )
}

/** Next.js：圆环 N 与上扬对角线。 */
export function NextMark({ className }: MarkProps) {
  return (
    <svg {...base} aria-hidden="true" className={className}>
      <circle cx="9" cy="9" r="6.9" />
      <path d="M6.2 12.2V5.8l5.6 6.4V5.8" />
      <path d="M12.4 12.1 15.9 3.6" />
    </svg>
  )
}
