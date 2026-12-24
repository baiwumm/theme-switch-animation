/* global window */
/**
 * CIRCLE_BLUR 末帧覆盖像素取证（审计修复 P0-01）。
 *
 * 为什么不用"公式字符串"或"转场结算后的稳定态"：几何公式证明的是它自己，不是浏览器栅格化结果；
 * 而 verify-engine 在末帧之后会用结算后的页面截图覆盖最后一张，测不到 t=1 的蒙版。
 * 这里用 getAnimations 捕获 ::view-transition-new(root) 上的蒙版动画，暂停并 seek 到
 * duration（t=1、fill: both 的末帧状态）截图，逐像素核对整屏最小 alpha。
 *
 * 判据：亮→暗时旧层纯 #fff、新层纯 #000，像素值即旧层残留比例 → alpha = 1 - px/255；
 * 暗→亮（含 reverse 收起）反之。末帧"完全覆盖"要求整屏 min alpha == 1（像素精确等于纯新色）。
 *
 * 运行：PW_DIR=<playwright 安装根> node scripts/verify-blur-coverage.mjs [--engine=chromium] [--channel=chrome] [--keep-shots]
 * 证据输出：scripts/.blur-coverage-out/<label>-evidence.json（+ 可选末帧 PNG）
 * 注意：不要与 verify-engine / verify-firefox-video 并行跑。
 */
import { createServer } from 'node:http'
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { judgeBlurCoverage } from './lib/evidence-judge.mjs'

