/**
 * 发布清单校验（需求 §9-11）：npm pack 的内容必须只有 dist（含 nuxt-runtime）+ 三个根文件。
 *
 * 判据是「必备项齐全 + 越界项为零」，不是硬断言文件数——新增产物或 tsup 拆出共享
 * d.ts 块都会让数字漂移（历史上就因 rollup 新拆 uncontrolled-<hash> 块打破过"恰好 N 个"
 * 的不变量），而这两条判据表达的是真正的意图：源码与工程配置不许进包。
 *
 * 必备项从 package.json 的 exports 表推导（各子路径的 types + import），不写死路径，
 * 避免 exports 调整后本脚本静默失效。
 */
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

const REQUIRED = ['package.json', 'README.md', 'LICENSE']
for (const entry of Object.values(pkg.exports)) {
  const targets = typeof entry === 'string' ? [entry] : Object.values(entry)
  for (const target of targets) {
    if (typeof target === 'string' && target.startsWith('./')) {
      REQUIRED.push(target.replace(/^\.\//, ''))
    }
  }
}
// Nuxt 模块的 addImportsDir 指向目录：这两个文件不在 exports 表里，但缺了自动导入就废了
REQUIRED.push(
  'dist/nuxt-runtime/composables/index.mjs',
  'dist/nuxt-runtime/composables/index.d.ts',
)

const ALLOWED_PREFIXES = ['dist/']
const ALLOWED_NAMES = new Set(['package.json', 'README.md', 'LICENSE'])

// Windows 上 Node 20+ 直接 spawn npm.cmd 会 EINVAL，改过 shell 执行（命令为固定字面量，无变量插值）
const packed = JSON.parse(
  execSync('npm pack --dry-run --json', { cwd: ROOT, encoding: 'utf8' }),
)
const files = packed.flatMap((entry) => entry.files.map((f) => f.path))

const missing = REQUIRED.filter((path) => !files.includes(path))
const extra = files.filter((path) => !ALLOWED_NAMES.has(path) && !ALLOWED_PREFIXES.some((p) => path.startsWith(p)))

console.log(`npm pack 清单：${files.length} 个文件`)
for (const path of [...files].sort()) console.log(`  ${extra.includes(path) ? '✗' : ' '} ${path}`)

if (missing.length || extra.length) {
  if (missing.length) console.error(`\nFAIL 缺少必备文件：\n  ${missing.join('\n  ')}`)
  if (extra.length) console.error(`\nFAIL 包内出现不该发布的文件：\n  ${extra.join('\n  ')}`)
  process.exit(1)
}
// Nuxt 的 addImportsDir 直接扫描 runtime 声明：多导出一个 core 内部名，就会成为用户的
// 全局自动导入候选；漏导出一个真实值，则会在运行时报「does not provide an export named」。
const runtimeTypes = readFileSync(join(ROOT, 'dist/nuxt-runtime/composables/index.d.ts'), 'utf8')
const runtimeValues = readFileSync(join(ROOT, 'dist/nuxt-runtime/composables/index.mjs'), 'utf8')
const declarationNames = [...runtimeTypes.matchAll(/^export\s+(?:declare\s+)?(?:const|function|class|enum|type|interface)\s+([A-Za-z_$][\w$]*)/gm)]
  .map((match) => match[1])
const declaredValueNames = new Set(
  [...runtimeTypes.matchAll(/^export\s+declare\s+(?:const|function)\s+([A-Za-z_$][\w$]*)/gm)]
    .map((match) => match[1]),
)
const runtimeExportNames = new Set(
  [...runtimeValues.matchAll(/^export\s*\{([\s\S]*?)\}\s*;?/gm)]
    .flatMap((match) => match[1].split(','))
    .map((entry) => entry.trim().split(/\s+as\s+/).at(-1))
    .filter(Boolean),
)
const assertions = [
  ['不得出现 export type 转发行', !/^export\s+type\s*\{/m.test(runtimeTypes)],
  ['不得泄漏单/双字母导出名', declarationNames.every((name) => name.length > 1)],
  ['值声明必须是 index.mjs 的真实导出', [...declaredValueNames].every((name) => runtimeExportNames.has(name))],
  // 防入口声明被当共享块内联（v1.28 加 ./svelte 时曾漏列 svelte.d.ts，Svelte 适配声明混进 Nuxt runtime 声明）
  ['声明不含 svelte 入口泄漏', !/svelte/i.test(runtimeTypes)],
]
for (const [label, passed] of assertions) {
  if (!passed) console.error(`FAIL Nuxt runtime 声明：${label}`)
}
if (assertions.some(([, passed]) => !passed)) process.exit(1)

console.log('\nOK 发布清单符合 §9-11（exports 五子路径 + nuxt-runtime + 根文件，无越界项）')
console.log('OK Nuxt runtime 声明：无 type 转发、无短别名泄漏、值声明与运行时导出一致')
