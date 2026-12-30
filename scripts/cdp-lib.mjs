/**
 * CDP 连接与轻量命令/事件封装（供验收脚本共用）。
 * 前置：无头 Chromium 以 `--remote-debugging-port` 启动；一键验收会动态分配端口并通过
 * `ACCEPTANCE_CDP_PORT` 注入，手动调试仍默认 19222。
 * 注意：Windows 上部分端口落在 Hyper-V/WinNAT 保留区间会导致 bind 失败（如 9223），
 * 19222 已实测可用；可用 `netsh interface ipv4 show excludedportrange protocol=tcp` 查询。
 */
export const CDP_PORT = Number(process.env.ACCEPTANCE_CDP_PORT ?? 19222)
export const PAGE_URL = process.env.ACCEPTANCE_NEXT_URL ?? process.env.ACCEPTANCE_URL ?? 'http://127.0.0.1:5222/'
export const CDP_COMMAND_TIMEOUT_MS = 30_000
export const ACCEPTANCE_MARKER_PATH = '/__acceptance_marker__.json'

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

/** 轮询页面内布尔表达式，替代“导航后固定睡 N 秒”的脆弱 readiness 判据。 */
export async function waitForRuntimeValue(
  ws,
  expression,
  { timeoutMs = 15_000, intervalMs = 100, description = 'page condition' } = {},
) {
  const deadline = Date.now() + timeoutMs
  let lastValue
  while (Date.now() < deadline) {
    const response = await ws.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (response.result?.exceptionDetails) {
      throw new Error(`Runtime.evaluate failed while waiting for ${description}: ${response.result.exceptionDetails.text}`)
    }
    lastValue = response.result?.result?.value
    if (lastValue) return lastValue
    await sleep(intervalMs)
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${description}; last value=${JSON.stringify(lastValue)}`)
}

/**
 * 验证当前页面确实由本次验收运行构建/启动，而不是固定端口上的旧服务或静态假页面。
 * marker 由 run-cdp-acceptance.mjs 在构建前写入 playground public 目录，buildId 每轮随机。
 */
export async function assertAcceptanceTarget(
  ws,
  { app, url, buildId = process.env.ACCEPTANCE_BUILD_ID, timeoutMs = 15_000 },
) {
  if (!buildId) {
    throw new Error('缺少 ACCEPTANCE_BUILD_ID；请通过 `pnpm test:acceptance` 运行验收，不要直接启动单支脚本')
  }
  const expectedOrigin = new URL(url).origin
  const marker = await waitForRuntimeValue(
    ws,
    `(async () => {
      try {
        const response = await fetch(${JSON.stringify(ACCEPTANCE_MARKER_PATH)}, { cache: 'no-store' })
        if (!response.ok) return null
        return await response.json()
      } catch {
        return null
      }
    })()`,
    { timeoutMs, description: `${app} acceptance marker` },
  )
  if (marker?.app !== app || marker?.buildId !== buildId) {
    throw new Error(
      `验收目标不匹配：期望 app=${app} buildId=${buildId}，实际 ${JSON.stringify(marker)}（${url}）`,
    )
  }
  const origin = await ws.send('Runtime.evaluate', { expression: 'location.origin', returnByValue: true })
  if (origin.result?.result?.value !== expectedOrigin) {
    throw new Error(`验收目标 origin 不匹配：期望 ${expectedOrigin}，实际 ${origin.result?.result?.value}`)
  }
  return marker
}

/** marker 身份 + DOM 就绪双重 readiness；任何一项不满足都不能开始交互断言。 */
export async function waitForAcceptanceReady(
  ws,
  { app, url, selector = '.switch-button[data-theme-state]', buildId, timeoutMs = 15_000 },
) {
  const marker = await assertAcceptanceTarget(ws, { app, url, buildId, timeoutMs })
  await waitForRuntimeValue(
    ws,
    `document.readyState === 'complete' && !!document.querySelector(${JSON.stringify(selector)})`,
    { timeoutMs, description: `${app} DOM readiness (${selector})` },
  )
  return marker
}

/** 读取当前主 frame 的 loaderId；同文档导航不会变化，跨文档导航/刷新一定会变化。 */
export async function getFrameLoaderId(ws) {
  const response = await ws.send('Page.getFrameTree')
  const loaderId = response.result?.frameTree?.frame?.loaderId
  if (!loaderId) throw new Error('CDP Page.getFrameTree returned no frame loaderId')
  return loaderId
}

/** 等待新 document 接管 frame，避免导航/刷新后立刻读到旧 document 的状态。 */
export async function waitForLoaderIdChange(
  ws,
  previousLoaderId,
  { timeoutMs = 15_000, intervalMs = 100, description = 'navigation' } = {},
) {
  const deadline = Date.now() + timeoutMs
  let loaderId
  while (Date.now() < deadline) {
    loaderId = await getFrameLoaderId(ws)
    if (loaderId && loaderId !== previousLoaderId) return loaderId
    await sleep(intervalMs)
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${description}; loaderId=${loaderId}`)
}

