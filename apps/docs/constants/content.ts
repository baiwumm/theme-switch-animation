import {
  DISCUSSIONS_URL,
  FIRST_ISSUES_URL,
  ISSUES_URL,
  NPM_URL,
  REPO_URL,
  SITE_URL,
} from '@/constants/site'

/* ---------------------------------------------------------------- types -- */

export type TokenKind = 'kw' | 'str' | 'fn' | 'num' | 'com' | 'pln'

export type Token = { text: string; t: TokenKind }

export type CodeLine = {
  tokens: Token[]
  /** output 行在 tab 切换后逐字打出 */
  output?: boolean
}

export type FeatureIcon =
  | 'braces'
  | 'sparkles'
  | 'plug-zap'
  | 'link'
  | 'shield'
  | 'sliders'

/* ---------------------------------------------------------------- helpers -- */

const p = (text: string): Token => ({ text, t: 'pln' })
const k = (text: string): Token => ({ text, t: 'kw' })
const f = (text: string): Token => ({ text, t: 'fn' })
const s = (text: string): Token => ({ text, t: 'str' })
const n = (text: string): Token => ({ text, t: 'num' })
const c = (text: string): Token => ({ text, t: 'com' })

const blank: CodeLine = { tokens: [] }

/* ---------------------------------------------------------------- site -- */

/** stars 为 GitHub 实时值（2026-12 查询 = 8）；页面明示「实时」而非样例数 */
export const site = {
  name: 'theme-switch-animation',
  tagline: '主题切换,但作为一场动画',
  version: 'v0.8.0',
  stars: 8,
  license: 'MIT',
  repoUrl: REPO_URL,
  docsUrl: SITE_URL,
  npmUrl: NPM_URL,
}

export const nav = [
  { label: '示例', href: '#sample' },
  { label: '特性', href: '#features' },
  { label: '演示', href: '#gallery' },
  { label: '文档', href: '#docs' },
  { label: '更新日志', href: '#changelog' },
  { label: 'FAQ', href: '#faq' },
]

/* ---------------------------------------------------------------- hero -- */

export const hero = {
  eyebrow: '开源 · MIT · 零运行时依赖 · VIEW TRANSITIONS',
  titleLines: ['theme-switch-', 'animation'],
  pitch:
    '主题切换,但作为一场动画演出:新主题以蒙版揭开的姿态盖过旧主题——圆形扩散、几何形状、百叶窗、涟漪、时钟扇扫、双开门。15 种蒙版,一套 API,五个框架入口。',
  install: 'npm i theme-switch-animation',
  caption:
    'ESM · Node 18+ · 零运行时依赖 · Chrome/Edge 111+ · Safari 18+ · Firefox 144+',
  primary: { label: '试玩 15 种动画', href: '#gallery' },
  secondary: { label: 'GitHub 仓库', href: REPO_URL },
}

/* ---------------------------------------------------------------- code -- */

export type CodeFramework = 'react' | 'vue' | 'svelte' | 'nuxt' | 'next'

