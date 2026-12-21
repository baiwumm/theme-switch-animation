import type { ReactNode } from 'react'

/** 小节眉标（globals.css 的 .eyebrow：mono 大字距 + 品牌绿前缀点） */
export function Eyebrow({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <p className={className ? `eyebrow ${className}` : 'eyebrow'}>{children}</p>
  )
}
