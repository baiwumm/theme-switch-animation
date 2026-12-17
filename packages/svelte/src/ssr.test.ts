import { render } from 'svelte/server'
import { get } from 'svelte/store'
import { describe, expect, it } from 'vitest'

import { createThemeAnimation } from './index'
import ThemeButton from './__tests__/ThemeButton.svelte'

describe('SSR 安全（node 环境，无 document / localStorage）', () => {
  it('svelte/server render 不触碰浏览器 API，正常输出按钮标记', () => {
    const { body } = render(ThemeButton)

    expect(body).toContain('<button')
    expect(body).toContain('☀️')
    expect(typeof document).toBe('undefined')
  })

  it('createThemeAnimation 在服务端可安全调用（onMount 为 no-op）', () => {
    const res = createThemeAnimation()

    expect(get(res.isDark)).toBe(false)
    expect(typeof res.toggleTheme).toBe('function')
  })
})
