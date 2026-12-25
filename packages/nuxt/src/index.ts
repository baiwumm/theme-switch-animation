import type { NuxtModule } from '@nuxt/schema'
import * as kit from '@nuxt/kit'

const { addImportsDir, addTemplate, createResolver, defineNuxtModule } = kit

/**
 * 全局类型模板内容（原生 `addTypeTemplate` 与 kit <3.5.4 的 `addTemplate` 兼容路径共用同一来源，
 * 避免两条路径产出的声明漂移）。
 */
function getGlobalTypesContents(): string {
  return [
    '// 自动生成（theme-switch-animation/nuxt 模块）——请勿手改',
    // ThemeAnimationType / ThemeAnimationDirection 既是常量对象又是同名类型：自动导入只给值含义，这里补类型含义
    'declare global {',
    "  type ThemeAnimationType = import('theme-switch-animation/vue').ThemeAnimationType",
    "  type ThemeAnimationDirection = import('theme-switch-animation/vue').ThemeAnimationDirection",
    // ThemeAnimationCellShape 是纯类型选项（QR_GRID 的 cellShape），自动导入覆盖不到，同样补上
    "  type ThemeAnimationCellShape = import('theme-switch-animation/vue').ThemeAnimationCellShape",
    '}',
    'export {}',
    '',
  ].join('\n')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * 与 kit `addTypeTemplate` 对齐的 `vite.vue.script.globalTypeFiles` 合并：
 * Vue `<script setup>` 的类型宏（如 `defineProps<{ type: ThemeAnimationType }>`）依赖该列表解析全局类型文件。
 */
function mergeViteGlobalTypeFile(viteOptions: unknown, dst: string): void {
  if (!isRecord(viteOptions)) return
  const vue = isRecord(viteOptions.vue) ? viteOptions.vue : (viteOptions.vue = {})
  const script = isRecord(vue.script) ? vue.script : (vue.script = {})
  const current = Array.isArray(script.globalTypeFiles)
    ? script.globalTypeFiles.filter((value): value is string => typeof value === 'string')
    : []
  if (!current.includes(dst)) current.push(dst)
  script.globalTypeFiles = current
}

/**
 * `addTypeTemplate` 是 `@nuxt/kit` **3.5.4** 才补上的命名导出（peer 声明却是 `>=3`）。
 * 静态 `import { addTypeTemplate }` 在 3.0.0–3.5.3 上会让 ESM 链接阶段直接抛
 * "does not provide an export named 'addTypeTemplate'"，整个模块入口不可用——
 * 2026-12-24 的最低版本矩阵（scripts/verify-minimum-versions.mjs，kit@3.0.0）实测到的真实缺陷。
 * 因此保留命名空间访问 + 运行时分支：早期 3.x 走 `addTemplate` + `prepare:types` 兼容注册。
 */
const addTypeTemplate: typeof kit.addTypeTemplate | undefined = kit.addTypeTemplate

/**
 * theme-switch-animation 的 Nuxt 模块（§6.3）。
 *
 * 值导出（`useThemeAnimation` / `ThemeAnimationType` / `THEME_STORAGE_KEY`）与类型导出
 * （`ThemeAnimationOptions` / `UseThemeAnimationOptions` / `UseThemeAnimationResult` /
 * `ThemeAnimationDirection` / `ResolvedAnimationOptions`）由 `dist/nuxt-runtime/composables`
 * 目录扫描提供（其 `index.d.ts` 是构建期生成的自包含声明，见 scripts/copy-nuxt-runtime.mjs）。
 *
 * 两点实现约束（均为实测所得，勿轻易改动）：
 * 1. 不用 `addImports()` 补类型：它会把 import source 写进 Vite 配置，触发依赖重优化，
 *    引发 Nuxt 自身 `#app-manifest` 别名解析失败的 Pre-transform error。
 * 2. `ThemeAnimationType` 既是值（`ThemeAnimationType.CIRCLE`）又是同名类型（`animationType: ThemeAnimationType`），
 *    而 unimport 对自动导入的值只生成 `const X: typeof import(...)['X']`（仅值含义），用 addImports({type:true})
 *    补类型又会变成仅类型含义（TS1362：值用法报错）。因此这里用 addTypeTemplate 补一个**全局类型别名**——
 *    TS 的值/类型命名空间相互独立，全局 `type` 与自动导入的全局 `const` 自然合并，两种用法同时可用。
 */
// 显式注解返回类型：defineNuxtModule 的推断类型引用 pnpm 虚拟路径下的 @nuxt/schema，
// 会导致 dts 不可移植（TS2742）；模块无选项，统一标注为 NuxtModule。
const module: NuxtModule = defineNuxtModule({
  meta: {
    name: 'theme-switch-animation',
    configKey: 'themeSwitchAnimation',
  },
  setup(_options, nuxt) {
    const { resolve } = createResolver(import.meta.url)
    // 发布产物 dist/nuxt.mjs 与 dist/nuxt-runtime/ 同级；addImportsDir 指向目录而非单文件（§4）
    addImportsDir(resolve('./nuxt-runtime/composables'))

    // 同名类型的全局补充（见上文约束 2）；类型从包公开子路径取，保持与 dist 类型单一来源。
    // kit >= 3.5.4 走官方 addTypeTemplate（内部同样写 build.templates 并挂 prepare:types）；
    // kit 3.0.0–3.5.3 用同一版本的 addTemplate + prepare:types hook 复刻官方步骤（kit 3.0 已具备这两个 API），
    // 不再跳过全局类型，使「仅加 modules 即可免 import 使用全部类型」在 @nuxt/kit >=3 全区间成立。
    if (typeof addTypeTemplate === 'function') {
      addTypeTemplate({
        filename: 'types/theme-switch-animation.d.ts',
        getContents: getGlobalTypesContents,
      })
    } else {
      const template = addTemplate({
        filename: 'types/theme-switch-animation.d.ts',
        getContents: getGlobalTypesContents,
      })
      nuxt.hook('prepare:types', (payload) => {
        payload.references = payload.references ?? []
        if (!payload.references.some((ref) => 'path' in ref && ref.path === template.dst)) {
          payload.references.push({ path: template.dst })
        }
      })
      mergeViteGlobalTypeFile(nuxt.options.vite, template.dst)
    }
  },
})

export default module
