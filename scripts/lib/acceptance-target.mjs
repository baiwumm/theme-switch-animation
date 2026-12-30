/**
 * CDP 验收的进程、动态端口与 marker 基础设施。
 *
 * 这里刻意不依赖 Playwright / Chrome 驱动包：验收入口只使用 Node 22+ 内置能力，
 * 直接驱动现有 scripts/cdp-*.mjs。进程树清理按平台分开处理，避免 Windows 下
 * pnpm.cmd / next / vite 的子进程成为残留服务。
 */
import { execFile, spawn } from 'node:child_process'
import { accessSync, constants, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { delimiter, isAbsolute, join, resolve } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const OUTPUT_TAIL_LINES = 80

export const ACCEPTANCE_MARKER_FILENAME = '__acceptance_marker__.json'

export function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms))
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

function isExecutableFile(file) {
  try {
    if (!statSync(file).isFile()) return false
    accessSync(file, constants.X_OK)
    return true
  } catch {
    return false
  }
}

function resolveCommand(command, env, platform) {
  const value = command.trim().replace(/^"(.*)"$/, '$1')
  if (!value) return null

  // 显式路径只检查该文件；裸命令名才搜索 PATH，避免把用户拼写错误的路径静默降级。
  if (isAbsolute(value) || value.includes('/') || value.includes('\\')) {
    const file = resolve(value)
    return isExecutableFile(file) ? file : null
  }

  const names = platform === 'win32' && !/\.[a-z0-9]+$/i.test(value)
    ? [`${value}.exe`, `${value}.cmd`, `${value}.bat`, value]
    : [value]
  const pathDirs = (env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean)

  for (const dir of pathDirs) {
    for (const name of names) {
      const file = join(dir, name)
      if (isExecutableFile(file)) return file
    }
  }
  return null
}

