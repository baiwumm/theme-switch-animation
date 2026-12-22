'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'

import {
  ThemeAnimationType,
  useThemeAnimation,
} from 'theme-switch-animation/react'

/**
 * 站点自己的主题切换按钮 = 本库受控模式 × next-themes 的活示例（§6.1 接线）。
 * 外观与顶栏其它图标按钮一致（globals.css 的 .icon-btn，hairline + 表面底）。
 *
 * ref 必须无条件挂上：库要拿按钮的 getBoundingClientRect() 算圆形扩散圆心；
 * 原生 <button> 的 ref 直接传即可（库 README 的标准用法）。
 * 水合守卫只针对图标：next-themes 的 resolvedTheme 服务端为 undefined，
 * isDark 未水合前不渲染图标，避免 SSR 与首帧不一致。
 */
export function ThemeToggle() {
  const [mounted, setMounted] = useState(false)
  const { resolvedTheme, setTheme } = useTheme()
  const { ref, toggleTheme, isDark } = useThemeAnimation<HTMLButtonElement>({
    animationType: ThemeAnimationType.CIRCLE,
    duration: 750,
    isDark: resolvedTheme === 'dark',
    onChange: (next) => setTheme(next ? 'dark' : 'light'),
  })

  useEffect(() => setMounted(true), [])

  return (
    <button
      ref={ref}
      type="button"
      className="icon-btn"
      aria-label="切换主题"
      // 按压缩放不影响动画起收点：库取 trigger getBoundingClientRect 的中心，等比缩放不改中心
      onClick={toggleTheme}
    >
      {mounted && isDark ? (
        <Moon className="size-4" />
      ) : (
        <Sun className="size-4" />
      )}
    </button>
  )
}