/** 跨文档导航必须等待 loaderId 变化；失败时抛出，不能继续检查旧页面。 */
export async function navigatePage(ws, url, options = {}) {
  const previousLoaderId = await getFrameLoaderId(ws)
  const response = await ws.send('Page.navigate', { url })
  if (response.result?.errorText) {
    throw new Error(`CDP Page.navigate failed for ${url}: ${response.result.errorText}`)
  }
  await waitForLoaderIdChange(ws, previousLoaderId, options)
}

/** 刷新同样等待新 document，防止 hydration 错误断言读取上一份 window.__errs。 */
export async function reloadPage(ws, options = {}) {
  const previousLoaderId = await getFrameLoaderId(ws)
  await ws.send('Page.reload', { ignoreCache: true })
  await waitForLoaderIdChange(ws, previousLoaderId, options)
}

export async function connectPage(
  cdpPort = CDP_PORT,
  { retries = 30, retryDelayMs = 500 } = {},
) {
  const maxRetries = Math.max(1, retries)
  let lastError

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json()
      const page = targets.find((t) => t.type === 'page')
      if (!page) throw new Error('no page target')

      const ws = new WebSocket(page.webSocketDebuggerUrl)
      await new Promise((resolve, reject) => {
        ws.onopen = resolve
        ws.onerror = reject
      })

      let id = 0
      let closed = false
      const pending = new Map()
      const listeners = []
      const errorMessage = (error) => error instanceof Error ? error.message : String(error)

      const rejectPending = (error) => {
        for (const entry of pending.values()) {
          clearTimeout(entry.timer)
          entry.reject(new Error(`CDP ${entry.method} failed: ${errorMessage(error)}`))
        }
        pending.clear()
      }

      ws.onerror = (error) => {
        closed = true
        rejectPending(error)
      }
      ws.onclose = (event) => {
        closed = true
        rejectPending(new Error(`connection closed (${event.code}: ${event.reason || 'no reason'})`))
      }
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data)
        if (msg.id && pending.has(msg.id)) {
          const entry = pending.get(msg.id)
          pending.delete(msg.id)
          if (msg.error) {
            entry.reject(new Error(`CDP ${entry.method} failed: ${msg.error.message ?? JSON.stringify(msg.error)}`))
          } else {
            entry.resolve(msg)
          }
          return
        }
        if (msg.method) {
          for (const fn of listeners) fn(msg)
        }
      }

      const send = (method, params = {}, options = {}) =>
        new Promise((resolve, reject) => {
          if (closed) {
            reject(new Error(`CDP ${method} failed: connection is closed`))
            return
          }
          const mid = ++id
          const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
            ? options.timeoutMs
            : CDP_COMMAND_TIMEOUT_MS
          const timer = setTimeout(() => {
            pending.delete(mid)
            reject(new Error(`CDP ${method} timed out after ${timeoutMs}ms`))
          }, timeoutMs)
          pending.set(mid, {
            method,
            timer,
            resolve: (msg) => {
              clearTimeout(timer)
              resolve(msg)
            },
            reject: (error) => {
              clearTimeout(timer)
              reject(error)
            },
          })
          try {
            ws.send(JSON.stringify({ id: mid, method, params }))
          } catch (error) {
            pending.delete(mid)
            clearTimeout(timer)
            reject(new Error(`CDP ${method} send failed: ${errorMessage(error)}`))
          }
        })

      return { send, onEvent: (fn) => listeners.push(fn), close: () => ws.close() }
    } catch (error) {
      lastError = error
      if (attempt < maxRetries) await sleep(retryDelayMs)
    }
  }

  throw new Error(`CDP connect failed after ${maxRetries} attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}
