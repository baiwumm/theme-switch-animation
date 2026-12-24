import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte'
import { svelteTesting } from '@testing-library/svelte/vite'
import { defineConfig } from 'vitest/config'

// Svelte 测试需要编译 .svelte 宿主并把 resolve.conditions 切到 browser（svelteTesting 的行为）；
// 这个条件会改变其它框架测试的模块解析（实测 React 受控用例 3 条转红），因此拆成独立 project
// 隔离，既有包的测试配置保持原样。
const sveltePlugin = svelte({ configFile: false, preprocess: vitePreprocess() })

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['packages/*/src/**/*.test.{ts,tsx}'],
          exclude: ['packages/svelte/src/**/*.test.{ts,tsx}'],
          // 默认跑在 node 环境（纯几何/字符串逻辑）；需要 DOM 的用例在文件头部声明
          // `// @vitest-environment jsdom`。
          environment: 'node',
          setupFiles: ['./vitest.setup.ts'],
        },
      },
      {
        plugins: [sveltePlugin, svelteTesting()],
        test: {
          name: 'svelte',
          include: ['packages/svelte/src/**/*.test.ts'],
          exclude: ['packages/svelte/src/ssr.test.ts'],
          environment: 'node',
          setupFiles: ['./vitest.setup.ts'],
        },
      },
      {
        // SSR 用例要解析 svelte 的服务端构建（onMount / tick 为 no-op），不能带 browser 条件
        plugins: [sveltePlugin],
        test: {
          name: 'svelte-ssr',
          include: ['packages/svelte/src/ssr.test.ts'],
          environment: 'node',
          setupFiles: ['./vitest.setup.ts'],
        },
      },
      {
        // P1-03：验证据本（scripts/）的判定层与接线都要能回归。这里只跑纯逻辑——
        // lib/ 下的判定函数 + 假 page 库驱动的跨标签场景；真实浏览器只在 `pnpm verify:*` 里跑。
        test: {
          name: 'scripts',
          include: ['scripts/**/*.test.mjs'],
          environment: 'node',
        },
      },
    ],
  },
})
