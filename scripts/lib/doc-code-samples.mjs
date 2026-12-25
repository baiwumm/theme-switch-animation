// @ts-check
/**
 * Markdown 文档中「标记代码块」的提取与 Svelte 语法代际纯度检查（P1-03 示例漂移防线）。
 *
 * 为什么不用「自动猜这是 Svelte 4 还是 5」：把代码块和版本标签分离正是原缺陷成因
 * （标题写 Svelte 4+，块里写 Svelte 5 `{@attach}`；另一处又混搭 `use:trigger` + `onclick`）。
 * 约定在代码块前一行放 HTML 注释标记（Markdown 渲染不可见）：
 *   <!-- svelte-doc-sample: 4 -->
 *   ```svelte ... ```
 * 单测校验三份文档的标记块与仓库内 fixture 文件逐字符一致，并跑代际纯度断言。
 */

const MARKER_RE = /^<!--\s*svelte-doc-sample:\s*(\d+)\s*-->\s*$/

/**
 * 提取文档里所有带 `svelte-doc-sample` 标记的 ```svelte 代码块。
 * @param {string} markdown
 * @returns {{ version: number, code: string, line: number }[]}
 */
export function extractMarkedSvelteSamples(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  /** @type {{ version: number, code: string, line: number }[]} */
  const out = []
  for (let i = 0; i < lines.length; i++) {
    const m = MARKER_RE.exec(lines[i])
    if (!m) continue
    let j = i + 1
    while (j < lines.length && lines[j].trim() === '') j++
    if (lines[j]?.trim() !== '```svelte') {
      throw new Error(`第 ${i + 1} 行的 svelte-doc-sample: ${m[1]} 标记后未紧跟 \`\`\`svelte 代码块`)
    }
    const codeLines = []
    let k = j + 1
    while (k < lines.length && lines[k].trim() !== '```') {
      codeLines.push(lines[k])
      k++
    }
    if (k >= lines.length) throw new Error(`第 ${j + 1} 行代码块缺少闭合 \`\`\``)
    out.push({ version: Number.parseInt(m[1], 10), code: codeLines.join('\n'), line: j + 1 })
    i = k
  }
  return out
}

/**
 * 检查 Svelte 代码块语法代际是否纯净、是否使用真实导出（防止 use:trigger 混搭 onclick、
 * 或按错误散文导入不存在的 useThemeAnimation/trigger 独立导出）。
 * @param {string} code
 * @param {4 | 5} version
 * @returns {string[]} 问题列表（空数组 = 通过）
 */
export function findSvelteSampleIssues(code, version) {
  /** @type {string[]} */
  const issues = []
  const mustHave = (needle, label) => {
    if (!code.includes(needle)) issues.push(`缺少 ${label}（${needle}）`)
  }
  const mustNotMatch = (re, label) => {
    if (re.test(code)) issues.push(`混入了不属于该版本的写法：${label}`)
  }

  // 标签名不区分大小写（/i 同时避免 CodeQL js/bad-tag-filter 对 <script 正则的规则误报）
  if (!/<script[\s>]/i.test(code)) issues.push('不是完整 .svelte 组件（缺少 <script>）')
  if (!/from\s+['"]theme-switch-animation\/svelte['"]/.test(code)) {
    issues.push('未从 theme-switch-animation/svelte 导入')
  }
  if (/\b(useThemeAnimation)\b/.test(code)) {
    issues.push('导入了不存在的符号 useThemeAnimation（Svelte 入口导出的是 createThemeAnimation）')
  }
  mustHave('createThemeAnimation', '真实入口函数 createThemeAnimation')
  mustHave('{$isDark', 'store 自动订阅 $isDark')

  if (version === 4) {
    mustHave('use:trigger', 'Svelte 4 action 指令 use:trigger')
    mustHave('on:click={toggleTheme}', 'Svelte 4 事件指令 on:click')
    mustNotMatch(/\bonclick\s*=/, 'DOM 属性 onclick=（Svelte 4 会把函数转成字符串属性，点击无效且类型报错）')
    mustNotMatch(/\{@attach\b/, '{@attach} attachment（Svelte 5.29+ 才有）')
    mustNotMatch(/\bfromAction\b/, 'fromAction（svelte/attachments 仅 Svelte 5.29+ 提供）')
  } else if (version === 5) {
    mustHave('fromAction(trigger)', 'fromAction(trigger)')
    mustHave('{@attach attachTrigger}', '{@attach attachTrigger}')
    mustHave('onclick={toggleTheme}', '事件属性 onclick={toggleTheme}')
    mustNotMatch(/\buse:trigger\b/, 'use:trigger 旧指令（Svelte 5 示例请统一用 attachment，避免 action_deprecated 警告）')
    mustNotMatch(/\son:click\s*=/, 'on:click 旧事件指令（避免 event_directive_deprecated 警告）')
  } else {
    issues.push(`未知示例版本标记：${version}`)
  }

  return issues
}
