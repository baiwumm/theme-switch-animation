/* global window */
/**
 * reverse 终帧覆盖像素取证（2026-12-30 审计 M2）。
 *
 * 背景：单测曾把若干“理论上应闭合”的 mask 字符串锁成基线，但真实浏览器在
 * view-transition 伪元素上仍留下旧主题像素。这里暂停 mask 动画并 seek 到 duration，
 * 逐像素要求 t=0 整屏 minAlpha === 0、t=1 与结算后整屏 minAlpha === 1；任何单像素偏差都失败。
 *
 * 运行：PW_DIR=<playwright 安装根> pnpm verify:reverse-terminal -- --engine=chromium [--channel=chrome|msedge]
 * 证据：scripts/.verify-evidence/reverse-terminal-<label>.json
 */
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { judgeReverseTerminalCoverage } from './lib/evidence-judge.mjs'
import { analyzeTerminalFrame, buildReverseTerminalCases } from './lib/reverse-terminal-scenario.mjs'
import { decodePng } from './jitter-lab/png.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const ROOT = resolve(HERE, '..')
const PW_DIR = process.env.PW_DIR ?? join(tmpdir(), 'pw-webkit')
const OUT_DIR = join(ROOT, 'scripts', '.verify-evidence')
const PORT = Number(process.env.VERIFY_REVERSE_TERMINAL_PORT ?? 3214)
const MIME = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8' }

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
<head>
<meta charset="utf-8" />
<title>reverse terminal coverage probe</title>
<style>
  html { background: #ffffff; }
  html.dark { background: #16181d; }
  html, body { margin: 0; height: 100%; overflow: hidden; }
  body { background: inherit; }
  html.forensics, html.forensics body { background: #ffffff; }
  html.forensics.dark, html.forensics.dark body { background: #000000; }
</style>
</head>
<body>
<script type="module">
  import { runThemeTransition } from '/dist/index.mjs'
  const html = document.documentElement
  html.classList.add('forensics')
  const api = {
    animations() {
      return document.getAnimations({ subtree: true }).filter((a) => /^(theme-switch-|ts-radius-)/.test(a.animationName ?? ''))
    },
    async waitForAnimation(timeout = 5000) {
      const start = performance.now()
      while (!api.animations().length && performance.now() - start < timeout) {
        await new Promise((r) => requestAnimationFrame(r))
      }
      return api.animations().length
    },
    async run({ fromDark, animationType, reverse, x, y, duration = 600 }) {
      html.classList.toggle('dark', fromDark)
      html.classList.add('forensics')
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const result = runThemeTransition({
        domUpdate: () => {
          html.classList.toggle('dark', !fromDark)
        },
        options: { animationType, duration, easing: 'linear', reverse },
        trigger: { getBoundingClientRect: () => ({ left: x, top: y, width: 0, height: 0 }) },
        nextIsDark: !fromDark,
      })
      window.__reverseOutcome = 'pending'
      result.finished.then(() => { window.__reverseOutcome = 'ok' }, (e) => { window.__reverseOutcome = 'err:' + (e && e.name) })
      const count = await api.waitForAnimation()
      if (count) {
        for (const a of api.animations()) a.pause()
      }
      return { animated: result.animated, count }
    },
    seek(ms) {
      for (const a of api.animations()) a.currentTime = ms
      const cs = getComputedStyle(html, '::view-transition-new(root)')
      return { maskImage: cs.maskImage, maskSize: cs.maskSize, maskPosition: cs.maskPosition }
    },
    finish() {
      for (const a of api.animations()) a.finish()
    },
  }
  window.__reverseTerminal = api
  window.__reverseTerminalReady = true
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
    const filePath = resolve(ROOT, safe)
    const distRoot = resolve(ROOT, 'dist') + sep
    if (!filePath.startsWith(distRoot)) return res.writeHead(403).end('forbidden')
    const body = await readFile(filePath)
    res.writeHead(200, { 'content-type': MIME[extname(safe)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end('not found')
  }
})
await new Promise((ok) => server.listen(PORT, '127.0.0.1', ok))

await mkdir(OUT_DIR, { recursive: true })
const results = []
const failures = []
let browser

try {
  const pw = await import(pathToFileURL(join(PW_DIR, 'node_modules', 'playwright', 'index.mjs')).href)
  browser = await pw[ENGINE].launch({ headless: true, ...(CHANNEL ? { channel: CHANNEL } : {}) })
  for (const c of buildReverseTerminalCases()) {
    const context = await browser.newContext({
      viewport: { width: c.width, height: c.height },
      deviceScaleFactor: 1,
    })
    const page = await context.newPage()
    const pageErrors = []
    page.on('pageerror', (e) => pageErrors.push(String(e)))
    await page.goto(`http://127.0.0.1:${PORT}/reverse-terminal.html`)
    await page.waitForFunction('window.__reverseTerminalReady === true', null, { timeout: 20000 })

    const started = await page.evaluate((opts) => window.__reverseTerminal.run(opts), c)
    const duration = 600
    let startFrame = null
    let endFrame = null
    let settled = null
    let startMaskState = null
    let endMaskState = null
    if (started.count > 0) {
      startMaskState = await page.evaluate((ms) => window.__reverseTerminal.seek(ms), 0)
      await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')
      startFrame = await page.screenshot({ type: 'png' })
      endMaskState = await page.evaluate((ms) => window.__reverseTerminal.seek(ms), duration)
      await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')
      endFrame = await page.screenshot({ type: 'png' })
      await page.evaluate('window.__reverseTerminal.finish()')
    }
    await page.waitForFunction("window.__reverseOutcome !== 'pending'", null, { timeout: 20000 }).catch(() => {})
    const outcome = await page.evaluate('window.__reverseOutcome')
    settled = await page.screenshot({ type: 'png' })

    const startStats = startFrame ? analyzeTerminalFrame(decodePng(startFrame), c.fromDark) : null
    const endStats = endFrame ? analyzeTerminalFrame(decodePng(endFrame), c.fromDark) : null
    const settledStats = analyzeTerminalFrame(decodePng(settled), c.fromDark)
    const verdict = judgeReverseTerminalCoverage({ animated: started.animated, startStats, endStats, settledStats, outcome, pageErrors })
    const pass = verdict.pass
    results.push({
      case: c.name,
      params: c,
      maskAnimations: started.count,
      outcome,
      startMaskState,
      endMaskState,
      t0: startStats,
      t1: endStats,
      settled: settledStats,
      pageErrors,
      reasons: verdict.reasons,
      pass,
    })

    const status = pass ? 'PASS' : 'FAIL'
    console.log(
      `[${status}] ${c.name}  t=0 minAlpha=${startStats ? startStats.minAlpha.toFixed(6) : 'n/a'}  t=1 minAlpha=${endStats ? endStats.minAlpha.toFixed(6) : 'n/a'}  最坏像素=${JSON.stringify(endStats?.worstPixel)}  结算后 minAlpha=${settledStats.minAlpha.toFixed(6)}  outcome=${outcome}`,
    )
    if (!pass) {
      failures.push(`${c.name}：${verdict.reasons.join('；')}`)
    }
    await context.close()
  }
} finally {
  try {
    await browser?.close()
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())))
  }
}

const evidence = { label: LABEL, engine: ENGINE, channel: CHANNEL, generatedAt: new Date().toISOString(), cases: results, failures }
const evidencePath = join(OUT_DIR, `reverse-terminal-${LABEL}.json`)
await writeFile(evidencePath, JSON.stringify(evidence, null, 2))
console.log(`\n证据文件: ${evidencePath}`)
if (failures.length) {
  console.error(`FAIL（${failures.length} 项）：`)
  for (const f of failures) console.error('  - ' + f)
  process.exit(1)
}
console.log(`全部 ${results.length} 个场景 t=0 minAlpha=0，t=1 与结算后 minAlpha=1（首尾帧整屏纯色）✓`)
