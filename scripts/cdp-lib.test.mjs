import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  assertAcceptanceTarget,
  connectPage,
  navigatePage,
  waitForAcceptanceReady,
  waitForLoaderIdChange,
} from './cdp-lib.mjs'

afterEach(() => {
  vi.unstubAllGlobals()
})

function createWs({ marker = null, origin = 'http://127.0.0.1:4100', ready = true } = {}) {
  return {
    send: async (method, params = {}) => {
      if (method !== 'Runtime.evaluate') throw new Error(`unexpected method: ${method}`)
      if (params.expression.includes('fetch(')) {
        return { result: { result: { value: marker } } }
      }
      if (params.expression === 'location.origin') {
        return { result: { result: { value: origin } } }
      }
      if (params.expression.includes('document.readyState')) {
        return { result: { result: { value: ready } } }
      }
      throw new Error(`unexpected expression: ${params.expression}`)
    },
  }
}

const target = { app: 'nuxt', url: 'http://127.0.0.1:4100/', buildId: 'build-123' }

describe('acceptance target identity', () => {
  it('accepts a marker from the current build on the expected origin', async () => {
    const ws = createWs({ marker: { app: 'nuxt', buildId: 'build-123' } })
    await expect(assertAcceptanceTarget(ws, target)).resolves.toEqual({ app: 'nuxt', buildId: 'build-123' })
  })

  it('rejects a stale build id', async () => {
    const ws = createWs({ marker: { app: 'nuxt', buildId: 'old-build' } })
    await expect(assertAcceptanceTarget(ws, target)).rejects.toThrow('验收目标不匹配')
  })

  it('rejects a marker from another app', async () => {
    const ws = createWs({ marker: { app: 'vue', buildId: 'build-123' } })
    await expect(assertAcceptanceTarget(ws, target)).rejects.toThrow('验收目标不匹配')
  })

  it('rejects a page served from another origin', async () => {
    const ws = createWs({
      marker: { app: 'nuxt', buildId: 'build-123' },
      origin: 'http://127.0.0.1:4999',
    })
    await expect(assertAcceptanceTarget(ws, target)).rejects.toThrow('origin 不匹配')
  })

  it('requires the runner-provided build id', async () => {
    const ws = createWs({ marker: { app: 'nuxt', buildId: 'build-123' } })
    await expect(assertAcceptanceTarget(ws, { ...target, buildId: '' })).rejects.toThrow('ACCEPTANCE_BUILD_ID')
  })
})

describe('acceptance readiness', () => {
  it('requires both marker identity and DOM readiness', async () => {
    const ws = createWs({ marker: { app: 'nuxt', buildId: 'build-123' } })
    await expect(waitForAcceptanceReady(ws, target)).resolves.toEqual({ app: 'nuxt', buildId: 'build-123' })
  })

  it('times out instead of passing when the DOM never becomes ready', async () => {
    const ws = createWs({ marker: { app: 'nuxt', buildId: 'build-123' }, ready: false })
    await expect(
      waitForAcceptanceReady(ws, { ...target, timeoutMs: 20 }),
    ).rejects.toThrow('Timed out')
  })
})

describe('CDP navigation integrity', () => {
  it('rejects protocol errors instead of resolving them as successful commands', async () => {
    class FakeWebSocket {
      constructor() {
        Promise.resolve().then(() => this.onopen?.())
      }

      send(data) {
        const { id, method } = JSON.parse(data)
        Promise.resolve().then(() => {
          this.onmessage?.({
            data: JSON.stringify({ id, error: { code: -32601, message: `No method ${method}` } }),
          })
        })
      }

      close() {}
    }

    vi.stubGlobal('WebSocket', FakeWebSocket)
    vi.stubGlobal('fetch', async () => ({
      json: async () => [{ type: 'page', webSocketDebuggerUrl: 'ws://acceptance.invalid' }],
    }))

    const ws = await connectPage(1, { retries: 1 })
    await expect(ws.send('Page.navigate', { url: 'http://invalid' })).rejects.toThrow(
      'CDP Page.navigate failed: No method Page.navigate',
    )
    ws.close()
  })

  it('waits for a new document loaderId before allowing assertions', async () => {
    let calls = 0
    const ws = {
      send: async (method) => {
        if (method !== 'Page.getFrameTree') throw new Error(`unexpected method: ${method}`)
        calls += 1
        return { result: { frameTree: { frame: { loaderId: calls === 1 ? 'old' : 'new' } } } }
      },
    }

    await expect(
      waitForLoaderIdChange(ws, 'old', { timeoutMs: 100, intervalMs: 1 }),
    ).resolves.toBe('new')
  })

  it('fails closed when navigation leaves the old document in place', async () => {
    const ws = {
      send: async (method) => {
        if (method === 'Page.getFrameTree') {
          return { result: { frameTree: { frame: { loaderId: 'old' } } } }
        }
        if (method === 'Page.navigate') return { result: { errorText: 'net::ERR_FAILED' } }
        throw new Error(`unexpected method: ${method}`)
      },
    }

    await expect(navigatePage(ws, 'http://invalid')).rejects.toThrow('net::ERR_FAILED')
    await expect(
      waitForLoaderIdChange(ws, 'old', { timeoutMs: 20, intervalMs: 1 }),
    ).rejects.toThrow('Timed out')
  })
})
