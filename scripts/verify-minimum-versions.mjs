/**
 * 兼容矩阵「最低支持版本」验收（审计 P2-02）。
 *
 * 为什么需要：`package.json` 的 peerDependencies 声明了 `react >=18` / `vue >=3` / `svelte >=4` /
 * `@nuxt/kit >=3`，但 CI 一直只在仓库 devDependencies 的最新版（react 19 / vue 3.5 / svelte 5 /
 * kit 4）上跑。声明的最低版本从没被真正装上验证过——适配层只要用到某个小版本之后才有的导出
 * （`react-dom/client` 的 createRoot 形态、`vue` 的 shallowRef 行为、`svelte/action` 的子路径、
 * kit 的 defineNuxtModule 归一化结果），消费者按 peer 声明装最低版就会直接炸。
 *
 * 做法：用 `npm pack` 出**真实发布的 tarball**，在每个目标里新建最小工程，把 tarball 与
 * 最低版本框架一起装进去（`--ignore-scripts --legacy-peer-deps`），再用仓库内 esbuild 把
 * 适配层 + 框架打成一个自包含 bundle，在 jsdom 里真跑一次挂载 → 点击 → class/localStorage 断言。
 * 这样验证的是「消费者会拿到的东西」：tarball 的 exports 映射、dist 的裸说明符、peer 版本实际可用性。
 *
 * Nuxt 例外：nuxt@3.0.0 的完整 `nuxt prepare` 需要构建器与 Node 版本兜底（engines 只写到 19），
 * 在 Node 22/24 上装不全也跑不起来；这里改成装 `@nuxt/kit@3.0.0` 并**真 import** 模块入口，
 * 断言 `defineNuxtModule` 归一化后的 configKey 与可调用性——最低版本的模块壳能否被加载，
 * 这是 Nuxt 目标在本门禁里可验证的部分，完整的 prepare/build 仍归 docs playground 与 CDP 验收。
 *
 * 运行：node scripts/verify-minimum-versions.mjs [--only=react18,vue3] [--keep-tmp]
 * 证据输出：scripts/.verify-evidence/compat-minimum.json（gitignored）
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const ROOT = resolve(HERE, '..')
const OUT_DIR = join(ROOT, 'scripts', '.verify-evidence')
const require = createRequire(join(ROOT, 'package.json'))

const args = {}
for (const raw of process.argv.slice(2)) {
  const m = /^--([^=]+)(?:=(.*))?$/.exec(raw)
  if (m) args[m[1]] = m[2] ?? true
}
const only = typeof args.only === 'string' ? new Set(args.only.split(',').map((s) => s.trim())) : null
// 两种写法都认：文档惯例是 kebab-case，早期探针用的是 --keepTmp。
const KEEP_TMP = Boolean(args.keepTmp ?? args['keep-tmp'])

/** 每个目标 = 一条 peer 声明的最低版本 + 一次真实安装 + 一次真实运行 */
const TARGETS = [
  {
    id: 'react18',
    peer: 'react >=18',
    deps: ['react@18.0.0', 'react-dom@18.0.0'],
    subpath: 'theme-switch-animation/react',
    note: 'React 18.0.0 + react-dom 18.0.0（createRoot / act 的最小形态）',
  },
  {
    id: 'vue3',
    peer: 'vue >=3',
    deps: ['vue@3.0.0'],
    subpath: 'theme-switch-animation/vue',
    note: 'Vue 3.0.0（computed / shallowRef / nextTick 的最小形态）',
  },
  {
    id: 'svelte4',
    peer: 'svelte >=4',
    deps: ['svelte@4.0.0'],
    subpath: 'theme-switch-animation/svelte',
    note: 'Svelte 4.0.0（svelte/action、afterUpdate、onMount 的最小形态）',
  },
  {
    id: 'nuxt3',
    peer: '@nuxt/kit >=3',
    deps: ['@nuxt/kit@3.0.0', '@nuxt/schema@3.0.0'],
    subpath: 'theme-switch-animation/nuxt',
    note: '@nuxt/kit 3.0.0 模块壳能加载（addTypeTemplate 缺失时降级守卫；完整 prepare 不在本门禁内）',
  },
]

function log(message) {
  console.log(`[compat] ${message}`)
}

