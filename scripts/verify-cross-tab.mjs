/* global localStorage */
/**
 * 跨标签页同步真实浏览器验收（审计 P0-03）。
 *
 * 与 jsdom 合成事件的差别：这里开**同一浏览器上下文里的两个独立 Page（两个 tab）**，共享同一 origin
 * 的 localStorage。在页面 A 点击切换或写存储后，由浏览器原生向 B 派发 storage 事件；脚本**绝不**在 B 页
 * 手工 add/remove class、不代写 B 的状态，只断言 B 自己完成 class、按钮文案与存储视图的一致。
 *
 * 判定顺序与阈值在 `scripts/lib/cross-tab-scenario.mjs`（纯逻辑，单测用假 page 库回归）；
 * 本文件只负责 Playwright 接线、证据落盘与退出码。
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

import { runCrossTabScenario } from './lib/cross-tab-scenario.mjs'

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
const errors = []
let steps
let failed

try {
  const context = await browser.newContext()
  const pages = {
    A: await context.newPage(),
    B: await context.newPage(),
  }
  for (const [tag, page] of Object.entries(pages)) {
    page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e}`))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`${tag} console.error: ${m.text()}`)
    })
    await page.goto(`http://127.0.0.1:${PORT}/cross-tab.html`)
    await page.waitForFunction('window.__ready === true')
  }

  const driver = {
    state: (tab) => pages[tab].evaluate('window.__state()'),
    metrics: (tab) => pages[tab].evaluate('window.__metrics'),
    click: (tab) => pages[tab].click('#toggle'),
    async waitFor(tab, kind) {
      const expr =
        kind === 'stored-light' ? "window.__state().stored === 'light'" : `window.__state().darkClass === ${kind === 'dark'}`
      // 超时吞掉：与既有证据脚本一致，失败由随后读到的状态判定，而不是让整个脚本抛错退出
      await pages[tab].waitForFunction(expr, null, { timeout: 3000 }).catch(() => {})
    },
    settle: (ms) => new Promise((r) => setTimeout(r, ms)),
    resetMetrics: (tab) => pages[tab].evaluate('window.__metricsReset()'),
    storage: (tab, op) =>
      pages[tab].evaluate((o) => {
        if (o.kind === 'clear') return localStorage.clear()
        if (o.kind === 'remove') return localStorage.removeItem('theme-switch-animation')
        localStorage.setItem('theme-switch-animation', o.value)
      }, op),
    errors: () => errors,
  }

  const result = await runCrossTabScenario(driver)
  steps = result.steps
  failed = !result.pass
} finally {
  await browser.close()
  server.close()
}

for (const step of steps) console.log(`[${step.pass ? 'PASS' : 'FAIL'}] ${step.name}  ${JSON.stringify(step.detail)}`)

await mkdir(OUT_DIR, { recursive: true })
const file = join(OUT_DIR, `cross-tab-${LABEL}.json`)
await writeFile(file, JSON.stringify({ label: LABEL, generatedAt: new Date().toISOString(), pass: !failed, steps, errors }, null, 2))
console.log(`证据文件: ${file}`)
if (failed) process.exit(1)
