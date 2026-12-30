/**
 * 验收 §9-7 自动化实测：受控模式同步协议超时频率。
 * 用 CDP 驱动无头 Chromium（Chrome / Edge 均可），按 DevTools 档位对 Next playground
 * 做受控模式点击压测，统计每次点击后 html class 翻转耗时；>300ms 即视为 §5.4 协议超时兜底触发。
 *
 * 推荐直接运行 `pnpm test:acceptance`：入口会构建 playground、分配动态端口并启动 Chrome。
 * 手动调试时才需要自行准备 Next 产物服务与无头浏览器，并注入 ACCEPTANCE_CDP_PORT /
 * ACCEPTANCE_NEXT_URL / ACCEPTANCE_BUILD_ID（marker 身份校验不可绕过）。
 */
import { connectPage, navigatePage, sleep, waitForAcceptanceReady } from './cdp-lib.mjs'

const CDP_PORT = Number(process.env.ACCEPTANCE_CDP_PORT ?? 19222)
const PAGE_URL = process.env.ACCEPTANCE_NEXT_URL ?? process.env.ACCEPTANCE_URL ?? 'http://127.0.0.1:5222/'
const CLICKS_PER_PROFILE = 25
const CLICK_INTERVAL_MS = 400
const TIMEOUT_MS = 300
const ASSERT_ENABLED = !process.argv.includes('--no-assert') && !process.argv.includes('--assert=false')
const MAX_TIMEOUT_RATE = Number(process.env.ACCEPTANCE_MAX_TIMEOUT_RATE ?? 0.2)
const MAX_P95_MS = Number(process.env.ACCEPTANCE_MAX_P95_MS ?? TIMEOUT_MS)

const profiles = [
  { name: 'baseline（无节流）', cpu: 1, net: null },
  { name: 'CPU 4x', cpu: 4, net: null },
  { name: 'CPU 6x', cpu: 6, net: null },
  { name: 'CPU 6x + Slow 3G', cpu: 6, net: { latency: 2000, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 } },
]

async function run(ws) {
  const { send } = ws
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await navigatePage(ws, PAGE_URL)
  await waitForAcceptanceReady(ws, { app: 'next', url: PAGE_URL })

  const buttonCount = await send('Runtime.evaluate', {
    expression: `document.querySelectorAll('.switch-button[data-theme-state]').length`,
    returnByValue: true,
  })
  const readyButtons = buttonCount.result?.result?.value
  if (!Number.isInteger(readyButtons) || readyButtons < 1) {
    throw new Error(`Next playground 应有至少 1 个就绪按钮，实际 ${readyButtons}`)
  }

  // 安装观测：记录 html class 翻转时刻
  await send('Runtime.evaluate', {
    expression: `(() => {
      window.__log = []
      window.__mo = new MutationObserver((muts) => {
        if (muts.some((m) => m.attributeName === 'class')) window.__log.push({ t: performance.now(), ev: 'flip' })
      })
      window.__mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
      return document.querySelectorAll('.switch-button').length
    })()`,
    returnByValue: true,
  })

  const results = []
  for (const profile of profiles) {
    await send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
    if (profile.net) await send('Network.emulateNetworkConditions', { offline: false, ...profile.net })
    else await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    await sleep(500)

    // 清空日志，逐次点击（全部就绪按钮轮询 CLICKS_PER_PROFILE 次）
    await send('Runtime.evaluate', { expression: 'window.__log = []', returnByValue: true })
    for (let i = 0; i < CLICKS_PER_PROFILE; i++) {
      await send('Runtime.evaluate', {
        expression: `(() => {
          const b = document.querySelectorAll('.switch-button[data-theme-state]')[${i % readyButtons}]
          window.__log.push({ t: performance.now(), ev: 'click' })
          b.click()
        })()`,
        returnByValue: true,
      })
      await sleep(CLICK_INTERVAL_MS)
    }
    await sleep(1500)

    const { result } = await send('Runtime.evaluate', { expression: 'window.__log', returnByValue: true })
    const log = result.result.value
    let timeouts = 0
    const deltas = []
    let pendingClick = null
    for (const entry of log) {
      if (entry.ev === 'click') pendingClick = entry.t
      else if (entry.ev === 'flip' && pendingClick !== null) {
        const delta = entry.t - pendingClick
        deltas.push(delta)
        if (delta > TIMEOUT_MS) timeouts++
        pendingClick = null
      }
    }
    deltas.sort((a, b) => a - b)
    const max = deltas.at(-1) ?? 0
    const p95 = deltas[Math.floor(deltas.length * 0.95)] ?? 0
    results.push({ name: profile.name, samples: deltas.length, timeouts, max: Math.round(max), p95: Math.round(p95) })
    console.log(`${profile.name}: 样本 ${deltas.length}，超时(>300ms) ${timeouts} 次，p95 ${Math.round(p95)}ms，max ${Math.round(max)}ms`)
  }

  console.log(JSON.stringify(results))

  const maxTimeoutRate = Number.isFinite(MAX_TIMEOUT_RATE) ? MAX_TIMEOUT_RATE : 0.2
  const maxP95 = Number.isFinite(MAX_P95_MS) ? MAX_P95_MS : TIMEOUT_MS
  const failures = results.filter((result) =>
    result.samples === 0
    || result.timeouts / result.samples > maxTimeoutRate
    || result.p95 > maxP95,
  )
  console.log(`断言${ASSERT_ENABLED ? '开启' : '关闭'}：超时率 <= ${(maxTimeoutRate * 100).toFixed(0)}%，p95 <= ${maxP95}ms`)
  if (ASSERT_ENABLED && failures.length) {
    console.error(`FAIL: ${failures.map((result) => result.name).join('；')} 超过断言阈值`)
    process.exitCode = 1
  }
}

async function restoreEmulation(send) {
  await send('Emulation.setCPUThrottlingRate', { rate: 1 }, { timeoutMs: 5000 }).catch(() => {})
  await send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  }, { timeoutMs: 5000 }).catch(() => {})
  await send('Runtime.evaluate', { expression: 'window.__mo?.disconnect()' }, { timeoutMs: 5000 }).catch(() => {})
}

async function main() {
  const ws = await connectPage(CDP_PORT)
  try {
    await run(ws)
  } finally {
    await restoreEmulation(ws.send)
    ws.close()
  }
}

main().catch((e) => {
  console.error('FAILED:', e.message)
  process.exit(1)
})
