// 此文件由 scripts/generate-doc-examples.mjs 从 playground 示例 fixture 生成，请勿手改。
// biome-ignore-all format: generated

export type TokenKind = 'kw' | 'str' | 'fn' | 'num' | 'com' | 'pln'

export type Token = { text: string; t: TokenKind }

export type CodeLine = {
  tokens: Token[]
  /** output 行在 tab 切换后逐字打出 */
  output?: boolean
}

export type CodeFramework = 'react' | 'vue' | 'svelte' | 'svelte4' | 'nuxt' | 'next'

export const codeSamples: Record<CodeFramework, CodeLine[]> = {
  react: [
    { tokens: [
            { text: "import", t: "kw" },
            { text: " { ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ", ", t: "pln" },
            { text: "useThemeAnimation", t: "fn" },
            { text: " } ", t: "pln" },
            { text: "from", t: "kw" },
            { text: " ", t: "pln" },
            { text: "'theme-switch-animation/react'", t: "str" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "export", t: "kw" },
            { text: " ", t: "pln" },
            { text: "function", t: "kw" },
            { text: " ", t: "pln" },
            { text: "QuickStartButton", t: "fn" },
            { text: "() {", t: "pln" },
          ] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "const", t: "kw" },
            { text: " { ref, toggleTheme, isDark } = ", t: "pln" },
            { text: "useThemeAnimation", t: "fn" },
            { text: "({", t: "pln" },
          ] },
    { tokens: [
            { text: "    animationType: ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ".", t: "pln" },
            { text: "CIRCLE", t: "fn" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "    duration: ", t: "pln" },
            { text: "750", t: "num" },
            { text: ", ", t: "pln" },
            { text: "// 默认 750ms", t: "com" },
          ] },
    { tokens: [
            { text: "  })", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "return", t: "kw" },
            { text: " (", t: "pln" },
          ] },
    { tokens: [
            { text: "    <button ref={ref} onClick={toggleTheme}>", t: "pln" },
          ] },
    { tokens: [
            { text: "      {isDark ? ", t: "pln" },
            { text: "'🌙'", t: "str" },
            { text: " : ", t: "pln" },
            { text: "'☀️'", t: "str" },
            { text: "}", t: "pln" },
          ] },
    { tokens: [
            { text: "    </button>", t: "pln" },
          ] },
    { tokens: [
            { text: "  )", t: "pln" },
          ] },
    { tokens: [
            { text: "}", t: "pln" },
          ] },
    {
      output: true,
      tokens: [
            { text: "// → 点击触发 750ms 蒙版揭幕；finished 在重渲染后兑现", t: "com" },
          ],
    },
  ],
  vue: [
    { tokens: [
            { text: "<script setup lang=", t: "pln" },
            { text: "\"ts\"", t: "str" },
            { text: ">", t: "pln" },
          ] },
    { tokens: [
            { text: "import", t: "kw" },
            { text: " { ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ", ", t: "pln" },
            { text: "useThemeAnimation", t: "fn" },
            { text: " } ", t: "pln" },
            { text: "from", t: "kw" },
            { text: " ", t: "pln" },
            { text: "'theme-switch-animation/vue'", t: "str" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "const", t: "kw" },
            { text: " { triggerRef, toggleTheme, isDark } = ", t: "pln" },
            { text: "useThemeAnimation", t: "fn" },
            { text: "<", t: "pln" },
            { text: "HTMLButtonElement", t: "fn" },
            { text: ">({", t: "pln" },
          ] },
    { tokens: [
            { text: "  animationType: ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ".", t: "pln" },
            { text: "RIPPLE", t: "fn" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "})", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "const", t: "kw" },
            { text: " ", t: "pln" },
            { text: "setTrigger", t: "fn" },
            { text: " = (el: unknown) => {", t: "pln" },
          ] },
    { tokens: [
            { text: "  triggerRef.value = (el ", t: "pln" },
            { text: "as", t: "kw" },
            { text: " ", t: "pln" },
            { text: "HTMLButtonElement", t: "fn" },
            { text: " | ", t: "pln" },
            { text: "null", t: "kw" },
            { text: ") ?? ", t: "pln" },
            { text: "null", t: "kw" },
          ] },
    { tokens: [
            { text: "}", t: "pln" },
          ] },
    { tokens: [
            { text: "</script>", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "<template>", t: "pln" },
          ] },
    { tokens: [
            { text: "  <button :ref=", t: "pln" },
            { text: "\"setTrigger\"", t: "str" },
            { text: " @click=", t: "pln" },
            { text: "\"toggleTheme\"", t: "str" },
            { text: ">", t: "pln" },
          ] },
    { tokens: [
            { text: "    {{ isDark ? ", t: "pln" },
            { text: "'🌙'", t: "str" },
            { text: " : ", t: "pln" },
            { text: "'☀️'", t: "str" },
            { text: " }}", t: "pln" },
          ] },
    { tokens: [
            { text: "  </button>", t: "pln" },
          ] },
    { tokens: [
            { text: "</template>", t: "pln" },
          ] },
    {
      output: true,
      tokens: [
            { text: "// → 转场回调内 await nextTick()，DOM 更新后才截图", t: "com" },
          ],
    },
  ],
  svelte: [
    { tokens: [
            { text: "<script lang=", t: "pln" },
            { text: "\"ts\"", t: "str" },
            { text: ">", t: "pln" },
          ] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "import", t: "kw" },
            { text: " { fromAction } ", t: "pln" },
            { text: "from", t: "kw" },
            { text: " ", t: "pln" },
            { text: "'svelte/attachments'", t: "str" },
          ] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "import", t: "kw" },
            { text: " { ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ", ", t: "pln" },
            { text: "createThemeAnimation", t: "fn" },
            { text: " } ", t: "pln" },
            { text: "from", t: "kw" },
            { text: " ", t: "pln" },
            { text: "'theme-switch-animation/svelte'", t: "str" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "const", t: "kw" },
            { text: " { trigger, toggleTheme, isDark } = ", t: "pln" },
            { text: "createThemeAnimation", t: "fn" },
            { text: "<", t: "pln" },
            { text: "HTMLButtonElement", t: "fn" },
            { text: ">({", t: "pln" },
          ] },
    { tokens: [
            { text: "    animationType: ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ".", t: "pln" },
            { text: "CIRCLE", t: "fn" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "    reverse: ", t: "pln" },
            { text: "'auto'", t: "str" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "  })", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "const", t: "kw" },
            { text: " attachTrigger = ", t: "pln" },
            { text: "fromAction", t: "fn" },
            { text: "(trigger)", t: "pln" },
          ] },
    { tokens: [
            { text: "</script>", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "<button {@attach attachTrigger} onclick={toggleTheme}>", t: "pln" },
          ] },
    { tokens: [
            { text: "  {$isDark ? ", t: "pln" },
            { text: "'🌙'", t: "str" },
            { text: " : ", t: "pln" },
            { text: "'☀️'", t: "str" },
            { text: "}", t: "pln" },
          ] },
    { tokens: [
            { text: "</button>", t: "pln" },
          ] },
    {
      output: true,
      tokens: [
            { text: "// → Svelte 5.29+：fromAction 转 attachment；isDark 是 store", t: "com" },
          ],
    },
  ],
  svelte4: [
    { tokens: [
            { text: "<script lang=", t: "pln" },
            { text: "\"ts\"", t: "str" },
            { text: ">", t: "pln" },
          ] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "import", t: "kw" },
            { text: " { ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ", ", t: "pln" },
            { text: "createThemeAnimation", t: "fn" },
            { text: " } ", t: "pln" },
            { text: "from", t: "kw" },
            { text: " ", t: "pln" },
            { text: "'theme-switch-animation/svelte'", t: "str" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "const", t: "kw" },
            { text: " { trigger, toggleTheme, isDark } = ", t: "pln" },
            { text: "createThemeAnimation", t: "fn" },
            { text: "({", t: "pln" },
          ] },
    { tokens: [
            { text: "    animationType: ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ".", t: "pln" },
            { text: "CIRCLE", t: "fn" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "    reverse: ", t: "pln" },
            { text: "'auto'", t: "str" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "  })", t: "pln" },
          ] },
    { tokens: [
            { text: "</script>", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "<button use:trigger on:click={toggleTheme}>", t: "pln" },
          ] },
    { tokens: [
            { text: "  {$isDark ? ", t: "pln" },
            { text: "'🌙'", t: "str" },
            { text: " : ", t: "pln" },
            { text: "'☀️'", t: "str" },
            { text: "}", t: "pln" },
          ] },
    { tokens: [
            { text: "</button>", t: "pln" },
          ] },
    {
      output: true,
      tokens: [
            { text: "// → Svelte 4：use:trigger + on:click 指令；$isDark 订阅 store", t: "com" },
          ],
    },
  ],
  nuxt: [
    { tokens: [
            { text: "import", t: "kw" },
            { text: " { ", t: "pln" },
            { text: "defineNuxtConfig", t: "fn" },
            { text: " } ", t: "pln" },
            { text: "from", t: "kw" },
            { text: " ", t: "pln" },
            { text: "'nuxt/config'", t: "str" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "export", t: "kw" },
            { text: " ", t: "pln" },
            { text: "default", t: "kw" },
            { text: " ", t: "pln" },
            { text: "defineNuxtConfig", t: "fn" },
            { text: "({", t: "pln" },
          ] },
    { tokens: [
            { text: "  modules: [", t: "pln" },
            { text: "'theme-switch-animation/nuxt'", t: "str" },
            { text: "],", t: "pln" },
          ] },
    { tokens: [
            { text: "})", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "<script setup lang=", t: "pln" },
            { text: "\"ts\"", t: "str" },
            { text: ">", t: "pln" },
          ] },
    { tokens: [
            { text: "// 组件内零 import，依赖 theme-switch-animation/nuxt 模块的自动导入", t: "com" },
          ] },
    { tokens: [
            { text: "const", t: "kw" },
            { text: " { triggerRef, toggleTheme, isDark } = ", t: "pln" },
            { text: "useThemeAnimation", t: "fn" },
            { text: "<", t: "pln" },
            { text: "HTMLButtonElement", t: "fn" },
            { text: ">({", t: "pln" },
          ] },
    { tokens: [
            { text: "  animationType: ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ".", t: "pln" },
            { text: "RIPPLE", t: "fn" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "})", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "const", t: "kw" },
            { text: " ", t: "pln" },
            { text: "setTrigger", t: "fn" },
            { text: " = (el: unknown) => {", t: "pln" },
          ] },
    { tokens: [
            { text: "  triggerRef.value = (el ", t: "pln" },
            { text: "as", t: "kw" },
            { text: " ", t: "pln" },
            { text: "HTMLButtonElement", t: "fn" },
            { text: " | ", t: "pln" },
            { text: "null", t: "kw" },
            { text: ") ?? ", t: "pln" },
            { text: "null", t: "kw" },
          ] },
    { tokens: [
            { text: "}", t: "pln" },
          ] },
    { tokens: [
            { text: "</script>", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "<template>", t: "pln" },
          ] },
    { tokens: [
            { text: "  <button :ref=", t: "pln" },
            { text: "\"setTrigger\"", t: "str" },
            { text: " @click=", t: "pln" },
            { text: "\"toggleTheme\"", t: "str" },
            { text: ">", t: "pln" },
          ] },
    { tokens: [
            { text: "    {{ isDark ? ", t: "pln" },
            { text: "'🌙'", t: "str" },
            { text: " : ", t: "pln" },
            { text: "'☀️'", t: "str" },
            { text: " }}", t: "pln" },
          ] },
    { tokens: [
            { text: "  </button>", t: "pln" },
          ] },
    { tokens: [
            { text: "</template>", t: "pln" },
          ] },
    {
      output: true,
      tokens: [
            { text: "// → 自动导入面 = 模块实际声明的值与类型", t: "com" },
          ],
    },
  ],
  next: [
    { tokens: [
            { text: "'use client'", t: "str" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "import", t: "kw" },
            { text: " { ", t: "pln" },
            { text: "useTheme", t: "fn" },
            { text: " } ", t: "pln" },
            { text: "from", t: "kw" },
            { text: " ", t: "pln" },
            { text: "'next-themes'", t: "str" },
          ] },
    { tokens: [
            { text: "import", t: "kw" },
            { text: " { ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ", ", t: "pln" },
            { text: "useThemeAnimation", t: "fn" },
            { text: " } ", t: "pln" },
            { text: "from", t: "kw" },
            { text: " ", t: "pln" },
            { text: "'theme-switch-animation/react'", t: "str" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "export", t: "kw" },
            { text: " ", t: "pln" },
            { text: "function", t: "kw" },
            { text: " ", t: "pln" },
            { text: "ControlledThemeToggle", t: "fn" },
            { text: "() {", t: "pln" },
          ] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "const", t: "kw" },
            { text: " { resolvedTheme, ", t: "pln" },
            { text: "setTheme", t: "fn" },
            { text: " } = ", t: "pln" },
            { text: "useTheme", t: "fn" },
            { text: "()", t: "pln" },
          ] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "const", t: "kw" },
            { text: " { ref, toggleTheme, isDark } = ", t: "pln" },
            { text: "useThemeAnimation", t: "fn" },
            { text: "({", t: "pln" },
          ] },
    { tokens: [
            { text: "    animationType: ", t: "pln" },
            { text: "ThemeAnimationType", t: "fn" },
            { text: ".", t: "pln" },
            { text: "CIRCLE", t: "fn" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "    isDark: resolvedTheme === ", t: "pln" },
            { text: "'dark'", t: "str" },
            { text: ",", t: "pln" },
          ] },
    { tokens: [
            { text: "    onChange: (next) => ", t: "pln" },
            { text: "setTheme", t: "fn" },
            { text: "(next ? ", t: "pln" },
            { text: "'dark'", t: "str" },
            { text: " : ", t: "pln" },
            { text: "'light'", t: "str" },
            { text: "),", t: "pln" },
          ] },
    { tokens: [
            { text: "  })", t: "pln" },
          ] },
    { tokens: [] },
    { tokens: [
            { text: "  ", t: "pln" },
            { text: "return", t: "kw" },
            { text: " (", t: "pln" },
          ] },
    { tokens: [
            { text: "    <button ref={ref} onClick={toggleTheme}>", t: "pln" },
          ] },
    { tokens: [
            { text: "      {isDark ? ", t: "pln" },
            { text: "'🌙'", t: "str" },
            { text: " : ", t: "pln" },
            { text: "'☀️'", t: "str" },
            { text: "}", t: "pln" },
          ] },
    { tokens: [
            { text: "    </button>", t: "pln" },
          ] },
    { tokens: [
            { text: "  )", t: "pln" },
          ] },
    { tokens: [
            { text: "}", t: "pln" },
          ] },
    {
      output: true,
      tokens: [
            { text: "// → 库等 next-themes 写完 <html> 再截图；300ms 超时直切", t: "com" },
          ],
    },
  ],
}