import { decodePng } from './jitter-lab/png.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const ROOT = resolve(HERE, '..')
const PW_DIR = process.env.PW_DIR ?? join(tmpdir(), 'pw-webkit')
const OUT_DIR = join(ROOT, 'scripts', '.blur-coverage-out')
const PORT = Number(process.env.VERIFY_BLUR_PORT ?? 3213)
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
<title>CIRCLE_BLUR coverage probe</title>
<style>
  html { background: #ffffff; }
  html.dark { background: #16181d; }
  html, body { margin: 0; height: 100%; overflow: hidden; }
  body { background: inherit; }
  /* 取证纯色模式：旧层纯 #fff / 新层纯 #000，alpha 直接由像素值反推 */
  html.forensics, html.forensics body { background: #ffffff; }
  html.forensics.dark, html.forensics.dark body { background: #000000; }
</style>
</head>
<body>
<script type="module">
  import { ThemeAnimationType, runThemeTransition } from '/dist/index.mjs'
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
    async run({ fromDark, blurAmount, reverse, x, y, duration = 600 }) {
      html.classList.toggle('dark', fromDark)
      html.classList.add('forensics')
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const result = runThemeTransition({
        domUpdate: () => {
          html.classList.toggle('dark', !fromDark)
        },
        options: {
          animationType: ThemeAnimationType.CIRCLE_BLUR,
          duration,
          easing: 'linear',
          blurAmount,
          reverse,
        },
        trigger: { getBoundingClientRect: () => ({ left: x, top: y, width: 0, height: 0 }) },
        nextIsDark: !fromDark,
      })
      window.__blurOutcome = 'pending'
      result.finished.then(() => { window.__blurOutcome = 'ok' }, (e) => { window.__blurOutcome = 'err:' + (e && e.name) })
      const count = await api.waitForAnimation()
      if (count) {
        for (const a of api.animations()) a.pause()
      }
      return { animated: result.animated, count }
    },
    seek(ms) {
      for (const a of api.animations()) a.currentTime = ms
      const cs = getComputedStyle(html, '::view-transition-new(root)')
      return { maskSize: cs.maskSize, maskPosition: cs.maskPosition }
    },
    finish() {
      for (const a of api.animations()) a.finish()
    },
    css() {
      const el = document.getElementById('theme-switch-animation')
      return el ? el.textContent : ''
    },
  }
  window.__blur = api
  window.__blurReady = true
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
    const body = await (await import('node:fs/promises')).readFile(join(ROOT, safe))
    res.writeHead(200, { 'content-type': MIME[extname(safe)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end('not found')
  }
})
await new Promise((ok) => server.listen(PORT, '127.0.0.1', ok))

// 用例矩阵：常规角落 / 四角 / 偏心 / 模糊极值 / 大视口 cap 场景 × expand 与 reverse 两类终态
const CASES = [
  { name: '800x600 top-left blur=2 expand', width: 800, height: 600, x: 0, y: 0, blurAmount: 2, fromDark: false, reverse: false },
  { name: '800x600 top-right blur=2 expand', width: 800, height: 600, x: 800, y: 0, blurAmount: 2, fromDark: false, reverse: false },
  { name: '800x600 bottom-left blur=2 expand', width: 800, height: 600, x: 0, y: 600, blurAmount: 2, fromDark: false, reverse: false },
  { name: '800x600 bottom-right blur=2 expand', width: 800, height: 600, x: 800, y: 600, blurAmount: 2, fromDark: false, reverse: false },
  { name: '800x600 center blur=2 expand', width: 800, height: 600, x: 400, y: 300, blurAmount: 2, fromDark: false, reverse: false },
  { name: '1920x1080 corner (0,0) blur=2 expand', width: 1920, height: 1080, x: 0, y: 0, blurAmount: 2, fromDark: false, reverse: false },
  { name: '1920x1080 off-center (1500,900) blur=2 expand', width: 1920, height: 1080, x: 1500, y: 900, blurAmount: 2, fromDark: false, reverse: false },
  { name: '1280x800 corner blur=0.5 (min) expand', width: 1280, height: 800, x: 0, y: 0, blurAmount: 0.5, fromDark: false, reverse: false },
  { name: '1280x800 corner blur=5 (large) expand', width: 1280, height: 800, x: 0, y: 0, blurAmount: 5, fromDark: false, reverse: false },
  // blur=8 → σ=9.6 → 3σ=28.8 已吃掉名义半径的 25%，没有实心核：走 getBlurCircleEndState 的
  // "退化为无模糊纯圆"分支（σ 置 0、终尺寸按纯圆覆盖反推），验证这条降级也真的全屏不透明。
  { name: '1280x800 corner blur=8 (no solid core) expand', width: 1280, height: 800, x: 0, y: 0, blurAmount: 8, fromDark: false, reverse: false },
  { name: '1280x800 off-center blur=4 dark->light expand', width: 1280, height: 800, x: 160, y: 120, blurAmount: 4, fromDark: true, reverse: false },
  { name: '800x600 corner blur=2 reverse (dark->light 终态)', width: 800, height: 600, x: 0, y: 0, blurAmount: 2, fromDark: true, reverse: true },
  { name: '1920x1080 corner blur=3 reverse (dark->light 终态)', width: 1920, height: 1080, x: 0, y: 0, blurAmount: 3, fromDark: true, reverse: true },
  { name: '4000x3000 center blur=2 expand', width: 4000, height: 3000, x: 2000, y: 1500, blurAmount: 2, fromDark: false, reverse: false },
  { name: '4000x3000 corner (0,0) blur=2 expand', width: 4000, height: 3000, x: 0, y: 0, blurAmount: 2, fromDark: false, reverse: false },
]

await mkdir(OUT_DIR, { recursive: true })
const pw = await import(pathToFileURL(join(PW_DIR, 'node_modules', 'playwright', 'index.mjs')).href)
const browser = await pw[ENGINE].launch({ headless: true, ...(CHANNEL ? { channel: CHANNEL } : {}) })
const results = []
const failures = []

try {
  for (const c of CASES) {
    const context = await browser.newContext({
      viewport: { width: c.width, height: c.height },
      deviceScaleFactor: 1,
    })
    const page = await context.newPage()
    const pageErrors = []
    page.on('pageerror', (e) => pageErrors.push(String(e)))
    await page.goto(`http://127.0.0.1:${PORT}/blur-coverage.html`)
    await page.waitForFunction('window.__blurReady === true', null, { timeout: 20000 })

    // 旧层纯 #fff（fromDark=false 时 html 无 dark class，背景纯白）
    const started = await page.evaluate(
      (opts) =>
        window.__blur.run({
          fromDark: opts.fromDark,
          blurAmount: opts.blurAmount,
          reverse: opts.reverse,
          x: opts.x,
          y: opts.y,
        }),
      c,
    )
    const dur = 600
    let endFrame = null
    let settled = null
    let endMaskState = null
    if (started.count > 0) {
      endMaskState = await page.evaluate((ms) => window.__blur.seek(ms), dur)
      await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')
      endFrame = await page.screenshot({ type: 'png' })
      await page.evaluate('window.__blur.finish()')
    }
    await page.waitForFunction("window.__blurOutcome !== 'pending'", null, { timeout: 20000 }).catch(() => {})
    const outcome = await page.evaluate('window.__blurOutcome')
    settled = await page.screenshot({ type: 'png' })

    const analyze = (buf) => {
      const img = decodePng(buf)
      // 新层纯黑（fromDark=false → 切暗）时像素越低越接近新层；反之时像素越高越接近新层
      const toNewColor = (v) => (c.fromDark ? 255 - v : v) // 0 = 纯新色
      const pxAt = (x, y) => {
        const idx = (y * img.width + x) * img.bpp
        return toNewColor(img.rgb[idx])
      }
      let maxOld = 0
      let sumOld = 0
      for (let i = 0; i < img.width * img.height; i++) {
        const v = toNewColor(img.rgb[i * img.bpp])
        sumOld += v
        if (v > maxOld) maxOld = v
      }
      // 四角 24×24 区块 + 边中点，覆盖"最远角区域"而不只是单像素
      const region = (x0, y0) => {
        let worst = 0
        for (let dy = 0; dy < 24; dy++) {
          for (let dx = 0; dx < 24; dx++) {
            worst = Math.max(worst, pxAt(Math.min(img.width - 1, x0 + dx), Math.min(img.height - 1, y0 + dy)))
          }
        }
        return worst
      }
      const corners = {
        topLeft: pxAt(0, 0),
        topRight: pxAt(img.width - 1, 0),
        bottomLeft: pxAt(0, img.height - 1),
        bottomRight: pxAt(img.width - 1, img.height - 1),
      }
      return {
        minAlpha: (255 - maxOld) / 255,
        meanAlpha: (255 - sumOld / (img.width * img.height)) / 255,
        cornersOldResidual: corners,
        cornerBlocksWorstResidual: {
          topLeft: region(0, 0),
          topRight: region(img.width - 24, 0),
          bottomLeft: region(0, img.height - 24),
          bottomRight: region(img.width - 24, img.height - 24),
        },
      }
    }

    const endStats = endFrame ? analyze(endFrame) : null
    const settledStats = analyze(settled)
    const sizeMatch = endMaskState ? /([\d.]+)px/.exec(endMaskState.maskSize) : null
    const endSize = sizeMatch ? Number(sizeMatch[1]) : null
    // 判定口径与 `scripts/lib/evidence-judge.mjs` 单测共用：末帧必须整屏 minAlpha === 1（无残留），
    // 不认"边缘略重"或近似值；结算后再核对一次，避免动画结束瞬间的替换帧掩盖问题。
    const verdict = judgeBlurCoverage({ animated: started.animated, endStats, settledStats, outcome, pageErrors })
    const pass = verdict.pass

    const record = {
      case: c.name,
      params: c,
      endSize,
      maskAnimations: started.count,
      outcome,
      endMaskState,
      t1: endStats,
      settled: settledStats,
      pageErrors,
      reasons: verdict.reasons,
      pass,
    }
    results.push(record)
    if (endFrame && args['keep-shots']) {
      await writeFile(join(OUT_DIR, `case-${results.length}.png`), endFrame)
    }
    const status = pass ? 'PASS' : 'FAIL'
    console.log(
      `[${status}] ${c.name}  mask-size=${endSize}px  t=1 minAlpha=${endStats ? endStats.minAlpha.toFixed(6) : 'n/a'}  四角残留=${JSON.stringify(endStats?.cornersOldResidual)}  结算后 minAlpha=${settledStats.minAlpha.toFixed(6)}  outcome=${outcome}`,
    )
    if (!pass) {
      failures.push(
        `${c.name}：t=1 minAlpha=${endStats?.minAlpha ?? 'n/a'}，四角=${JSON.stringify(endStats?.cornersOldResidual)}，结算后 minAlpha=${settledStats.minAlpha}，outcome=${outcome}（${verdict.reasons.join('；')}）`,
      )
    }
    await context.close()
  }
} finally {
  await browser.close()
  server.close()
}

const evidence = { label: LABEL, engine: ENGINE, channel: CHANNEL, generatedAt: new Date().toISOString(), cases: results, failures }
const evidencePath = join(OUT_DIR, `${LABEL}-evidence.json`)
await writeFile(evidencePath, JSON.stringify(evidence, null, 2))
console.log(`\n证据文件: ${evidencePath}`)
if (failures.length) {
  console.error(`FAIL（${failures.length} 项）：`)
  for (const f of failures) console.error('  - ' + f)
  process.exit(1)
}
console.log(`全部 ${results.length} 个场景 t=1 与结算后 minAlpha 均为 1（整屏无旧层残留）✓`)
