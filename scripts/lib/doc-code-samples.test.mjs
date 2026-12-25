import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { extractMarkedSvelteSamples, findSvelteSampleIssues } from './doc-code-samples.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const readNormalized = (rel) => readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n').trimEnd()

const svelte4Fixture = readNormalized('playgrounds/svelte/examples-svelte4/quick-start.svelte')
const svelte5Fixture = readNormalized('playgrounds/svelte/src/examples/quick-start.svelte')

// pnpm 严格 node_modules：经 svelte playground 的 package.json 解析它已声明的 svelte/compiler（5.63）
const svelteCompiler = createRequire(join(ROOT, 'playgrounds/svelte/package.json'))('svelte/compiler')

const DOC_FILES = ['README.md', 'docs/README.zh-CN.md', 'docs/requirements.md']

describe('文档 Svelte 代码块与真实 fixture 同步（P1-03 漂移防线）', () => {
  for (const rel of DOC_FILES) {
    it(`${rel} 的标记代码块与 fixture 逐字符一致、代际纯净且可被编译器解析`, () => {
      const samples = extractMarkedSvelteSamples(readNormalized(rel))
      expect(samples.map((s) => s.version).sort()).toEqual([4, 5])

      for (const sample of samples) {
        const expectedFixture = sample.version === 4 ? svelte4Fixture : svelte5Fixture
        expect(sample.code, `${rel}:${sample.line} 代码块须与对应 fixture 完全一致`).toBe(expectedFixture)
        const issues = findSvelteSampleIssues(sample.code, /** @type {4 | 5} */ (sample.version))
        expect(issues, `${rel}:${sample.line}`).toEqual([])
        expect(() =>
          svelteCompiler.compile(sample.code, { filename: `DocSample${sample.version}.svelte`, generate: 'client' }),
        ).not.toThrow()
      }
    })
  }

  it('两个 fixture 本身均通过代际纯度与编译器检查', () => {
    expect(findSvelteSampleIssues(svelte4Fixture, 4)).toEqual([])
    expect(findSvelteSampleIssues(svelte5Fixture, 5)).toEqual([])
    // 标签名大小写不敏感：<SCRIPT> 也应识别为完整组件脚本块（对应 CodeQL js/bad-tag-filter）
    expect(findSvelteSampleIssues(svelte4Fixture.replace('<script lang="ts">', '<SCRIPT lang="ts">'), 4)).toEqual([])
    expect(() => svelteCompiler.compile(svelte4Fixture, { filename: 'Q4.svelte', generate: 'dom' })).not.toThrow()
    expect(() => svelteCompiler.compile(svelte5Fixture, { filename: 'Q5.svelte', generate: 'client' })).not.toThrow()
  })

  it('负向：能识别 use:trigger + onclick 混搭、on:click 混入 Svelte 5、不存在的导出', () => {
    const mixed4 = svelte4Fixture.replace('use:trigger on:click={toggleTheme}', 'use:trigger onclick={toggleTheme}')
    expect(findSvelteSampleIssues(mixed4, 4).length).toBeGreaterThan(0)

    const mixed5 = svelte5Fixture.replace('onclick={toggleTheme}', 'on:click={toggleTheme}')
    expect(findSvelteSampleIssues(mixed5, 5).length).toBeGreaterThan(0)

    const wrongImport = svelte4Fixture.replace(
      "import { ThemeAnimationType, createThemeAnimation } from 'theme-switch-animation/svelte'",
      "import { useThemeAnimation, trigger } from 'theme-switch-animation/svelte'",
    )
    expect(findSvelteSampleIssues(wrongImport, 4).join('\n')).toContain('useThemeAnimation')
  })

  it('负向：标记后未紧跟 ```svelte 代码块或缺闭合围栏会抛错而非静默跳过', () => {
    expect(() => extractMarkedSvelteSamples('<!-- svelte-doc-sample: 4 -->\n```ts\nconst a = 1\n```')).toThrow()
    expect(() => extractMarkedSvelteSamples('<!-- svelte-doc-sample: 4 -->\n```svelte\n<button/>')).toThrow()
  })
})
