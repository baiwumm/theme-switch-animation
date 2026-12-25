import { ThemeAnimationType, useThemeAnimation } from 'theme-switch-animation/react'

export function QuickStartButton() {
  const { ref, toggleTheme, isDark } = useThemeAnimation({
    animationType: ThemeAnimationType.CIRCLE,
    duration: 750, // 默认 750ms
  })

  return (
    <button ref={ref} onClick={toggleTheme}>
      {isDark ? '🌙' : '☀️'}
    </button>
  )
}
