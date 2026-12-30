// @ts-check
import js from '@eslint/js'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/coverage/**',
      '**/.next/**',
      '**/.nuxt/**',
      '**/.output/**',
      // gitignore 的本地验收证据/输出目录不会被 ESLint flat config 自动忽略：
      // 探针脚本、解包产物与临时工具链一旦留在本地，直接 `pnpm lint` 会误报上千条（与 .gitignore 同步维护）。
      'scripts/.verify-engine-out/**',
      'scripts/.blur-coverage-out/**',
      'scripts/.verify-evidence/**',
      'scripts/.acceptance-chrome-profile/**',
      // 文档站自带 Biome 工具链（apps/docs/biome.json），不进根 eslint
      'apps/docs/**',
      // Vue SFC 由各 playground 的 vue-tsc 覆盖；根 eslint 未配置 vue parser
      '**/*.vue',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // CDP 验收脚本与 playground 的 Node 脚本：跑在 Node 22+（内置 fetch / WebSocket），声明其全局
    files: ['scripts/**/*.mjs', 'playgrounds/*/scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        URL: 'readonly',
        WebSocket: 'readonly',
        performance: 'readonly',
      },
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.mts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
)
