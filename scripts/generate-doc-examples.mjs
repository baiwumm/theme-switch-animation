// @ts-check
/**
 * 从 playground 里可编译的示例 fixture 生成文档站首屏 CodePanel 的高亮 token。
 *
 * 此前 `apps/docs/constants/content.ts` 手写 token 数组，代码本身没有编译器兜底；
 * 现在示例源文件放进各 playground 的 typecheck 范围，文档站只消费本脚本的生成物。
 * `--check` 由 apps/docs 的 typecheck 调用，fixture 改动后忘记重新生成会直接失败。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(root, 'apps/docs/constants/code-samples.generated.ts')

/** 每个 tab 可拼接多份真实文件（Nuxt 同时展示 nuxt.config.ts 与组件示例）。 */
const SAMPLE_FILES = {
  react: ['playgrounds/react/src/examples/quick-start.tsx'],
  vue: ['playgrounds/vue/src/examples/quick-start.vue'],
  svelte: ['playgrounds/svelte/src/examples/quick-start.svelte'],
  // Svelte 4 用独立 fixture（放在 tsconfig src/** 之外，避免 Svelte 5 的 use:/on: 弃用警告污染 playground 0 警告基线），
  // 在 verify-minimum-versions.mjs 的真实 Svelte 4.0.0 工程里跑 compiler + svelte-check 类型检查。
  svelte4: ['playgrounds/svelte/examples-svelte4/quick-start.svelte'],
  nuxt: [
    'playgrounds/nuxt/examples/nuxt-config.ts',
    'playgrounds/nuxt/examples/quick-start.vue',
  ],
  next: ['playgrounds/next/examples/controlled-theme-toggle.tsx'],
}

/** 每页末尾的 output 注释行（tab 切换后逐字打出），不属于可复制源码。 */
const OUTPUT_COMMENTS = {
  react: '// → 点击触发 750ms 蒙版揭幕；finished 在重渲染后兑现',
  vue: '// → 转场回调内 await nextTick()，DOM 更新后才截图',
  svelte: '// → Svelte 5.29+：fromAction 转 attachment；isDark 是 store',
  svelte4: '// → Svelte 4：use:trigger + on:click 指令；$isDark 订阅 store',
  nuxt: '// → 自动导入面 = 模块实际声明的值与类型',
  next: '// → 库等 next-themes 写完 <html> 再截图；300ms 超时直切',
}

const KEYWORDS = new Set([
  'as',
  'async',
  'await',
  'const',
  'default',
  'else',
  'export',
  'false',
  'from',
  'function',
  'if',
  'import',
  'let',
  'new',
  'null',
  'return',
  'true',
  'undefined',
  'var',
  'void',
])

const FUNCTION_NAMES = new Set([
  'useThemeAnimation',
  'createThemeAnimation',
  'useTheme',
  'setTheme',
  'setTrigger',
  'defineNuxtConfig',
  'QuickStartButton',
  'ControlledThemeToggle',
])

const IDENTIFIER_START = /[A-Za-z_$]/
const IDENTIFIER_PART = /[\w$]/
const DIGIT = /[0-9]/

/** @param {string} line */
function tokenizeLine(line) {
  /** @type {{ text: string, t: 'kw' | 'str' | 'fn' | 'num' | 'com' | 'pln' }[]} */
  const tokens = []
  /** @param {string} text @param {'kw' | 'str' | 'fn' | 'num' | 'com' | 'pln'} t */
  const push = (text, t) => {
    if (!text) return
    const last = tokens[tokens.length - 1]
    if (last && last.t === t) {
      last.text += text
      return
    }
    tokens.push({ text, t })
  }

  let i = 0
  while (i < line.length) {
    const ch = line[i]
    if (line.startsWith('//', i)) {
      push(line.slice(i), 'com')
      break
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2
          continue
        }
        if (line[j] === ch) {
          j += 1
          break
        }
        j += 1
      }
      push(line.slice(i, j), 'str')
      i = j
      continue
    }
    if (IDENTIFIER_START.test(ch)) {
      let j = i + 1
      while (j < line.length && IDENTIFIER_PART.test(line[j])) j += 1
      const word = line.slice(i, j)
      let next = j
      while (line[next] === ' ') next += 1
      const isCall = line[next] === '(' || line[next] === '<'
      if (KEYWORDS.has(word)) {
        push(word, 'kw')
      } else if (
        FUNCTION_NAMES.has(word) ||
        isCall ||
        /^[A-Z]/.test(word)
      ) {
        push(word, 'fn')
      } else {
        push(word, 'pln')
      }
      i = j
      continue
    }
    if (DIGIT.test(ch)) {
      let j = i + 1
      while (j < line.length && DIGIT.test(line[j])) j += 1
      push(line.slice(i, j), 'num')
      i = j
      continue
    }
    push(ch, 'pln')
    i += 1
  }
  return tokens
}

/** @param {string} text */
function serializeTokens(tokens) {
  if (tokens.length === 0) return '[]'
  return `[\n${tokens
    .map(
      (token) =>
        `            { text: ${JSON.stringify(token.text)}, t: ${JSON.stringify(token.t)} },`,
    )
    .join('\n')}\n          ]`
}

function generate() {
  /** @type {string[]} */
  const lines = [
    '// 此文件由 scripts/generate-doc-examples.mjs 从 playground 示例 fixture 生成，请勿手改。',
    '// biome-ignore-all format: generated',
    '',
    "export type TokenKind = 'kw' | 'str' | 'fn' | 'num' | 'com' | 'pln'",
    '',
    'export type Token = { text: string; t: TokenKind }',
    '',
    'export type CodeLine = {',
    '  tokens: Token[]',
    '  /** output 行在 tab 切换后逐字打出 */',
    '  output?: boolean',
    '}',
    '',
    "export type CodeFramework = 'react' | 'vue' | 'svelte' | 'svelte4' | 'nuxt' | 'next'",
    '',
    'export const codeSamples: Record<CodeFramework, CodeLine[]> = {',
  ]

  for (const [framework, files] of Object.entries(SAMPLE_FILES)) {
    lines.push(`  ${framework}: [`)
    files.forEach((file, index) => {
      if (index > 0) lines.push('    { tokens: [] },')
      const source = readFileSync(resolve(root, file), 'utf8')
        .replace(/\r\n/g, '\n')
        .trimEnd()
      for (const sourceLine of source.split('\n')) {
        const tokens = tokenizeLine(sourceLine)
        lines.push(`    { tokens: ${serializeTokens(tokens)} },`)
      }
    })
    const output = OUTPUT_COMMENTS[framework]
    lines.push(
      `    {\n      output: true,\n      tokens: ${serializeTokens([{ text: output, t: 'com' }])},\n    },`,
    )
    lines.push('  ],')
  }

  lines.push('}', '')
  return lines.join('\n')
}

const output = generate()
const mode = process.argv[2]

if (mode === '--write') {
  writeFileSync(target, output, 'utf8')
  console.log(`generated ${target}`)
} else if (mode === '--check') {
  const current = readFileSync(target, 'utf8')
  if (current !== output) {
    console.error(
      'apps/docs/constants/code-samples.generated.ts 与示例 fixture 不一致，请运行 node scripts/generate-doc-examples.mjs --write',
    )
    process.exit(1)
  }
  console.log('docs code samples match playground fixtures')
} else {
  console.error('Usage: node scripts/generate-doc-examples.mjs --write|--check')
  process.exit(1)
}
