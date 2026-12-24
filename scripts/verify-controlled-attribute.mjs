/* global window */
/**
 * 受控模式「纯 data-theme 暗→亮」真实浏览器验收（审计 P2-01）。
 *
 * jsdom 单测证明过受控协议：外部系统经 onChange 自己写主题，库只等 `waitForThemeSync` 的观察结果。
 * 但审计 §2.2 的假同步 bug 是**真实浏览器 + 真 ViewTransition** 才完整暴露的：`data-theme` 从
 * dark 改成 light 前，旧实现看 `present.length > 0` 立即判同步，转场截到旧主题。这里在 Chromium 里
 * 用 `runThemeTransition` + `waitForThemeSync` 复刻 next-themes `attribute="data-theme"` 的集成：
 * 外部系统只写 data-theme（从不挂 dark class），分别在 onChange 之后 120ms / 同步 / 永不写。
 *
 * 判定层在 `scripts/lib/controlled-attribute-scenario.mjs`（纯逻辑，单测用假 driver 回归）；
 * 本文件只负责 Playwright 接线、证据落盘与退出码。探针页里的 ViewTransition 仪器只**记录**事实
 * （skipTransition 是否被调用、原生 finished 的结局、::view-transition 伪元素动画数），不改库行为。
 *
 * 运行：PW_DIR=<playwright 安装根> node scripts/verify-controlled-attribute.mjs [--engine=chromium] [--channel=chrome]
 * 证据输出：scripts/.verify-evidence/controlled-attribute-<label>.json
 */
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { runControlledAttributeScenario } from './lib/controlled-attribute-scenario.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const ROOT = resolve(HERE, '..')
const PW_DIR = process.env.PW_DIR ?? join(tmpdir(), 'pw-webkit')
const OUT_DIR = join(ROOT, 'scripts', '.verify-evidence')
const PORT = Number(process.env.VERIFY_CONTROLLED_ATTRIBUTE_PORT ?? 3215)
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
<html lang="zh-CN" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <title>controlled attribute probe</title>
  <style>
    html { background: #ffffff; }
    html[data-theme='dark'] { background: #14161a; }
    html, body { height: 100%; margin: 0; }
  </style>
</head>
<body>
<script type="module">
  import { SKIP_TRANSITION, ThemeAnimationType, runThemeTransition, waitForThemeSync } from '/dist/index.mjs'

  const html = document.documentElement
  // 外部主题系统只认属性（next-themes 的 attribute="data-theme" 模式），从不挂 dark class。
  const applyExternalTheme = (dark) => html.setAttribute('data-theme', dark ? 'dark' : 'light')

  let current = null
  const transitionRecords = new WeakMap()
  const nativeStartViewTransition = document.startViewTransition.bind(document)
  const instrumentedProto = Boolean(window.ViewTransition && window.ViewTransition.prototype && window.ViewTransition.prototype.skipTransition)

  document.startViewTransition = (update) => {
    const vt = nativeStartViewTransition(update)
    const rec = current
    if (!rec) return vt
    transitionRecords.set(vt, rec)
    // 仪器①：原生 finished 的结局（正常完成 = ok；被 skipTransition 中止 = AbortError → skipped）。
    vt.finished.then(
      () => { rec.nativeOutcome = 'ok' },
      (error) => { rec.nativeOutcome = error && error.name === 'AbortError' ? 'skipped' : 'rejected:' + ((error && error.name) || 'Error') },
    )
    if (!instrumentedProto && typeof vt.skipTransition === 'function') {
      // 某些引擎不暴露 ViewTransition 全局构造器：退回到实例级覆盖。
      const nativeSkip = vt.skipTransition.bind(vt)
      try {
        Object.defineProperty(vt, 'skipTransition', {
          configurable: true,
          value: () => { rec.skipCalls++; nativeSkip() },
        })
      } catch (error) {
        rec.instrumentError = String(error)
      }
    }
    return vt
  }

  // 仪器②：库拿到的 ViewTransition 上 skipTransition 是否被调用。
  if (instrumentedProto) {
    const nativeSkip = window.ViewTransition.prototype.skipTransition
    window.ViewTransition.prototype.skipTransition = function () {
      const rec = transitionRecords.get(this)
      if (rec) rec.skipCalls++
      return nativeSkip.call(this)
    }
  }

  // 仪器③：转场期间真正在跑的 ::view-transition 伪元素动画峰值。
  const pseudoAnimationCount = () =>
    document.getAnimations({ subtree: true }).filter((animation) => {
      const pseudo = animation.effect && 'pseudoElement' in animation.effect ? animation.effect.pseudoElement : null
      return typeof pseudo === 'string' && pseudo.indexOf('::view-transition') === 0
    }).length

  const MODES = {
    // 外部系统在 onChange 之后的异步 tick 才写属性（React 受控 setState 的常见节奏）。
    async: (rec) => {
      rec.attrAtUpdate = html.getAttribute('data-theme')
      setTimeout(() => applyExternalTheme(false), 120)
    },
    // 外部系统在 onChange 内同步写。
    sync: (rec) => {
      rec.attrAtUpdate = html.getAttribute('data-theme')
      applyExternalTheme(false)
    },
    // 外部系统拒绝了这次切换：什么都不写。
    never: (rec) => {
      rec.attrAtUpdate = html.getAttribute('data-theme')
    },
  }

  window.__run = async (mode) => {
    const rec = {
      mode,
      synced: null,
      attrAtUpdate: null,
      attrAtSettle: null,
      elapsedMs: null,
      animated: null,
      skipCalls: 0,
      nativeOutcome: null,
      finished: null,
      maxPseudoAnimations: 0,
      finishedElapsedMs: null,
    }
    current = rec
    const startedAt = performance.now()
    const result = runThemeTransition({
      options: { animationType: ThemeAnimationType.CIRCLE, duration: 500, easing: 'linear', reverse: false },
      nextIsDark: false,
      domUpdate: () => {
        MODES[mode](rec)
        return waitForThemeSync({ doc: document, darkClassName: 'dark', nextIsDark: false }).then((synced) => {
          rec.synced = synced
          rec.attrAtSettle = html.getAttribute('data-theme')
          rec.elapsedMs = Math.round(performance.now() - startedAt)
          return synced ? undefined : SKIP_TRANSITION
        })
      },
    })
    rec.animated = result.animated

    const sampler = setInterval(() => {
      const n = pseudoAnimationCount()
      if (n > rec.maxPseudoAnimations) rec.maxPseudoAnimations = n
    }, 15)
    try {
      await result.finished
      rec.finished = 'resolved'
    } catch (error) {
      rec.finished = 'rejected:' + ((error && error.name) || 'Error')
    } finally {
      clearInterval(sampler)
      const n = pseudoAnimationCount()
      if (n > rec.maxPseudoAnimations) rec.maxPseudoAnimations = n
    }
    rec.finishedElapsedMs = Math.round(performance.now() - startedAt)
    if (rec.nativeOutcome === null) rec.nativeOutcome = 'pending'
    current = null
    return rec
  }

  window.__state = () => ({
    themeAttr: html.getAttribute('data-theme'),
    hasDarkClass: html.classList.contains('dark'),
    stored: localStorage.getItem('theme-switch-animation'),
    styleInjected: Boolean(document.getElementById('theme-switch-animation')),
  })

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
let steps = []
let failed = true
let fatal = null

try {
  const context = await browser.newContext()
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(`pageerror: ${e}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`)
  })
  const url = `http://127.0.0.1:${PORT}/controlled-attribute.html`
  const load = async () => {
    await page.goto(url, { waitUntil: 'load' })
    await page.waitForFunction('window.__ready === true', null, { timeout: 5000 })
  }
  await load()

  const driver = {
    reset: load,
    run: (mode) => page.evaluate((m) => window.__run(m), mode),
    state: () => page.evaluate('window.__state()'),
    settle: (ms) => new Promise((r) => setTimeout(r, ms)),
    errors: () => errors,
  }

  const result = await runControlledAttributeScenario(driver)
  steps = result.steps
  failed = !result.pass
} catch (error) {
  fatal = String(error?.stack ?? error)
} finally {
  await browser.close()
  server.close()
}

for (const step of steps) console.log(`[${step.pass ? 'PASS' : 'FAIL'}] ${step.name}  ${JSON.stringify(step.detail)}`)
if (fatal) console.log(`[FAIL] 脚本异常终止  ${fatal}`)

await mkdir(OUT_DIR, { recursive: true })
const file = join(OUT_DIR, `controlled-attribute-${LABEL}.json`)
await writeFile(
  file,
  JSON.stringify({ label: LABEL, engine: ENGINE, channel: CHANNEL, generatedAt: new Date().toISOString(), pass: !failed && !fatal, steps, errors, fatal }, null, 2),
)
console.log(`证据文件: ${file}`)
if (failed || fatal) process.exit(1)
