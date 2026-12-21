type Props = {
  size?: number
  className?: string
}

/**
 * 方括号半揭圆：模板为本项目画的 brand glyph——括号内的圆一半实心一半线框，
 * 正是 mask 揭开新主题的瞬间。绿与墨双色走 CSS 变量，明暗双主题自动联动。
 */
export function BrandGlyph({ size = 22, className }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M7.6 5.2c-1.3 0-1.9.7-1.9 2v1.9c0 .8-.5 1.3-1.3 1.3v.4c.8 0 1.3.5 1.3 1.3v1.9c0 1.3.6 2 1.9 2"
        style={{ stroke: 'var(--accent)' }}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M16.4 5.2c1.3 0 1.9.7 1.9 2v1.9c0 .8.5 1.3 1.3 1.3v.4c-.8 0-1.3.5-1.3 1.3v1.9c0 1.3-.6 2-1.9 2"
        style={{ stroke: 'var(--accent)' }}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.3" />
      <path d="M12 9a3 3 0 0 1 0 6z" style={{ fill: 'var(--accent)' }} />
    </svg>
  )
}

export function StarGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9-4.4-4.2 6-.8z"
        fill="currentColor"
      />
    </svg>
  )
}