/** npm 在 Windows 上必须走 shell（.cmd 不能被 spawn 直接执行）；参数里有空格时补引号 */
function npm(argsList, cwd) {
  const command = ['npm', ...argsList.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg))].join(' ')
  const result = spawnSync(command, {
    cwd,
    shell: true,
    encoding: 'utf8',
    env: { ...process.env, NUXT_TELEMETRY_DISABLED: '1', npm_config_update_notifier: 'false' },
    timeout: 600_000,
  })
  if (result.status !== 0) {
    throw new Error(`npm ${argsList.join(' ')} 失败（${result.status}）：\n${result.stdout ?? ''}\n${result.stderr ?? ''}`)
  }
  return `${result.stdout ?? ''}${result.stderr ?? ''}`
}

function packTarball(workDir) {
  const output = npm(['pack', '--pack-destination', workDir, '--silent'], ROOT)
  const name = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.endsWith('.tgz'))
    .pop()
  if (!name) throw new Error(`npm pack 没有输出 tarball 名：${output}`)
  return join(workDir, name)
}

/** 'react@18.0.0' → 'react'，'@nuxt/kit@3.0.0' → '@nuxt/kit' */
function packageNameOf(spec) {
  const at = spec.lastIndexOf('@')
  return at > 0 ? spec.slice(0, at) : spec
}

function prepareProject(workDir, target, tarball) {
  const projectDir = join(workDir, target.id)
  mkdirSync(projectDir, { recursive: true })
  cpSync(tarball, join(projectDir, 'theme-switch-animation.tgz'))
  writeFileSync(join(projectDir, 'package.json'), JSON.stringify({ name: `compat-${target.id}`, private: true }, null, 2))
  npm(
    ['install', '--no-audit', '--no-fund', '--ignore-scripts', '--legacy-peer-deps', './theme-switch-animation.tgz', ...target.deps],
    projectDir,
  )
  const installed = JSON.parse(
    readFileSync(join(projectDir, 'node_modules', packageNameOf(target.deps[0]), 'package.json'), 'utf8'),
  ).version
  return { projectDir, installed }
}

/**
 * esbuild 在 pnpm 的严格 node_modules 里不是根依赖，root 的 require 拿不到；
 * 经 tsup（根 devDependency）的入口再 resolve 一次，拿到 tsup 自己依赖的那份。
 */
let esbuildModule
function loadEsbuild() {
  if (esbuildModule) return esbuildModule
  try {
    esbuildModule = require('esbuild')
  } catch {
    const tsupEntry = require.resolve('tsup')
    esbuildModule = createRequire(tsupEntry)('esbuild')
  }
  return esbuildModule
}

async function bundle(projectDir, entrySource, fileName) {
  const entry = join(projectDir, `${fileName}.entry.mjs`)
  const outfile = join(projectDir, `${fileName}.bundle.mjs`)
  writeFileSync(entry, entrySource)
  const esbuild = loadEsbuild()
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile,
    logLevel: 'silent',
    // react-dom 的 CJS 分支里会 require('util') 之类；平台 node 已覆盖。这里只静音 "import.meta" 警告。
    logOverride: { 'empty-import-meta': 'silent' },
  })
  return outfile
}

const REACT_ENTRY = `
import { createElement } from 'react'
import { act } from 'react-dom/test-utils'
import { createRoot } from 'react-dom/client'
import { useThemeAnimation } from 'theme-switch-animation/react'

export async function run() {
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok, detail })
  const host = document.createElement('div')
  document.body.appendChild(host)
  function App() {
    const { ref, toggleTheme, isDark } = useThemeAnimation({ duration: 120, darkClassName: 'dark' })
    return createElement('button', { id: 't', ref, onClick: toggleTheme }, isDark ? 'dark' : 'light')
  }
  const root = createRoot(host)
  await act(async () => { root.render(createElement(App)) })
  const button = host.querySelector('#t')
  add('hook 能挂载并渲染', Boolean(button), button && button.outerHTML)
  const before = document.documentElement.classList.contains('dark')
  add('初始标签与 html class 一致', button.textContent === (before ? 'dark' : 'light'), button.textContent)
  await act(async () => { button.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
  const after = document.documentElement.classList.contains('dark')
  add('点击翻转 html class', after === !before, 'before=' + before + ' after=' + after)
  add('点击持久化 localStorage', localStorage.getItem('theme-switch-animation') === (after ? 'dark' : 'light'), localStorage.getItem('theme-switch-animation'))
  add('标签跟随状态', button.textContent === (after ? 'dark' : 'light'), button.textContent)
  await act(async () => { root.unmount() })
  return { checks }
}
`