/** 返回本机 Chrome / Chromium 的可执行文件；用户显式配置无效时直接报错。 */
export function findChrome(env = process.env, platform = process.platform) {
  for (const key of ['ACCEPTANCE_CHROME_PATH', 'CHROME_PATH']) {
    const configured = env[key]?.trim()
    if (!configured) continue
    const found = resolveCommand(configured, env, platform)
    if (!found) {
      throw new Error(`${key} 指向不可执行的 Chrome：${configured}`)
    }
    return found
  }

  const candidates = []
  if (platform === 'win32') {
    for (const base of [env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432]) {
      if (base) candidates.push(join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'))
    }
    if (env.LOCALAPPDATA) {
      candidates.push(join(env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'))
      candidates.push(join(env.LOCALAPPDATA, 'Chromium', 'Application', 'chrome.exe'))
    }
  } else if (platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium')
  }

  candidates.push('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome')
  for (const candidate of candidates) {
    const found = resolveCommand(candidate, env, platform)
    if (found) return found
  }
  return null
}

/** 先向内核申请空闲端口，再交给子进程；不沿用验收脚本的历史固定端口。 */
export async function getFreePort() {
  const server = createServer()
  await new Promise((resolveListen, rejectListen) => {
    server.once('error', rejectListen)
    server.listen(0, '127.0.0.1', () => resolveListen())
  })
  try {
    const address = server.address()
    if (!address || typeof address === 'string') {
      throw new Error('无法从临时监听器读取空闲端口')
    }
    return address.port
  } finally {
    await new Promise((resolveClose, rejectClose) => {
      server.close((error) => error ? rejectClose(error) : resolveClose())
    })
  }
}

function appendOutput(record, line) {
  if (!line) return
  record.output.push(line)
  if (record.output.length > OUTPUT_TAIL_LINES) record.output.shift()
  process.stdout.write(`[${record.label}] ${line}\n`)
}

function flushOutput(record) {
  if (!record.pendingOutput) return
  const pending = record.pendingOutput
  record.pendingOutput = ''
  appendOutput(record, pending)
}

/**
 * 启动一个可统一清理的进程。POSIX 使用独立进程组，Windows 保留 shell 树供 taskkill /T。
 * 输出既实时透传，又保留短环形缓冲，供启动超时 / 非零退出诊断。
 */
export function startProcess(
  command,
  args,
  {
    cwd,
    env = process.env,
    label = 'process',
    shell = process.platform === 'win32',
  } = {},
) {
  const child = spawn(command, args, {
    cwd,
    env,
    shell,
    detached: process.platform !== 'win32',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const record = {
    label,
    child,
    output: [],
    pendingOutput: '',
    closed: false,
    exitCode: null,
    signalCode: null,
    spawnError: null,
    stopPromise: null,
  }

  let finish
  record.donePromise = new Promise((resolveDone) => { finish = resolveDone })
  const complete = (code, signal) => {
    if (record.closed) return
    record.closed = true
    record.exitCode = code
    record.signalCode = signal
    flushOutput(record)
    finish({ code, signal, error: record.spawnError })
  }

  child.once('error', (error) => {
    record.spawnError = error
    complete(null, null)
  })
  child.once('close', complete)

  const onData = (chunk) => {
    record.pendingOutput += chunk
    const lines = record.pendingOutput.split(/\r?\n/)
    record.pendingOutput = lines.pop() ?? ''
    for (const line of lines) appendOutput(record, line)
  }
  child.stdout?.setEncoding('utf8')
  child.stderr?.setEncoding('utf8')
  child.stdout?.on('data', onData)
  child.stderr?.on('data', onData)

  return record
}

export function outputTail(record, lines = 30) {
  return record.output.slice(-lines).join('\n')
}

export function assertProcessRunning(record) {
  if (record.spawnError) {
    throw new Error(`${record.label} 启动失败：${errorMessage(record.spawnError)}`)
  }
  if (record.closed) {
    const tail = outputTail(record)
    throw new Error(
      `${record.label} 已退出（code=${record.exitCode}, signal=${record.signalCode}）${tail ? `\n${tail}` : ''}`,
    )
  }
}

export async function waitForExit(record) {
  return record.donePromise
}

/** 运行构建 / 单支验收脚本；非零退出附上输出尾部，避免只留下一个裸 exit code。 */
export async function runCommand(command, args, options = {}) {
  const record = startProcess(command, args, options)
  options.onStart?.(record)
  const result = await waitForExit(record)
  if (result.error) {
    throw new Error(`${record.label} 启动失败：${errorMessage(result.error)}`)
  }
  if (result.code !== 0) {
    const tail = outputTail(record)
    throw new Error(
      `${record.label} 退出码=${result.code} signal=${result.signalCode}${tail ? `\n${tail}` : ''}`,
    )
  }
  return record
}

/** 可靠关闭整个进程树；重复调用返回同一个 Promise，供 finally 与信号处理共用。 */
export async function stopProcess(record) {
  if (record.stopPromise) return record.stopPromise
  record.stopPromise = (async () => {
    const pid = record.child.pid
    if (!pid || record.closed) return false

    if (process.platform === 'win32') {
      try {
        await execFileAsync('taskkill', ['/PID', String(pid), '/T', '/F'], {
          windowsHide: true,
          timeout: 10_000,
        })
      } catch (error) {
        // 进程可能在 taskkill 执行前自然退出；只有仍存活时的失败才阻塞清理。
        await delay(100)
        if (!record.closed) throw error
      }
      await Promise.race([record.donePromise, delay(1000)])
      return true
    }

    let signaled = false
    try {
      process.kill(-pid, 'SIGTERM')
      signaled = true
    } catch (error) {
      if (error.code !== 'ESRCH') throw error
    }
    if (!signaled) return false

    // 先给 server 优雅退出机会，再按进程组补杀，覆盖 pnpm / Node 派生的孙进程。
    await delay(750)
    try {
      process.kill(-pid, 'SIGKILL')
    } catch (error) {
      if (error.code !== 'ESRCH') throw error
    }
    await Promise.race([record.donePromise, delay(1000)])
    return true
  })()
  return record.stopPromise
}

export class AcceptanceMarkerMismatchError extends Error {}

/** HTTP 200 且 app / buildId 同时匹配才算就绪；静态 HTML 200 不能冒充 marker。 */
export async function readAcceptanceMarker(baseUrl, expected, { timeoutMs = 2000 } = {}) {
  const markerUrl = new URL(ACCEPTANCE_MARKER_FILENAME, baseUrl)
  const response = await fetch(markerUrl, {
    cache: 'no-store',
    headers: { accept: 'application/json' },
    signal: globalThis.AbortSignal.timeout(timeoutMs),
  })
  if (response.status !== 200) {
    throw new Error(`marker HTTP ${response.status}：${markerUrl.href}`)
  }
  const marker = await response.json()
  if (!marker || typeof marker !== 'object' || marker.app !== expected.app || marker.buildId !== expected.buildId) {
    throw new AcceptanceMarkerMismatchError(
      `marker 不匹配：期望 app=${expected.app} buildId=${expected.buildId}，实际 ${JSON.stringify(marker)}（${markerUrl.href}）`,
    )
  }
  return marker
}

/** 轮询 marker，同时检测服务进程是否提前退出；身份不符立即失败，不靠超时掩盖旧产物。 */
export async function waitForMarker(
  record,
  baseUrl,
  expected,
  { timeoutMs = 120_000, pollMs = 250, requestTimeoutMs = 2000 } = {},
) {
  const deadline = Date.now() + timeoutMs
  let lastError

  while (true) {
    assertProcessRunning(record)
    try {
      return await readAcceptanceMarker(baseUrl, expected, { timeoutMs: requestTimeoutMs })
    } catch (error) {
      if (error instanceof AcceptanceMarkerMismatchError) throw error
      lastError = error
    }
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    await delay(Math.min(pollMs, remaining))
  }

  const tail = outputTail(record)
  throw new Error(
    `等待 marker 超时（${timeoutMs}ms）：${baseUrl}；${errorMessage(lastError)}${tail ? `\n${tail}` : ''}`,
  )
}

export function startChrome(chromePath, profileDir, options = {}) {
  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-extensions',
    '--metrics-recording-only',
    '--remote-allow-origins=*',
    '--window-size=1280,800',
    'about:blank',
  ]
  if (process.platform === 'linux') args.push('--disable-dev-shm-usage')
  if (typeof process.getuid === 'function' && process.getuid() === 0) args.push('--no-sandbox')
  return startProcess(chromePath, args, { ...options, label: 'chrome', shell: false })
}

async function readDevToolsTarget(profileDir) {
  const activePort = await readFile(join(profileDir, 'DevToolsActivePort'), 'utf8')
  const [portText] = activePort.split(/\r?\n/)
  if (!/^\d+$/.test(portText ?? '')) throw new Error('DevToolsActivePort 尚未写入有效端口')
  const port = Number(portText)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`DevToolsActivePort 端口无效：${portText}`)
  }

  const [versionResponse, targetsResponse] = await Promise.all([
    fetch(`http://127.0.0.1:${port}/json/version`, { signal: globalThis.AbortSignal.timeout(1000) }),
    fetch(`http://127.0.0.1:${port}/json/list`, { signal: globalThis.AbortSignal.timeout(1000) }),
  ])
  if (!versionResponse.ok || !targetsResponse.ok) {
    throw new Error(`DevTools HTTP 未就绪（version=${versionResponse.status}, list=${targetsResponse.status}）`)
  }
  const version = await versionResponse.json()
  const targets = await targetsResponse.json()
  if (!targets.some((target) => target.type === 'page' && target.webSocketDebuggerUrl)) {
    throw new Error('DevTools 尚无可用 page target')
  }
  return { port, browser: version.Browser ?? 'Chrome' }
}

/** Chrome 的 remote-debugging-port=0 会写入 DevToolsActivePort，避免端口预留竞态。 */
export async function waitForDevTools(record, profileDir, { timeoutMs = 30_000, pollMs = 100 } = {}) {
  const deadline = Date.now() + timeoutMs
  let lastError
  while (true) {
    assertProcessRunning(record)
    try {
      return await readDevToolsTarget(profileDir)
    } catch (error) {
      lastError = error
    }
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    await delay(Math.min(pollMs, remaining))
  }
  const tail = outputTail(record)
  throw new Error(
    `等待 Chrome DevTools 超时（${timeoutMs}ms）；${errorMessage(lastError)}${tail ? `\n${tail}` : ''}`,
  )
}
