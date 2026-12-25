import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * 模块入口对 kit 版本差异的两条分支（原生 addTypeTemplate vs kit 3.0.0–3.5.3 的 addTemplate 回退）
 * 必须产出完全一致的全局类型声明，且回退路径完整复刻官方 prepare:types references 与
 * vite.vue.script.globalTypeFiles 注册（契约：@nuxt/kit >=3 全区间全局类型免 import，requirements §9-9）。
 */

type ModuleDefinition = {
  setup: (options: Record<string, unknown>, nuxt: Record<string, unknown>) => void | Promise<void>
}

type MockKitHarness = {
  addTypeTemplate?: ReturnType<typeof vi.fn>
  addTemplate: ReturnType<typeof vi.fn>
  addImportsDir: ReturnType<typeof vi.fn>
  hookHandlers: Array<(payload: { references?: Array<{ path: string }> }) => void>
  nuxt: {
    hook: (name: string, fn: (payload: { references?: Array<{ path: string }> }) => void) => void
    options: { vite?: Record<string, unknown> }
  }
  loadModule: () => Promise<ModuleDefinition>
}

const TEMPLATE_DST = '/fake/project/.nuxt/types/theme-switch-animation.d.ts'

function createHarness(withNativeAddTypeTemplate: boolean): MockKitHarness {
  const hookHandlers: Array<(payload: { references?: Array<{ path: string }> }) => void> = []
  const nuxt = {
    hook(name: string, fn: (payload: { references?: Array<{ path: string }> }) => void) {
      if (name === 'prepare:types') hookHandlers.push(fn)
    },
    options: { vite: {} as Record<string, unknown> },
  }
  const addTemplate = vi.fn(() => ({
    filename: 'types/theme-switch-animation.d.ts',
    dst: TEMPLATE_DST,
    getContents: () => '',
  }))
  const addImportsDir = vi.fn()
  const addTypeTemplate = withNativeAddTypeTemplate ? vi.fn() : undefined

  return {
    addTypeTemplate,
    addTemplate,
    addImportsDir,
    hookHandlers,
    nuxt,
    async loadModule() {
      vi.resetModules()
      vi.doMock('@nuxt/kit', () => ({
        addImportsDir,
        addTemplate,
        createResolver: () => ({ resolve: (p: string) => `/fake/dist/${p.replace(/^\.\//, '')}` }),
        defineNuxtModule: (def: unknown) => def,
        // vitest mock 代理对「key 不存在」的访问会直接抛错，显式给 undefined 模拟真实 namespace 的缺失导出语义
        addTypeTemplate: addTypeTemplate ?? undefined,
      }))
      const imported = (await import('./index')) as unknown as { default: ModuleDefinition }
      return imported.default
    },
  }
}

describe('nuxt module setup：全局类型注册双分支', () => {
  beforeEach(() => {
    vi.doUnmock('@nuxt/kit')
  })

  it('kit >= 3.5.4（有原生 addTypeTemplate）：走原生模板，不走兼容 hook', async () => {
    const h = createHarness(true)
    const mod = await h.loadModule()
    await mod.setup({}, h.nuxt as unknown as Record<string, unknown>)

    expect(h.addImportsDir).toHaveBeenCalledTimes(1)
    expect(h.addImportsDir.mock.calls[0][0]).toBe('/fake/dist/nuxt-runtime/composables')
    expect(h.addTypeTemplate).toHaveBeenCalledTimes(1)
    expect(h.addTemplate).not.toHaveBeenCalled()
    expect(h.hookHandlers).toHaveLength(0)

    const call = h.addTypeTemplate!.mock.calls[0][0] as { filename: string; getContents: () => string }
    expect(call.filename).toBe('types/theme-switch-animation.d.ts')
    for (const name of ['ThemeAnimationType', 'ThemeAnimationDirection', 'ThemeAnimationCellShape']) {
      expect(call.getContents()).toContain(`type ${name} =`)
    }
  })

  it('kit < 3.5.4（无 addTypeTemplate）：addTemplate + prepare:types + vite.globalTypeFiles 完整回退，模板内容与原生一致', async () => {
    const nativeHarness = createHarness(true)
    const nativeMod = await nativeHarness.loadModule()
    await nativeMod.setup({}, nativeHarness.nuxt as unknown as Record<string, unknown>)
    const nativeContent = (nativeHarness.addTypeTemplate!.mock.calls[0][0] as { getContents: () => string }).getContents()

    const h = createHarness(false)
    const mod = await h.loadModule()
    // 无全局 addTypeTemplate 导出时不应打印“已跳过类型”警告（修复后不再降级）
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await mod.setup({}, h.nuxt as unknown as Record<string, unknown>)
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      warnSpy.mockRestore()
    }

    expect(h.addTemplate).toHaveBeenCalledTimes(1)
    const templateArg = h.addTemplate.mock.calls[0][0] as { filename: string; getContents: () => string }
    expect(templateArg.filename).toBe('types/theme-switch-animation.d.ts')
    expect(templateArg.getContents()).toBe(nativeContent)

    // prepare:types hook 把模板 dst 注入 references，且重复触发幂等（不重复 push）
    expect(h.hookHandlers).toHaveLength(1)
    const payload: { references?: Array<{ path: string }> } = { references: [] }
    h.hookHandlers[0](payload)
    h.hookHandlers[0](payload)
    expect(payload.references).toEqual([{ path: TEMPLATE_DST }])

    // 兼容 references 字段缺省的载荷
    const barePayload: { references?: Array<{ path: string }> } = {}
    h.hookHandlers[0](barePayload)
    expect(barePayload.references).toEqual([{ path: TEMPLATE_DST }])

    // vite.vue.script.globalTypeFiles 同步登记（与 kit 原生 addTypeTemplate 行为对齐）
    const viteVue = h.nuxt.options.vite?.vue as { script: { globalTypeFiles: string[] } }
    expect(viteVue.script.globalTypeFiles).toEqual([TEMPLATE_DST])
  })
})
