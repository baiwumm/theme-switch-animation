/**
 * CDP 连接与轻量命令/事件封装（供验收脚本共用）。
 * 前置：无头 Chromium 以 `--remote-debugging-port=19222` 启动。
 * 注意：Windows 上部分端口落在 Hyper-V/WinNAT 保留区间会导致 bind 失败（如 9223），
 * 19222 已实测可用；可用 `netsh interface ipv4 show excludedportrange protocol=tcp` 查询。
 */
export const CDP_PORT = Number(process.env.ACCEPTANCE_CDP_PORT ?? 19222)
export const PAGE_URL = process.env.ACCEPTANCE_URL ?? 'http://127.0.0.1:5222/'
export const CDP_COMMAND_TIMEOUT_MS = 30_000

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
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
          entry.resolve(msg)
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