export const codePanel = {
  title: 'theme-switch-animation · 60 秒上手',
  caption: '同一份 options 对象 · 五个入口',
  tabs: [
    { id: 'react', label: 'React' },
    { id: 'vue', label: 'Vue' },
    { id: 'svelte', label: 'Svelte' },
    { id: 'nuxt', label: 'Nuxt' },
    { id: 'next', label: 'Next.js' },
  ] satisfies { id: CodeFramework; label: string }[],
  samples: {
    react: [
      {
        tokens: [
          k('import'),
          p(' { '),
          f('ThemeAnimationType'),
          p(', '),
          f('useThemeAnimation'),
          p(' } '),
          k('from'),
          s(" 'theme-switch-animation/react'"),
        ],
      },
      blank,
      {
        tokens: [
          k('const'),
          p(' { ref, toggleTheme, isDark, finished } = '),
          f('useThemeAnimation'),
          p('({'),
        ],
      },
      {
        tokens: [
          p('  animationType: '),
          f('ThemeAnimationType'),
          p('.'),
          n('CIRCLE'),
          p(','),
        ],
      },
      { tokens: [p('  duration: '), n('750'), p(', '), c('// 默认 750ms')] },
      { tokens: [p('})')] },
      blank,
      {
        tokens: [k('return'), p(' <button ref={ref} onClick={toggleTheme}>')],
      },
      { tokens: [p('  {isDark ? '), s("'🌙'"), p(' : '), s("'☀️'"), p('}')] },
      { tokens: [p('</button>')] },
      {
        output: true,
        tokens: [c('// → finished 兑现,本次 750ms 揭幕正式落幕')],
      },
    ] satisfies CodeLine[],
    vue: [
      {
        tokens: [
          k('import'),
          p(' { '),
          f('ThemeAnimationType'),
          p(', '),
          f('useThemeAnimation'),
          p(' } '),
          k('from'),
          s(" 'theme-switch-animation/vue'"),
        ],
      },
      blank,
      {
        tokens: [
          k('const'),
          p(' { triggerRef, toggleTheme, isDark } = '),
          f('useThemeAnimation'),
          p('<'),
          f('HTMLButtonElement'),
          p('>({'),
        ],
      },
      {
        tokens: [
          p('  animationType: '),
          f('ThemeAnimationType'),
          p('.'),
          n('RIPPLE'),
          p(','),
        ],
      },
      { tokens: [p('})')] },
      { tokens: [c('// 模板 ref 需函数桥接,写入 triggerRef.value')] },
      {
        tokens: [
          p('<button :ref='),
          s('"setTrigger"'),
          p(' @click='),
          s('"toggleTheme"'),
          p('>'),
        ],
      },
      {
        tokens: [p('  {{ isDark ? '), s("'🌙'"), p(' : '), s("'☀️'"), p(' }}')],
      },
      { tokens: [p('</button>')] },
      {
        output: true,
        tokens: [c('// → 转场回调内 await nextTick(),DOM 更新后才截图')],
      },
    ] satisfies CodeLine[],
    svelte: [
      {
        tokens: [
          k('import'),
          p(' { '),
          f('createThemeAnimation'),
          p(', '),
          f('ThemeAnimationType'),
          p(' } '),
          k('from'),
          s(" 'theme-switch-animation/svelte'"),
        ],
      },
      blank,
      {
        tokens: [
          k('const'),
          p(' { trigger, toggleTheme, isDark } = '),
          f('createThemeAnimation'),
          p('({'),
        ],
      },
      {
        tokens: [
          p('  animationType: '),
          f('ThemeAnimationType'),
          p('.'),
          n('CIRCLE'),
          p(','),
        ],
      },
      { tokens: [p('  reverse: '), s("'auto'"), p(',')] },
      { tokens: [p('})')] },
      blank,
      {
        tokens: [p('<button use:trigger onclick={toggleTheme}>')],
      },
      { tokens: [p('  {$isDark ? '), s("'🌙'"), p(' : '), s("'☀️'"), p('}')] },
      { tokens: [p('</button>')] },
      {
        output: true,
        tokens: [c('// → trigger 是 action;isDark 是 Readable store')],
      },
    ] satisfies CodeLine[],
    nuxt: [
      { tokens: [c('// nuxt.config.ts —— 注册模块即可')] },
      { tokens: [p('modules: ['), s("'theme-switch-animation/nuxt'"), p(']')] },
      blank,
      { tokens: [c('// 组件内零 import,自动导入自带完整类型提示')] },
      {
        tokens: [
          k('const'),
          p(' { triggerRef, toggleTheme, isDark } = '),
          f('useThemeAnimation'),
          p('({'),
        ],
      },
      {
        tokens: [
          p('  animationType: '),
          f('ThemeAnimationType'),
          p('.'),
          n('RIPPLE'),
          p(','),
        ],
      },
      { tokens: [p('})')] },
      blank,
      {
        tokens: [
          p('<button :ref='),
          s('"setTrigger"'),
          p(' @click='),
          s('"toggleTheme"'),
          p('>'),
        ],
      },
      {
        tokens: [p('  {{ isDark ? '), s("'🌙'"), p(' : '), s("'☀️'"), p(' }}')],
      },
      { tokens: [p('</button>')] },
      {
        output: true,
        tokens: [c('// → 自动导入面 = 模块实际声明的值与类型')],
      },
    ] satisfies CodeLine[],
    next: [
      { tokens: [c("'use client' // app/theme-toggle.tsx")] },
      {
        tokens: [
          k('import'),
          p(' { '),
          f('useTheme'),
          p(' } '),
          k('from'),
          s(" 'next-themes'"),
        ],
      },
      {
        tokens: [
          k('import'),
          p(' { '),
          f('useThemeAnimation'),
          p(', '),
          f('ThemeAnimationType'),
          p(' } '),
          k('from'),
          s(" 'theme-switch-animation/react'"),
        ],
      },
      blank,
      {
        tokens: [
          k('const'),
          p(' { resolvedTheme, setTheme } = '),
          f('useTheme'),
          p('()'),
        ],
      },
      {
        tokens: [
          k('const'),
          p(' { ref, toggleTheme, isDark } = '),
          f('useThemeAnimation'),
          p('({'),
        ],
      },
      {
        tokens: [
          p('  animationType: '),
          f('ThemeAnimationType'),
          p('.'),
          n('CIRCLE'),
          p(','),
        ],
      },
      {
        tokens: [p('  isDark: resolvedTheme === '), s("'dark'"), p(',')],
      },
      {
        tokens: [
          p('  onChange: (next) => '),
          f('setTheme'),
          p('(next ? '),
          s("'dark'"),
          p(' : '),
          s("'light'"),
          p('),'),
        ],
      },
      { tokens: [p('})')] },
      {
        output: true,
        tokens: [c('// → 库等 next-themes 写完 <html> 再截图;300ms 超时直切')],
      },
    ] satisfies CodeLine[],
  },
}

