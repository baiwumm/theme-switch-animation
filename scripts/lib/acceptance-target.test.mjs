import { createServer } from 'node:http'

import { afterEach, describe, expect, it } from 'vitest'

import {
  ACCEPTANCE_MARKER_FILENAME,
  AcceptanceMarkerMismatchError,
  findChrome,
  readAcceptanceMarker,
  waitForMarker,
} from './acceptance-target.mjs'

const servers = []

async function serve(handler) {
  const server = createServer(handler)
  servers.push(server)
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen)
    server.listen(0, '127.0.0.1', resolveListen)
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('测试服务器未返回 TCP 端口')
  return `http://127.0.0.1:${address.port}/`
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolveClose) => {
    server.close(resolveClose)
  })))
})

describe('acceptance-target（M3 防假绿基础设施）', () => {
  it('marker 必须 app 与 buildId 同时匹配', async () => {
    const expected = { app: 'next', buildId: 'current-build' }
    const baseUrl = await serve((request, response) => {
      expect(request.url).toBe(`/${ACCEPTANCE_MARKER_FILENAME}`)
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify(expected))
    })

    await expect(readAcceptanceMarker(baseUrl, expected)).resolves.toEqual(expected)
  })

  it('旧 buildId 或错 app 立即拒绝，不能靠 HTTP 200 冒充本轮产物', async () => {
    const baseUrl = await serve((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ app: 'next', buildId: 'stale-build' }))
    })

    await expect(readAcceptanceMarker(baseUrl, { app: 'next', buildId: 'current-build' }))
      .rejects.toBeInstanceOf(AcceptanceMarkerMismatchError)
    await expect(readAcceptanceMarker(baseUrl, { app: 'vue', buildId: 'stale-build' }))
      .rejects.toBeInstanceOf(AcceptanceMarkerMismatchError)
  })

  it('SPA 回退的 HTML 200 不是 marker，必须失败', async () => {
    const baseUrl = await serve((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html' })
      response.end('<!doctype html><title>stale playground</title>')
    })

    await expect(readAcceptanceMarker(baseUrl, { app: 'next', buildId: 'current-build' }))
      .rejects.toThrow()
  })

  it('waitForMarker 遇到身份不符立即失败，不等待超时', async () => {
    const baseUrl = await serve((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ app: 'next', buildId: 'stale-build' }))
    })
    const record = { closed: false, spawnError: null, output: [] }

    await expect(waitForMarker(record, baseUrl, { app: 'next', buildId: 'current-build' }, {
      timeoutMs: 5000,
      pollMs: 10,
    })).rejects.toBeInstanceOf(AcceptanceMarkerMismatchError)
  })

  it('Chrome 显式路径可执行才接受，拼错路径直接报错', () => {
    expect(findChrome({ ACCEPTANCE_CHROME_PATH: process.execPath }, process.platform))
      .toBe(process.execPath)
    expect(() => findChrome({ ACCEPTANCE_CHROME_PATH: '/definitely/missing/chrome' }, process.platform))
      .toThrow('指向不可执行的 Chrome')
  })
})
