/* global window, localStorage */
/**
 * 跨标签页同步真实浏览器验收（审计 P0-03）。
 *
 * 与 jsdom 合成事件的差别：这里开**同一浏览器上下文里的两个独立 Page（两个 tab）**，共享同一 origin
 * 的 localStorage。在页面 A 点击切换或写存储后，由浏览器原生向 B 派发 storage 事件；脚本**绝不**在 B 页
 * 手工 add/remove class、不代写 B 的状态，只断言 B 自己完成 class、按钮文案与存储视图的一致。
 *
 * 策略核对：
 * - 合法 newValue（'dark' / 'light'）→ B 的 class 与按钮文案同步；
 * - removeItem / clear() / 非法值（'blue'）→ B 保持当前主题不变；
 * - 无跨标签回环：一次切换后稳定 300ms，B 收到的 storage 事件数与 class 变更次数都有界、不持续自触发。
 *
 * 运行：PW_DIR=<playwright 安装根> node scripts/verify-cross-tab.mjs [--engine=chromium] [--channel=chrome]
 * 证据输出：scripts/.verify-evidence/cross-tab-<label>.json
 */
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const ROOT = resolve(HERE, '..')
const PW_DIR = process.env.PW_DIR ?? join(tmpdir(), 'pw-webkit')
const OUT_DIR = join(ROOT, 'scripts', '.verify-evidence')
const PORT = Number(process.env.VERIFY_CROSS_TAB_PORT ?? 3214)
const MIME = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css' }

const args = {}
for (const raw of process.argv.slice(2)) {
  const m = /^--([^=]+)(?:=(.*))?$/.exec(raw)
  if (m) args[m[1]] = m[2] ?? true
}
const ENGINE = String(args.engine ?? 'chromium')
const CHANNEL = args.channel ? String(args.channel) : null
const LABEL = CHANNEL ? `${ENGINE}-${CHANNEL}` : ENGINE

const HTML = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8" /><title>cross-tab probe</title></head>
<body style="margin:0;background:#fff;color:#000">
<button id="toggle" type="button">☀️</button>
<script type="module">
  import {
    THEME_STORAGE_KEY,
    applyThemeClass,
    hasThemeClass,
    observeThemeClass,
    writeStoredTheme,
  } from '/dist/index.mjs'
  const button = document.getElementById('toggle')
  const stop = observeThemeClass(document, 'dark', (dark) => {
    button.textContent = dark ? '🌙' : '☀️'
    button.dataset.dark = String(dark)
  })
  button.addEventListener('click', () => {
    const next = !hasThemeClass(document, 'dark')
    applyThemeClass(document, next, 'dark')
    writeStoredTheme(document, next)
  })
  window.__metrics = { storageEvents: 0, classMutations: 0 }
  window.addEventListener('storage', () => { window.__metrics.storageEvents++ })
  new MutationObserver((list) => {
    for (const m of list) if (m.attributeName === 'class') window.__metrics.classMutations++
  }).observe(document.documentElement, { attributes: true })
  window.__state = () => ({
    darkClass: hasThemeClass(document, 'dark'),
    text: button.textContent,
    stored: localStorage.getItem(THEME_STORAGE_KEY),
  })
  window.__metricsReset = () => { window.__metrics = { storageEvents: 0, classMutations: 0 } }
  window.__stop = stop
  window.__ready = true
</script>
</body>
</html>`

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
    if (url.pathname === '/favicon.ico') return res.writeHead(204).end()
    if (url.pathname === '/' || url.pathname.endsWith('.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      return res.end(HTML)
    }
    const safe = url.pathname.replace(/^\/+/, '')
    if (!safe.startsWith('dist/')) return res.writeHead(403).end('forbidden')
    const body = await readFile(join(ROOT, safe))
    res.writeHead(200, { 'content-type': MIME[extname(safe)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end('not found')
  }
})
await new Promise((ok) => server.listen(PORT, '127.0.0.1', ok))

const pw = await import(pathToFileURL(join(PW_DIR, 'node_modules', 'playwright', 'index.mjs')).href)
const browser = await pw[ENGINE].launch({ headless: true, ...(CHANNEL ? { channel: CHANNEL } : {}) })
const steps = []
const errors = []
let failed = false

const check = (name, cond, detail) => {
  steps.push({ name, pass: !!cond, detail })
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}  ${JSON.stringify(detail)}`)
  if (!cond) failed = true
}