export const quickPoints = [
  '蒙版是合成器动画的 mask 图层——没有 rAF 循环,主线程零负担。',
  '不支持 View Transitions / SSR / prefers-reduced-motion:直切,状态永远正确。',
  '受控模式:主题状态留给 next-themes / @nuxtjs/color-mode,库只管动画。',
]

/* ---------------------------------------------------------------- features -- */

export const features: {
  icon: FeatureIcon
  title: string
  copy: string
}[] = [
  {
    icon: 'braces',
    title: '一套核心,五种入口',
    copy: '框架无关的 TypeScript 核心,加 React / Vue / Svelte 适配层、Next.js 受控示例与 Nuxt 自动导入模块——同一份 options 对象走遍五家。',
  },
  {
    icon: 'sparkles',
    title: '15 种蒙版,11 种可反向',
    copy: '圆形、几何形状、百叶窗、扫描、格子、涟漪、扇形、双开门;direction / easing / slatWidth 等参数可调,11 个类型支持 reverse 反向揭开。',
  },
  {
    icon: 'plug-zap',
    title: '受控模式',
    copy: '不独占主题状态:isDark 与 onChange 直通 next-themes、@nuxtjs/color-mode;外部系统 300ms 未写完 DOM 就跳过动画直切,状态永远正确。',
  },
  {
    icon: 'link',
    title: '多实例与跨标签页同步',
    copy: '非受控模式下所有实例的 isDark 以 html 暗色类为事实源镜像,其它标签页经 storage 事件同步——一个页面随便挂几个切换按钮。',
  },
  {
    icon: 'shield',
    title: '降级,永不失效',
    copy: '没有 View Transitions、没有 DOM、系统开启减少动态效果:动画被跳过,主题状态照常切换。降的是动效,不是功能。',
  },
  {
    icon: 'sliders',
    title: '缓动原样透传',
    copy: '任意 cubic-bezier 与 linear() 缓动直接可用;不支持 linear() 的旧引擎自动以双 animation 声明降级,观感不打折。',
  },
]

/* ---------------------------------------------------------------- counters -- */

/** 全部是可查证的事实(README / package.json),不放样例数字 */
export const counters = [
  { value: 15, suffix: '', caption: '动画类型' },
  { value: 11, suffix: '', caption: '类型支持 reverse' },
  { value: 5, suffix: '', caption: '框架入口' },
  { value: 0, suffix: '', caption: '运行时依赖' },
]

