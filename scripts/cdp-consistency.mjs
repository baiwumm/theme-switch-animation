/**
 * 验收 §9-2 快速连点一致性检查：3 秒内连点 10 次 + 同帧 5 连击，
 * 校验 localStorage 主题 / html class / 按钮 isDark 文案三者一致。
 * 另含挂载断言：页面就绪后按钮文案应为真实状态（🌙 / ☀️），
 * 而非挂载前的中性文案（🌗，hydration 防护的占位）。
 * 启动方式同 scripts/cdp-measure.mjs，或运行 `pnpm test:acceptance`。
 */
import { CDP_PORT, PAGE_URL, connectPage, navigatePage, sleep, waitForAcceptanceReady } from './cdp-lib.mjs'

const ws = await connectPage(CDP_PORT)
const send = (method, params = {}) => ws.send(method, params)

await send('Page.enable'); await send('Runtime.enable')
await navigatePage(ws, PAGE_URL)
await waitForAcceptanceReady(ws, { app: 'next', url: PAGE_URL })

// 挂载断言：只有 mounted 后才写入 data-theme-state，避免把 emoji 文案当作状态源。
const mountedProbe = await send('Runtime.evaluate', {
  expression: `document.querySelector('.switch-button')?.dataset.themeState ?? ''`,
  returnByValue: true,
})
const mountedText = mountedProbe.result?.result?.value ?? ''
if (!['dark', 'light'].includes(mountedText)) {
  console.error(`MOUNT FAIL: 按钮仍为占位文案「${mountedText}」，React 未完成挂载`)
  ws.close()
  process.exit(1)
}
console.log(`MOUNTED ✓（按钮文案：${mountedText}）`)

// 3 秒内连点 10 次
for (let i = 0; i < 10; i++) {
  await send('Runtime.evaluate', { expression: `document.querySelectorAll('.switch-button')[${i % 5}].click()` })
  await sleep(300)
}
await sleep(2000)

const { result } = await send('Runtime.evaluate', {
  expression: `(() => {
    const stored = localStorage.getItem('theme')
    const htmlDark = document.documentElement.classList.contains('dark')
    const buttonState = document.querySelector('.switch-button')?.dataset.themeState ?? ''
    return { stored, htmlDark, buttonState }
  })()`,
  returnByValue: true,
})
const s = result.result.value
const storedDark = s.stored === 'dark'
const ok = storedDark === s.htmlDark && storedDark === (s.buttonState === 'dark')
console.log(`theme=${s.stored} htmlDark=${s.htmlDark} buttonState=${s.buttonState}`)
console.log(ok ? 'CONSISTENT ✓ (三者一致)' : 'INCONSISTENT ✗')

// 再做一轮无间隔极速连点（同一帧内 5 连击）
await send('Runtime.evaluate', {
  expression: `(() => { for (let i = 0; i < 5; i++) document.querySelectorAll('.switch-button')[i % 5].click() })()`,
})
await sleep(2000)
const r2 = await send('Runtime.evaluate', {
  expression: `(() => {
    const stored = localStorage.getItem('theme')
    const htmlDark = document.documentElement.classList.contains('dark')
    const buttonState = document.querySelector('.switch-button')?.dataset.themeState ?? ''
    return { stored, htmlDark, buttonState }
  })()`,
  returnByValue: true,
})
const t = r2.result.result.value
const ok2 = (t.stored === 'dark') === t.htmlDark && (t.stored === 'dark') === (t.buttonState === 'dark')
console.log(`极速连点后: theme=${t.stored} htmlDark=${t.htmlDark} buttonState=${t.buttonState}`)
console.log(ok2 ? 'CONSISTENT ✓ (极速连点后三者一致)' : 'INCONSISTENT ✗')
ws.close()
process.exit(ok && ok2 ? 0 : 1)