try {
  const context = await browser.newContext()
  const pageA = await context.newPage()
  const pageB = await context.newPage()
  for (const [tag, page] of [['A', pageA], ['B', pageB]]) {
    page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e}`))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console.error: ${m.text()}`) })
    await page.goto(`http://127.0.0.1:${PORT}/cross-tab.html`)
    await page.waitForFunction('window.__ready === true')
  }
  await pageA.evaluate(() => localStorage.clear())
  // 两个页面都从 light 起步（测试不写 class，用库自己的挂载同步路径之外：先通过 B 的事件自然同步或 reload）
  await pageA.evaluate(() => { localStorage.setItem('theme-switch-animation', 'light') })
  await pageB.waitForFunction("window.__state().stored === 'light'")
  // A 写 'light' 时 B 只收到一次 storage；清一次 metric 计数
  await pageB.evaluate(() => window.__metricsReset())

  // 1. A 点击切换 dark → B 自动进入 dark（测试不碰 B 的 class）
  await pageA.click('#toggle')
  await pageB.waitForFunction("window.__state().darkClass === true", null, { timeout: 3000 }).catch(() => {})
  await new Promise((r) => setTimeout(r, 300))
  const a1 = await pageA.evaluate('window.__state()')
  const b1 = await pageB.evaluate('({ ...window.__state(), metrics: window.__metrics })')
  check(
    'A 点击切到 dark：B 的 html class / 按钮文案自动同步',
    a1.darkClass && b1.darkClass && b1.text === '🌙' && a1.stored === 'dark',
    { a: a1, b: b1 },
  )
  check(
    'A→B 同步无回环：B 的 storage 事件数为 1、class 变更数为 1（稳定 300ms 后不再自触发）',
    b1.metrics.storageEvents === 1 && b1.metrics.classMutations === 1,
    b1.metrics,
  )

  // 2. B 点击切回 light → A 自动回到 light
  await pageB.evaluate(() => window.__metricsReset())
  await pageA.evaluate(() => window.__metricsReset())
  await pageB.click('#toggle')
  await pageA.waitForFunction("window.__state().darkClass === false", null, { timeout: 3000 }).catch(() => {})
  await new Promise((r) => setTimeout(r, 300))
  const a2 = await pageA.evaluate('({ ...window.__state(), metrics: window.__metrics })')
  const b2 = await pageB.evaluate('({ ...window.__state(), metrics: window.__metrics })')
  check(
    'B 点击切回 light：A 的 html class / 按钮文案自动同步且无回环',
    !a2.darkClass && a2.text === '☀️' && !b2.darkClass && b2.text === '☀️' && a2.metrics.storageEvents === 1 && a2.metrics.classMutations === 1,
    { a: a2, b: b2 },
  )

  // 3. 策略核对：先让两页都处于 dark（A 点击）
  await pageA.click('#toggle')
  await pageB.waitForFunction("window.__state().darkClass === true", null, { timeout: 3000 }).catch(() => {})
  // removeItem → B 保持 dark
  await pageA.evaluate(() => localStorage.removeItem('theme-switch-animation'))
  await new Promise((r) => setTimeout(r, 300))
  const bRemove = await pageB.evaluate('window.__state()')
  check('removeItem（newValue=null）：B 保持当前 dark 主题不变、不崩', bRemove.darkClass && bRemove.text === '🌙', bRemove)

  // 非法值 → B 保持 dark
  await pageA.evaluate(() => localStorage.setItem('theme-switch-animation', 'blue'))
  await new Promise((r) => setTimeout(r, 300))
  const bInvalid = await pageB.evaluate('window.__state()')
  check("非法值 'blue'：B 忽略并保持当前 dark 主题", bInvalid.darkClass && bInvalid.text === '🌙', bInvalid)

  // clear() → B 保持 dark
  await pageA.evaluate(() => localStorage.clear())
  await new Promise((r) => setTimeout(r, 300))
  const bClear = await pageB.evaluate('window.__state()')
  check('clear()（key=null）：B 保持当前 dark 主题不变', bClear.darkClass && bClear.text === '🌙', bClear)

  // 恢复合法值写入后同步恢复：A 写 'light'（A 自己也直接应用一遍 class 模拟用户切换，走点击更真实：当前 A 为 dark，点击 A 按钮 → A 写 light 并同步 B）
  await pageA.click('#toggle')
  await pageB.waitForFunction("window.__state().darkClass === false", null, { timeout: 3000 }).catch(() => {})
  const aEnd = await pageA.evaluate('window.__state()')
  const bEnd = await pageB.evaluate('window.__state()')
  check('存储恢复合法值后：跨标签同步继续正常（双向一致）', !aEnd.darkClass && !bEnd.darkClass && aEnd.text === '☀️' && bEnd.text === '☀️', { a: aEnd, b: bEnd })

  check('全程无 console.error / pageerror', errors.length === 0, errors)
} finally {
  await browser.close()
  server.close()
}

await mkdir(OUT_DIR, { recursive: true })
const file = join(OUT_DIR, `cross-tab-${LABEL}.json`)
await writeFile(file, JSON.stringify({ label: LABEL, generatedAt: new Date().toISOString(), pass: !failed, steps, errors }, null, 2))
console.log(`证据文件: ${file}`)
if (failed) process.exit(1)