/* ---------------------------------------------------------------- humans -- */

export const humans = [
  { initials: 'BW', name: 'baiwumm', role: '作者 · 蒙版几何与像素级验收' },
  { initials: 'DB', name: 'dependabot[bot]', role: '依赖保鲜,永不抱怨' },
]

export const humansMeta = {
  eyebrow: 'MAINTAINED BY HUMANS',
  title: '蒙版背后的两个人。',
  note: '一个人 + 一只机器人:单人维护,社区共建欢迎随时加入。',
  issues: {
    text: '文档与 playground 都是友好的起点,first issue 随时欢迎。',
    linkLabel: '逛逛 Issues',
    href: FIRST_ISSUES_URL,
  },
}

/* ---------------------------------------------------------------- docs -- */

export const docs = {
  eyebrow: 'DOCS',
  title: 'Docs',
  line: '一份 README,五个 playground,没有营销页。',
  toc: [
    { label: '快速开始', minutes: '3 min' },
    { label: '动画类型一览', minutes: '6 min' },
    { label: 'Options 全表', minutes: '4 min' },
    { label: '受控模式接线', minutes: '5 min' },
    { label: '多实例与跨标签页', minutes: '3 min' },
  ],
  cta: { label: '打开 GitHub README', href: REPO_URL },
}

/* ---------------------------------------------------------------- community -- */

export const community = {
  title: 'Community',
  line: '问题、想法、show & tell,都在 Discussions。',
  tiers: [
    {
      name: '欢迎帖',
      price: '起点',
      perk: '从双语欢迎帖认识项目与社区',
      href: DISCUSSIONS_URL,
    },
    {
      name: 'Issues',
      price: '反馈',
      perk: 'Bug 与 feature 请求都走这里',
      href: ISSUES_URL,
    },
    {
      name: 'First issue',
      price: '共建',
      perk: '文档与 playground 是友好的起点',
      href: FIRST_ISSUES_URL,
    },
  ],
}

/* ---------------------------------------------------------------- changelog -- */

export const changelog = {
  eyebrow: 'CHANGELOG',
  title: '最近的版本。',
  entries: [
    {
      version: 'v0.8.0',
      kind: 'minor' as const,
      summary: 'Svelte 4+ 适配器',
      body: 'theme-switch-animation/svelte:导出 createThemeAnimation(store + action),转场回调内 await tick();支持非受控与受控模式,isDark 接受布尔或 Readable<boolean> store。',
    },
    {
      version: 'v0.7.1',
      kind: 'patch' as const,
      summary: '健壮性与解析兼容批次',
      body: 'duration / animationType / easing 非法输入静默回落默认值;受控模式主题同步观察范围收紧;blur 蒙版缓存加 64 条 LRU 上限;四个子路径补 default 条件,兼容 CJS 与 node10 解析。',
    },
    {
      version: 'v0.7.0',
      kind: 'minor' as const,
      summary: 'reverse 接入面 9 → 11',
      body: '反向揭开补接 TRIANGLE 与 HEXAGON(凸多边形洞向触发点收拢),reverse 覆盖 11 个类型;auto 档跟随切换方向——切暗正向展开,切亮反向收起。',
    },
  ],
  closing: '更早的条目都在 CHANGELOG.md——semver 排序,没有戏剧性。',
}

/* ---------------------------------------------------------------- footer -- */

export const footer = {
  line: 'MIT 许可。拿去用,改坏了不赔。',
  community: [
    { label: '仓库', href: REPO_URL },
    { label: 'Issues', href: ISSUES_URL },
    { label: 'Discussions', href: DISCUSSIONS_URL },
    { label: 'npm', href: NPM_URL },
  ],
  note: `★ ${site.stars} · baiwumm 在发版间隙维护。`,
  bottom: `© ${new Date().getFullYear()} baiwumm · MIT License`,
  credit: {
    label: '视觉模板 open-source-project-homepage',
    href: 'https://vibefather.ai/t/open-source-project-homepage',
  },
}