const VUE_ENTRY = `
import { createApp, h, nextTick } from 'vue'
import { useThemeAnimation } from 'theme-switch-animation/vue'

const flush = async () => { await nextTick(); await new Promise((resolve) => setTimeout(resolve, 0)) }

export async function run() {
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok, detail })
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp({
    setup() {
      const { triggerRef, toggleTheme, isDark } = useThemeAnimation({ duration: 120, darkClassName: 'dark' })
      return () => h('button', { id: 't', ref: triggerRef, onClick: toggleTheme }, isDark.value ? 'dark' : 'light')
    },
  })
  app.mount(host)
  await flush()
  const button = host.querySelector('#t')
  add('composable 能挂载并渲染', Boolean(button), button && button.outerHTML)
  const before = document.documentElement.classList.contains('dark')
  add('初始标签与 html class 一致', button.textContent === (before ? 'dark' : 'light'), button.textContent)
  button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flush()
  const after = document.documentElement.classList.contains('dark')
  add('点击翻转 html class', after === !before, 'before=' + before + ' after=' + after)
  add('点击持久化 localStorage', localStorage.getItem('theme-switch-animation') === (after ? 'dark' : 'light'), localStorage.getItem('theme-switch-animation'))
  add('标签跟随状态', button.textContent === (after ? 'dark' : 'light'), button.textContent)
  app.unmount()
  return { checks }
}
`

const SVELTE_COMPONENT = `<script>
  import { createThemeAnimation } from 'theme-switch-animation/svelte'
  const { trigger, toggleTheme, isDark } = createThemeAnimation({ duration: 120, darkClassName: 'dark' })
</script>

<button id="t" use:trigger on:click={toggleTheme}>{$isDark ? 'dark' : 'light'}</button>
`

const SVELTE_ENTRY = `
import { tick } from 'svelte'
import App from './compat-app.mjs'

const flush = async () => { await tick(); await new Promise((resolve) => setTimeout(resolve, 0)) }

export async function run() {
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok, detail })
  const component = new App({ target: document.body })
  await flush()
  const button = document.querySelector('#t')
  add('组件能实例化并渲染按钮', Boolean(button), button && button.outerHTML)
  const before = document.documentElement.classList.contains('dark')
  add('初始标签与 html class 一致', button.textContent === (before ? 'dark' : 'light'), button.textContent)
  button.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await flush()
  const after = document.documentElement.classList.contains('dark')
  add('点击翻转 html class', after === !before, 'before=' + before + ' after=' + after)
  add('点击持久化 localStorage', localStorage.getItem('theme-switch-animation') === (after ? 'dark' : 'light'), localStorage.getItem('theme-switch-animation'))
  add('标签跟随状态', button.textContent === (after ? 'dark' : 'light'), button.textContent)
  component.$destroy()
  return { checks }
}
`

const NUXT_RUNNER = `
import module from 'theme-switch-animation/nuxt'

const checks = []
const add = (name, ok, detail) => checks.push({ name, ok, detail })
// 这里只断言「模块入口在最低版本 kit 上能被加载」——3.0.0–3.5.3 缺 addTypeTemplate 命名导出，
// 静态 import 会在 ESM 链接阶段直接抛错，这正是本矩阵抓到的真实缺陷（模块壳已改为守卫式访问）。
add('模块默认导出可调用', typeof module === 'function', typeof module)
add('defineNuxtModule 归一化入口存在', typeof module.getMeta === 'function', typeof module.getMeta)
const meta = await module.getMeta()
add('meta.name 保留', meta && meta.name === 'theme-switch-animation', JSON.stringify(meta))
add('meta.configKey 保留', meta && meta.configKey === 'themeSwitchAnimation', JSON.stringify(meta))
console.log(JSON.stringify({ checks }))
`

/** jsdom 环境装配：bundle 里是自带框架的自包含代码，只缺 DOM */
async function runInJsdom(bundlePath) {
  const { JSDOM } = require('jsdom')
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
    url: 'https://compat.test/',
    pretendToBeVisual: true,
  })
  const { window } = dom
  globalThis.window = window
  globalThis.document = window.document
  const forward = [
    'HTMLElement',
    'HTMLButtonElement',
    'Element',
    'Node',
    'Event',
    'MouseEvent',
    'KeyboardEvent',
    'CustomEvent',
    'MutationObserver',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'localStorage',
    'DOMParser',
  ]
  for (const name of forward) {
    try {
      globalThis[name] = window[name]
    } catch {
      // Node 21+ 的 navigator 等是只读 getter；库本身只经 document 访问，跳过即可
    }
  }
  try {
    globalThis.navigator = window.navigator
  } catch {
    // Node 21+ 的 navigator getter 只读；库本身只经 document 访问，跳过即可
  }
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const module = await import(pathToFileURL(bundlePath).href)
  try {
    return await module.run()
  } finally {
    window.close()
  }
}

