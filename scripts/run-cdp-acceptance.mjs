#!/usr/bin/env node
/**
 * 自包含 CDP 验收入口：构建四个 playground、启动动态端口服务与本机 Chrome，
 * 再按 package.json 的既有顺序运行 8 支 scripts/cdp-*.mjs。
 *
 * 防误验收的两道身份校验：
 *   1. 每轮 crypto.randomUUID() 写入 public marker，HTTP 200 + app / buildId 完全匹配才继续；
 *   2. 所有服务使用动态空闲端口，Chrome 使用 remote-debugging-port=0，不触碰历史固定端口。
 *
 * 运行：node scripts/run-cdp-acceptance.mjs
 * 可选：ACCEPTANCE_CHROME_PATH / CHROME_PATH 指定 Chrome；
 *       ACCEPTANCE_START_TIMEOUT_MS（默认 120000）、ACCEPTANCE_CHROME_TIMEOUT_MS（默认 30000）。
 */
import { randomUUID } from 'node:crypto'
import { access, mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  ACCEPTANCE_MARKER_FILENAME,
  findChrome,
  getFreePort,
  runCommand,
  startChrome,
  startProcess,
  stopProcess,
  waitForDevTools,
  waitForMarker,
} from './lib/acceptance-target.mjs'

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const APPS = [
  {
    id: 'next',
    dir: 'playgrounds/next',
    preview: ['exec', 'next', 'start'],
    previewArgs: (port) => ['--hostname', '127.0.0.1', '--port', String(port)],
  },
  {
    id: 'vue',
    dir: 'playgrounds/vue',
    preview: ['exec', 'vite', 'preview'],
    previewArgs: (port) => ['--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  },
  {
    id: 'svelte',
    dir: 'playgrounds/svelte',
    preview: ['exec', 'vite', 'preview'],
    previewArgs: (port) => ['--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  },
  {
    id: 'nuxt',
    dir: 'playgrounds/nuxt',
    preview: ['exec', 'nuxt', 'preview'],
    previewArgs: (port) => ['--host', '127.0.0.1', '--port', String(port)],
  },
]
const CDP_SCRIPTS = [
  { file: 'cdp-consistency.mjs', app: 'next' },
  { file: 'cdp-darkcycle.mjs', app: 'next' },
  { file: 'cdp-hydration.mjs', app: 'next' },
  { file: 'cdp-measure.mjs', app: 'next' },
  { file: 'cdp-vue-rapid.mjs', app: 'vue' },
  { file: 'cdp-svelte-rapid.mjs', app: 'svelte' },
  { file: 'cdp-nuxt93.mjs', app: 'nuxt' },
  { file: 'cdp-nuxt-animtypes.mjs', app: 'nuxt' },
]

const activeProcesses = new Set()
const markerPaths = new Map()
const createdPublicDirs = new Set()
let profileDir = null
let cleanupPromise = null
let stopping = false

function log(stage, message) {
  const timestamp = new Date().toISOString()
  console.log(`[acceptance ${timestamp}] ${stage}: ${message}`)
}

function track(record) {
  activeProcesses.add(record)
  return record
}

async function runTracked(command, args, options) {
  if (stopping) throw new Error('验收已中断')
  return runCommand(command, args, { ...options, onStart: track })
}

function durationEnv(name, fallback) {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} 必须是正数毫秒值，实际为 ${JSON.stringify(raw)}`)
  }
  return value
}

// Windows 的 pnpm 是 .cmd 包装器；显式走 cmd.exe /c，避免 shell:true + args 的 DEP0190。
// 这里拼接的只有本文件内固定子命令与数字端口，不接收用户输入。
function pnpmInvocation(args) {
  if (process.platform !== 'win32') return { command: 'pnpm', args, shell: false }
  return {
    command: process.env.ComSpec || 'cmd.exe',
    args: ['/d', '/s', '/c', ['pnpm', ...args].join(' ')],
    shell: false,
  }
}

async function prepareMarkers(buildId) {
  for (const app of APPS) {
    const publicDir = join(ROOT, app.dir, 'public')
    try {
      await access(publicDir)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      await mkdir(publicDir, { recursive: true })
      createdPublicDirs.add(publicDir)
    }

    const markerPath = join(publicDir, ACCEPTANCE_MARKER_FILENAME)
    let existing
    try {
      existing = JSON.parse(await readFile(markerPath, 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') {
        // 首次运行没有 marker，继续写入。
      } else if (error instanceof SyntaxError) {
        throw new Error(`拒绝覆盖无效 JSON marker：${markerPath}`, { cause: error })
      } else {
        throw error
      }
    }
    if (existing !== undefined) {
      if (existing?.app !== app.id || typeof existing.buildId !== 'string') {
        throw new Error(`拒绝覆盖无法识别的 marker：${markerPath}`)
      }
      log('marker', `替换 ${app.id} 的上一次 marker（旧 buildId=${existing.buildId}）`)
    }

    // 先登记再写入：即使写入中途失败，finally 也会尝试清掉半成品。
    markerPaths.set(app.id, markerPath)
    await writeFile(markerPath, `${JSON.stringify({ app: app.id, buildId }, null, 2)}\n`)
    log('marker', `${app.id} 已写入 ${markerPath}（buildId=${buildId}）`)
  }
}

function builtMarkerPaths(appId) {
  if (appId === 'vue' || appId === 'svelte') {
    return [join(ROOT, 'playgrounds', appId, 'dist', ACCEPTANCE_MARKER_FILENAME)]
  }
  if (appId === 'nuxt') {
    return [join(ROOT, 'playgrounds', 'nuxt', '.output', 'public', ACCEPTANCE_MARKER_FILENAME)]
  }
  return [join(ROOT, 'playgrounds', 'next', '.next', 'server', 'app', ACCEPTANCE_MARKER_FILENAME)]
}

async function cleanupMarkers(errors) {
  for (const [appId, markerPath] of markerPaths) {
    try {
      await rm(markerPath, { force: true })
      log('cleanup', `删除 ${appId} public marker`)
    } catch (error) {
      errors.push(`删除 ${markerPath} 失败：${error.message}`)
    }
  }

  // Vite / Nuxt 会把 public 复制进构建产物；只删除本次固定名称的副本，不动其他产物。
  for (const appId of markerPaths.keys()) {
    for (const markerPath of builtMarkerPaths(appId)) {
      try {
        await rm(markerPath, { force: true })
      } catch (error) {
        errors.push(`删除构建产物 marker ${markerPath} 失败：${error.message}`)
      }
    }
  }

  for (const publicDir of [...createdPublicDirs].reverse()) {
    try {
      await rmdir(publicDir)
      log('cleanup', `删除本次创建的空 public 目录 ${publicDir}`)
    } catch (error) {
      if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) {
        errors.push(`删除空 public 目录 ${publicDir} 失败：${error.message}`)
      }
    }
  }
}

function cleanup() {
  if (cleanupPromise) return cleanupPromise
  cleanupPromise = (async () => {
    const errors = []
    log('cleanup', '开始清理验收资源')

    // 后启动的先停：当前 CDP 脚本 → Nuxt / Svelte / Vue / Next → Chrome → 构建进程。
    for (const record of [...activeProcesses].reverse()) {
      try {
        if (await stopProcess(record)) log('cleanup', `已关闭进程树 ${record.label}`)
      } catch (error) {
        errors.push(`关闭 ${record.label} 进程树失败：${error.message}`)
      }
    }

    if (profileDir) {
      try {
        await rm(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
        log('cleanup', `删除临时 Chrome profile ${profileDir}`)
      } catch (error) {
        errors.push(`删除临时 Chrome profile ${profileDir} 失败：${error.message}`)
      }
    }

    await cleanupMarkers(errors)
    if (errors.length > 0) {
      throw new AggregateError(errors, `验收清理失败（${errors.length} 项）`)
    }
    log('cleanup', '验收资源清理完成')
  })()
  return cleanupPromise
}

function installSignalHandlers() {
  const onSignal = (signal) => {
    if (stopping) return
    stopping = true
    const exitCode = signal === 'SIGINT' ? 130 : 143
    process.exitCode = exitCode
    log('abort', `收到 ${signal}，关闭进程树并清理临时文件`)
    void cleanup()
      .catch((error) => log('cleanup', error.message))
      .finally(() => process.exit(exitCode))
  }
  process.once('SIGINT', () => onSignal('SIGINT'))
  process.once('SIGTERM', () => onSignal('SIGTERM'))
}

async function assertInputsExist() {
  for (const app of APPS) {
    await access(join(ROOT, app.dir, 'package.json'))
  }
  for (const script of CDP_SCRIPTS) {
    await access(join(ROOT, 'scripts', script.file))
  }
}

async function runAcceptance() {
  const nodeMajor = Number(process.versions.node.split('.')[0])
  if (nodeMajor < 22) {
    throw new Error(`验收入口需要 Node >=22，当前为 ${process.versions.node}`)
  }
  if (process.argv.includes('--help')) {
    console.log('用法：node scripts/run-cdp-acceptance.mjs')
    console.log('构建并验收 next / vue / svelte / nuxt；可选 ACCEPTANCE_CHROME_PATH / CHROME_PATH。')
    return
  }

  installSignalHandlers()
  const startTimeoutMs = durationEnv('ACCEPTANCE_START_TIMEOUT_MS', 120_000)
  const chromeTimeoutMs = durationEnv('ACCEPTANCE_CHROME_TIMEOUT_MS', 30_000)
  const buildId = randomUUID()
  process.env.ACCEPTANCE_BUILD_ID = buildId

  log('init', `Node=${process.versions.node} platform=${process.platform} root=${ROOT}`)
  log('init', `ACCEPTANCE_BUILD_ID=${buildId}`)
  const chromePath = findChrome()
  if (!chromePath) {
    throw new Error(
      '未找到本机 Chrome；请设置 ACCEPTANCE_CHROME_PATH / CHROME_PATH，或安装 Chrome / Chromium 后加入 PATH',
    )
  }
  log('chrome', `使用 ${chromePath}`)
  await assertInputsExist()

  log('build', '在四个 playground 构建前写入临时 marker')
  await prepareMarkers(buildId)

  for (const app of APPS) {
    if (stopping) throw new Error('验收已中断')
    log('build', `${app.id}: pnpm run build（cwd=${join(ROOT, app.dir)}）`)
    const invocation = pnpmInvocation(['run', 'build'])
    await runTracked(invocation.command, invocation.args, {
      cwd: join(ROOT, app.dir),
      env: process.env,
      label: `build:${app.id}`,
      shell: false,
    })
    log('build', `${app.id} 构建完成`)
  }

  const targets = new Map()
  for (const app of APPS) {
    if (stopping) throw new Error('验收已中断')
    const port = await getFreePort()
    const url = `http://127.0.0.1:${port}/`
    const args = app.previewArgs(port)
    const previewCommand = [...app.preview, ...args]
    log('serve', `${app.id}: pnpm ${previewCommand.join(' ')} → ${url}`)
    const invocation = pnpmInvocation(previewCommand)
    const record = track(startProcess(invocation.command, invocation.args, {
      cwd: join(ROOT, app.dir),
      env: { ...process.env, PORT: String(port), NITRO_PORT: String(port) },
      label: `serve:${app.id}`,
      shell: false,
    }))
    targets.set(app.id, { app, port, url, record })

    // 直接调用框架 CLI 启动已构建产物；串行等待 marker，确保每个服务都绑定本轮 buildId。
    await waitForMarker(record, url, { app: app.id, buildId }, { timeoutMs: startTimeoutMs })
    log('ready', `${app.id} marker HTTP 200 且 app / buildId 匹配（port=${port}）`)
  }

  const verifyTarget = async (appId) => {
    const target = targets.get(appId)
    await waitForMarker(
      target.record,
      target.url,
      { app: appId, buildId },
      { timeoutMs: 5000, pollMs: 100, requestTimeoutMs: 1000 },
    )
  }
  for (const app of APPS) await verifyTarget(app.id)

  profileDir = await mkdtemp(join(tmpdir(), 'theme-switch-cdp-'))
  log('chrome', `启动 headless Chrome（profile=${profileDir}）`)
  const chrome = track(startChrome(chromePath, profileDir, { env: process.env }))
  const devtools = await waitForDevTools(chrome, profileDir, { timeoutMs: chromeTimeoutMs })
  log('chrome', `${devtools.browser} DevTools 就绪（ACCEPTANCE_CDP_PORT=${devtools.port}）`)

  const acceptanceEnv = {
    ...process.env,
    ACCEPTANCE_BUILD_ID: buildId,
    ACCEPTANCE_CDP_PORT: String(devtools.port),
    ACCEPTANCE_NEXT_URL: targets.get('next').url,
    ACCEPTANCE_VUE_URL: targets.get('vue').url,
    ACCEPTANCE_SVELTE_URL: targets.get('svelte').url,
    ACCEPTANCE_NUXT_URL: targets.get('nuxt').url,
    // 旧版 consistency / hydration 等脚本只读取 ACCEPTANCE_URL，保留同源别名。
    ACCEPTANCE_URL: targets.get('next').url,
  }
  Object.assign(process.env, acceptanceEnv)

  for (const [index, script] of CDP_SCRIPTS.entries()) {
    if (stopping) throw new Error('验收已中断')
    log('cdp', `[${index + 1}/${CDP_SCRIPTS.length}] ${script.file} → ${script.app}`)
    await verifyTarget(script.app)
    await runTracked(process.execPath, [join('scripts', script.file)], {
      cwd: ROOT,
      env: acceptanceEnv,
      label: `cdp:${script.file}`,
      shell: false,
    })
    await verifyTarget(script.app)
    log('cdp', `[${index + 1}/${CDP_SCRIPTS.length}] ${script.file} 通过`)
  }

  for (const app of APPS) await verifyTarget(app.id)
  log('pass', `8/8 CDP 脚本通过；buildId=${buildId}`)
  log('targets', JSON.stringify({
    cdpPort: devtools.port,
    next: targets.get('next').url,
    vue: targets.get('vue').url,
    svelte: targets.get('svelte').url,
    nuxt: targets.get('nuxt').url,
  }))
}

let failure
try {
  await runAcceptance()
} catch (error) {
  failure = error
  console.error(`[acceptance] FAIL: ${error instanceof Error ? error.message : String(error)}`)
}

try {
  await cleanup()
} catch (error) {
  console.error(`[acceptance] CLEANUP FAIL: ${error instanceof Error ? error.message : String(error)}`)
  failure ??= error
}

if (failure) process.exitCode = 1
