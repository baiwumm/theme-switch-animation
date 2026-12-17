/**
 * 构建后处理（方案 B，§4）：生成 Nuxt 自动导入所需的 runtime 产物。
 * 纯 node:fs 实现，跨平台（Windows / *nix），不依赖 cp / rsync。
 *
 * 产物布局（发布包内没有 @theme-switch-animation/*，必须是自包含的）：
 *   dist/nuxt-runtime/composables/   ← addImportsDir 扫描的目录，只有两个入口文件
 *   ├── index.mjs                    ← dist/vue.mjs（已内联 core；值导出）
 *   └── index.d.ts                   ← 自包含声明（见下；类型导出）
 *
 * 为什么 d.ts 要自包含而不是 `export * from '...'`：
 * addImportsDir 的类型扫描只识别文件内**显式的 export 声明**（`export interface/type/declare const`），
 * 对 `export {...} from` 这类转发语句中的 `type` 名字会漏掉（曾导致 UseThemeAnimationOptions
 * 等类型无法自动导入）。因此把 tsup 产物里的声明内联、逐条加 export 关键字。
 *
 * `ThemeAnimationType` 的同名类型含义由模块的 addTypeTemplate 补（见 packages/nuxt/src/index.ts），
 * 因为 unimport 对自动导入的值只生成值含义的全局声明。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const runtimeDir = join(dist, 'nuxt-runtime')
const composablesDir = join(runtimeDir, 'composables')

for (const file of ['vue.mjs', 'vue.d.ts', 'nuxt.mjs']) {
  if (!existsSync(join(dist, file))) {
    console.error(`[copy-nuxt-runtime] 缺少构建产物 dist/${file}，请先运行 pnpm build`)
    process.exit(1)
  }
}

// vue.d.ts 通过共享 chunk 引用 core 类型；其声明需要内联进自包含产物。
// 共享块名与数量不固定（rollup 按归属模块命名，曾为单个 types-<hash>，现按值导出归属
// 拆成 orchestrate-<hash> / uncontrolled-<hash> 等），按"除各入口 facade 外的 .d.ts"
// 识别，排序后全部内联（vue.d.ts 里被引用的顺序无关紧要，声明提升语义下先后不冲突）。
// 入口集合从 package.json exports 推导：v1.28 新增 ./svelte 时手写清单漏列 svelte.d.ts，
// Svelte 声明（连同被剥掉 import 的 Action / Readable 类型）被误当共享块内联进 Nuxt runtime
// 声明；改为推导后新增入口不会再漏。
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const entryChunks = new Set(['index.d.ts'])
for (const key of Object.keys(pkg.exports)) {
  if (key.startsWith('./') && key !== './package.json') entryChunks.add(`${key.slice(2)}.d.ts`)
}
if (!entryChunks.has('vue.d.ts') || !entryChunks.has('nuxt.d.ts')) {
  console.error('[copy-nuxt-runtime] package.json exports 缺少 vue / nuxt 入口')
  process.exit(1)
}
const sharedTypeChunks = readdirSync(dist)
  .filter((f) => f.endsWith('.d.ts') && !entryChunks.has(f))
  .sort()
if (sharedTypeChunks.length < 1) {
  console.error('[copy-nuxt-runtime] 没有共享类型块，构建产物异常')
  process.exit(1)
}

rmSync(runtimeDir, { recursive: true, force: true })
mkdirSync(composablesDir, { recursive: true })

// 唯一意图来源是 Nuxt composable 的源码入口：编译产物会把整个 core 的私有声明带进来，
// 不能按产物里出现过的 export 推断自动导入面。值与类型分开收集，允许枚举同时保留两种含义。
function readExportWhitelist(source) {
  const values = new Set()
  const types = new Set()
  const exportPattern = /export\s+(type\s+)?\{([\s\S]*?)\}\s+from\s+['"][^'"]+['"]/g
  for (const match of source.matchAll(exportPattern)) {
    const target = match[1] ? types : values
    for (const entry of match[2].split(',')) {
      const name = entry.trim().split(/\s+as\s+/).at(-1)
      if (name) target.add(name)
    }
  }
  if (!values.size && !types.size) throw new Error('[copy-nuxt-runtime] Nuxt composable 入口没有命名导出')
  return { values, types }
}

const runtimeSource = readFileSync(join(root, 'packages/nuxt/src/runtime/composables/index.ts'), 'utf8')
const whitelist = readExportWhitelist(runtimeSource)

/** 把 tsup 产物转成自包含声明：移除 import / 所有转发行，只导出源码白名单中的顶层声明。
 * 未白名单的声明仍保留在文件内（去 export），因为白名单声明的签名可能引用它们；
 * 这样既保持自包含，又不会把 core 内部名注册成 Nuxt 自动导入候选。 */
function toSelfContainedDeclarations(text) {
  const lines = text
    .split('\n')
    .filter((line) => !/^import .* from ['"].*['"];?$/.test(line))
    .filter((line) => !/^export\s+(?:type\s+)?\{/.test(line))
    .map((line) => {
      const declaration = /^(declare\s+(?:const|function|enum|class|namespace)\s+|type\s+|interface\s+)([A-Za-z_$][\w$]*)/.exec(line)
      if (!declaration) return line
      const [, kind, name] = declaration
      const isType = kind.startsWith('type') || kind.startsWith('interface')
      // `export { ThemeAnimationType }` 同时导出值与同名类型；白名单必须保留两种含义。
      const allowed = isType
        ? whitelist.types.has(name) || whitelist.values.has(name)
        : whitelist.values.has(name)
      return allowed ? `export ${line}` : line
    })

  return lines.join('\n').trim()
}

const declarations = [
  '// 自动生成（scripts/copy-nuxt-runtime.mjs）——请勿手改',
  "import type { Ref } from 'vue'",
  '',
  ...sharedTypeChunks.flatMap((f) => [toSelfContainedDeclarations(readFileSync(join(dist, f), 'utf8')), '']),
  toSelfContainedDeclarations(readFileSync(join(dist, 'vue.d.ts'), 'utf8')),
  '',
].join('\n')

const exportedNames = new Set(
  [...declarations.matchAll(/^export\s+(?:declare\s+)?(?:const|function|class|enum|type|interface)\s*([A-Za-z_$][\w$]*)/gm)]
    .map((match) => match[1]),
)
const missingExports = [...whitelist.values, ...whitelist.types].filter((name) => !exportedNames.has(name))
if (missingExports.length) {
  throw new Error(`[copy-nuxt-runtime] 白名单声明未出现在 Nuxt 产物中：${missingExports.join(', ')}`)
}

writeFileSync(join(composablesDir, 'index.d.ts'), declarations)

// 实现同样直接落盘（不做转发，值与类型的解析落在同一模块）；去掉 sourceMappingURL：
// map 不随 runtime 目录发布，留着会让 Vite 反复报 "Failed to load source map"
const vueMjs = readFileSync(join(dist, 'vue.mjs'), 'utf8').replace(/^\/\/# sourceMappingURL=.*$/gm, '')
writeFileSync(join(composablesDir, 'index.mjs'), vueMjs)

console.log('[copy-nuxt-runtime] dist/nuxt-runtime/composables/{index.mjs,index.d.ts} 已就绪（自包含声明）')