async function checkTarget(target, workDir, tarball) {
  const started = Date.now()
  const { projectDir, installed } = prepareProject(workDir, target, tarball)
  log(`${target.id}: 安装完成（${target.deps.join(' + ')}）`)

  let checks
  if (target.id === 'nuxt3') {
    writeFileSync(join(projectDir, 'compat-run.mjs'), NUXT_RUNNER)
    const result = spawnSync(process.execPath, ['compat-run.mjs'], { cwd: projectDir, encoding: 'utf8', timeout: 180_000 })
    if (result.status !== 0) {
      throw new Error(`nuxt3 运行入口失败（${result.status}）：\n${result.stdout ?? ''}\n${result.stderr ?? ''}`)
    }
    checks = JSON.parse(result.stdout.trim().split(/\r?\n/).pop()).checks
  } else if (target.id === 'svelte4') {
    const svelteRequire = createRequire(join(projectDir, 'package.json'))
    const { compile } = svelteRequire('svelte/compiler')
    const compiled = compile(SVELTE_COMPONENT, { generate: 'dom', dev: false, filename: 'compat-app.svelte' })
    writeFileSync(join(projectDir, 'compat-app.mjs'), compiled.js.code)
    const bundlePath = await bundle(projectDir, SVELTE_ENTRY, 'compat-svelte')
    checks = (await runInJsdom(bundlePath)).checks
  } else {
    const bundlePath = await bundle(projectDir, target.id === 'react18' ? REACT_ENTRY : VUE_ENTRY, `compat-${target.id}`)
    checks = (await runInJsdom(bundlePath)).checks
  }

  const failed = checks.filter((check) => !check.ok)
  return {
    id: target.id,
    peer: target.peer,
    installed,
    deps: target.deps,
    note: target.note,
    pass: failed.length === 0 && checks.length > 0,
    checks,
    durationMs: Date.now() - started,
  }
}

async function main() {
  const started = Date.now()
  // 临时工程必须落在仓库内：Windows 下把 esbuild 的输出写进 %TEMP% 会被系统策略
  // 判成 "Access is denied"（2026-12-24 实测），而 .verify-evidence/ 已在 gitignore 里，
  // 且 eslint 对点目录默认忽略，装出来的 node_modules 不会污染 lint。
  mkdirSync(OUT_DIR, { recursive: true })
  const workDir = mkdtempSync(join(OUT_DIR, 'compat-'))
  log(`工作目录 ${workDir}`)
  const tarball = packTarball(workDir)
  log(`tarball ${tarball}`)

  if (only) {
    const unknown = [...only].filter((id) => !TARGETS.some((target) => target.id === id))
    if (unknown.length > 0) throw new Error(`未知目标：${unknown.join(', ')}（可选：${TARGETS.map((target) => target.id).join(', ')}）`)
  }
  const targets = TARGETS.filter((target) => !only || only.has(target.id))
  const results = []
  for (const target of targets) {
    try {
      results.push(await checkTarget(target, workDir, tarball))
    } catch (error) {
      results.push({
        id: target.id,
        peer: target.peer,
        deps: target.deps,
        note: target.note,
        pass: false,
        checks: [],
        error: error instanceof Error ? error.message : String(error),
        durationMs: 0,
      })
    }
  }

  if (!KEEP_TMP) rmSync(workDir, { recursive: true, force: true })

  mkdirSync(OUT_DIR, { recursive: true })
  const evidence = {
    generatedAt: new Date().toISOString(),
    package: JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version,
    node: process.version,
    pass: results.length > 0 && results.every((result) => result.pass),
    durationMs: Date.now() - started,
    results,
  }
  writeFileSync(join(OUT_DIR, 'compat-minimum.json'), JSON.stringify(evidence, null, 2))

  for (const result of results) {
    log(`${result.pass ? 'PASS' : 'FAIL'} ${result.id}（${result.peer} → 实装 ${result.installed ?? '?'}）`)
    for (const check of result.checks) log(`  ${check.ok ? '·' : 'x'} ${check.name}${check.ok ? '' : ` — ${check.detail}`}`)
    if (result.error) log(`  x ${result.error}`)
  }
  log(`\n${evidence.pass ? '全部目标通过' : '存在失败目标'}（${(evidence.durationMs / 1000).toFixed(1)}s）→ ${join(OUT_DIR, 'compat-minimum.json')}`)
  process.exit(evidence.pass ? 0 : 1)
}

await main()
