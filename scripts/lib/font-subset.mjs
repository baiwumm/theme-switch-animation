/**
 * 字体子集与 `unicode-range` 处理的纯函数工具（与 fs/git 副作用解耦，供单测直接覆盖）。
 *
 * 口径来源：2026-12-24 字体子集瘦身（v1.29）——保留上游字体自带的全部非汉字字形
 * （ASCII / 拉丁符号 / 中文标点 / 全角字符），汉字只保留站点构建产物实际用到的字。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** CJK 汉字区间：扩展 A (3400–4DBF) + 基本区 (4E00–9FFF) + 兼容汉字 (F900–FAFF)。
 * 不含 U+3000 等中文标点——上游字体本身不含 U+3000，强查会误报。 */
export function isCjkCodepoint(cp) {
  return (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0xf900 && cp <= 0xfaff)
}

export function formatCodepoint(cp) {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`
}

/** 提取文本里的全部汉字码点（按码点升序去重；for...of 按 Unicode code point 迭代，正确处理代理对）。 */
export function extractCjkCodepoints(text) {
  const set = new Set()
  for (const ch of text) {
    const cp = ch.codePointAt(0)
    if (isCjkCodepoint(cp)) set.add(cp)
  }
  return [...set].sort((a, b) => a - b)
}

export function listFilesRecursive(dir, predicate = () => true, out = []) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      listFilesRecursive(full, predicate, out)
    } else if (entry.isFile() && predicate(full, entry.name)) {
      out.push(full)
    }
  }
  return out.sort()
}

/**
 * 收集静态导出 `out` 中用户能看到的文本来源：
 * - 全部 `.html`（含嵌套路由）与 `.txt`（Next 预取 RSC payload）
 * - `_next/` 下 `.js`（客户端文案/词典）与 `.css`（伪元素 content 文案）
 */
export function collectSiteTextFromOut(outDir) {
  const files = listFilesRecursive(outDir, (full, name) => {
    if (/\.(html|txt)$/i.test(name)) return true
    if (full.replace(/\\/g, '/').includes('/_next/') && /\.(js|css)$/i.test(name)) return true
    return false
  })
  return {
    files,
    text: files.map((f) => readFileSync(f, 'utf8')).join('\n'),
  }
}

/** 解析 CSS 中第一个 `unicode-range:` 声明，返回排序合并后的 [start, end][] 区间数组。 */
export function parseUnicodeRanges(cssText) {
  const match = /unicode-range\s*:\s*([\s\S]*?);/.exec(cssText)
  if (!match) throw new Error('CSS 中未找到 unicode-range 声明')
  const intervals = []
  for (const rawItem of match[1].split(',')) {
    const item = rawItem.trim()
    if (!item) continue
    const m = /^U\+([0-9A-Fa-f?]+)(?:-([0-9A-Fa-f]+))?$/i.exec(item)
    if (!m) throw new Error(`无法解析的 unicode-range 项: "${item}"`)
    const hex = m[1]
    if (hex.includes('?')) {
      const start = Number.parseInt(hex.replace(/\?/g, '0'), 16)
      const end = Number.parseInt(hex.replace(/\?/g, 'f'), 16)
      intervals.push([start, end])
    } else {
      const start = Number.parseInt(hex, 16)
      const end = m[2] ? Number.parseInt(m[2], 16) : start
      if (end < start) throw new Error(`unicode-range 区间起止颠倒: "${item}"`)
      intervals.push([start, end])
    }
  }
  intervals.sort((a, b) => a[0] - b[0])
  return mergeIntervals(intervals)
}

export function mergeIntervals(intervals) {
  const merged = []
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1] + 1) {
      last[1] = Math.max(last[1], end)
    } else {
      merged.push([start, end])
    }
  }
  return merged
}

/** 将升序码点数组压缩为连续区间数组 [start, end][]。 */
export function codepointsToIntervals(sortedCodepoints) {
  const cps = [...new Set(sortedCodepoints)].sort((a, b) => a - b)
  const intervals = []
  for (const cp of cps) {
    const last = intervals[intervals.length - 1]
    if (last && cp === last[1] + 1) last[1] = cp
    else intervals.push([cp, cp])
  }
  return intervals
}

export function intervalSetHas(intervals, cp) {
  for (const [start, end] of intervals) {
    if (cp >= start && cp <= end) return true
    if (start > cp) break
  }
  return false
}

export function expandIntervalsToSet(intervals) {
  const set = new Set()
  for (const [start, end] of intervals) {
    for (let cp = start; cp <= end; cp++) set.add(cp)
  }
  return set
}

/** 生成与 globals.css 原风格一致的声明：`unicode-range:\n    U+..., ...;\n`（每行 perLine 项，4 空格缩进）。 */
export function formatUnicodeRangeDeclaration(intervals, perLine = 7) {
  const tokens = intervals.map(([start, end]) =>
    start === end ? formatCodepoint(start) : `${formatCodepoint(start)}-${end.toString(16).toUpperCase().padStart(4, '0')}`,
  )
  const lines = []
  for (let i = 0; i < tokens.length; i += perLine) {
    lines.push(`    ${tokens.slice(i, i + perLine).join(', ')}`)
  }
  return `unicode-range:\n${lines.join(',\n')};`
}

export function replaceUnicodeRangeDeclaration(cssText, declaration) {
  const re = /unicode-range\s*:\s*[\s\S]*?;/
  if (!re.test(cssText)) throw new Error('CSS 中未找到可替换的 unicode-range 声明')
  return cssText.replace(re, () => declaration)
}

/**
 * 替换 @font-face 上方的注释块，写入由校验脚本可机器复核的精确统计行（码点数 / 字节数），
 * 并保留 FOUT / optional / 不 preload 的取舍说明与标准修复命令。
 */
export function replaceFontSubsetComment(cssText, { subsetCodepointCount, byteLength, upstreamCodepointCount, upstreamBytes = 1772496 }) {
  const comment = `/*
 * Maple Mono CN —— 自托管子集字体（与 better-admin / token-usage 端同源同命名）
 *
 * 来源：Maple Mono（开源，OFL-1.1，https://github.com/subframe7536/maple-font v7.9）
 * 许可原文随字体一起发布：/fonts/OFL.txt（public 目录，静态导出会带进 out/）。
 * 上游完整字体：${upstreamCodepointCount} 码点 / ${upstreamBytes.toLocaleString('en-US')} 字节；当前子集：${subsetCodepointCount} 码点，woff2 ${byteLength.toLocaleString('en-US')} 字节
 * （保留上游全部非汉字字形 + 导出站点 out 实际用字；本行统计由 verify-font-subset.mjs 逐字核对）。
 * 取舍（2026-12-24 先量后改）：1.77MB 单体在受限网络下约 17s 到达并在首屏绘制后换字（FOUT）；
 * 即使缩到约 110KB，swap 也会在 FCP 之后换字，故 font-display 用 optional：块期内到达首屏即用
 * Maple Mono，慢网首次访问直接定格系统字体、不换字、不抖动；同时不 preload（实测 preload 与首屏
 * JS/CSS 争带宽抬高 LCP）。详见 requirements §10 2026-12-24 字体分片决策与后续修订。
 * unicode-range 与子集实际 cmap 码点完全一致：范围外生僻字自然回退系统字体，不产生额外请求。
 * 若新增文案引入新汉字：先构建 out，再运行 \`pnpm font:subset\` 重裁，最后 \`pnpm -C apps/docs build\`
 * 复验（docs build 已内置 \`verify:font-subset\` 门禁，CI 与 EdgeOne 部署会自动拦截缺字）。
 */`
  // 受限注释体（不跨越任何 `*/`），防止全局首个 `/*` 匹配起点跨过上方 CSS 规则吃掉中间代码
  const re = /\/\*(?:(?!\*\/)[\s\S])*Maple Mono(?:(?!\*\/)[\s\S])*\*\/(\s*@font-face)/
  if (!re.test(cssText)) throw new Error('未找到 @font-face 上方的字体说明注释块')
  return cssText.replace(re, `${comment}$1`)
}

/** 按 v1.29 口径计算子集要保留的码点集合（纯计算，不调用字体库）。 */
export function buildSubsetCharacterSet({ origCodepoints, siteText }) {
  const textCps = new Set()
  for (const ch of siteText) textCps.add(ch.codePointAt(0))

  const keep = new Set()
  for (const cp of origCodepoints) {
    if (cp === 0x0d) continue
    // 与 isCjkCodepoint 同口径：汉字区（含扩展 A / 兼容区）只保留用到的，
    // 标点（U+3000 区）、全角字符、拉丁等非汉字字形全量保留。
    if (!isCjkCodepoint(cp)) keep.add(cp)
  }

  const cjkUsed = extractCjkCodepoints(siteText)
  const missingUpstreamCjk = []
  const cjkKept = []
  for (const cp of cjkUsed) {
    if (origCodepoints.has(cp)) {
      keep.add(cp)
      cjkKept.push(cp)
    } else {
      missingUpstreamCjk.push(cp)
    }
  }

  const sortedCodepoints = [...keep].sort((a, b) => a - b)
  return {
    codepoints: sortedCodepoints,
    chars: String.fromCodePoint(...sortedCodepoints),
    cjkUsed,
    cjkKept,
    missingUpstreamCjk,
  }
}

export function assertRegularFile(path, label) {
  try {
    if (!statSync(path).isFile()) throw new Error('not file')
  } catch {
    throw new Error(`${label}不存在或不是文件: ${path}`)
  }
}
