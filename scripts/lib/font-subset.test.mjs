import { describe, expect, it } from 'vitest'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as fontkit from 'fontkit'
import {
  buildSubsetCharacterSet,
  codepointsToIntervals,
  extractCjkCodepoints,
  formatUnicodeRangeDeclaration,
  isCjkCodepoint,
  parseUnicodeRanges,
  replaceFontSubsetComment,
  replaceUnicodeRangeDeclaration,
} from './font-subset.mjs'
import { verifyFontSubset } from '../verify-font-subset.mjs'

const ROOT = resolve(import.meta.dirname, '../..')
const REAL_CSS = join(ROOT, 'apps/docs/app/globals.css')
const REAL_FONT = join(ROOT, 'apps/docs/public/fonts/maple-mono-cn-regular.woff2')

function makeTempOut(html) {
  const dir = mkdtempSync(join(tmpdir(), 'tsa-font-subset-test-'))
  mkdirSync(join(dir, '_next/static/chunks'), { recursive: true })
  writeFileSync(join(dir, 'index.html'), html, 'utf8')
  writeFileSync(join(dir, '_next/static/chunks/app.js'), 'export default "按钮"', 'utf8')
  return dir
}

describe('font-subset 纯函数', () => {
  it('isCjkCodepoint 只匹配汉字区间，不误收 U+3000 标点或 ASCII', () => {
    for (const cp of [0x3400, 0x4dbf, 0x4e00, 0x9fff, 0xf900, 0xfaff]) expect(isCjkCodepoint(cp)).toBe(true)
    for (const cp of [0x20, 0x3000, 0x3001, 0xff0c, 0x33ff, 0xac00, 0x1f600]) expect(isCjkCodepoint(cp)).toBe(false)
  })

  it('extractCjkCodepoints 按码点去重排序，忽略 emoji 与 ASCII', () => {
    expect(extractCjkCodepoints('触发 元 触发 🌙 A')).toEqual([0x5143, 0x89e6, 0x53d1].sort((a, b) => a - b))
  })

  it('parseUnicodeRanges 支持单码点、区间、通配符与换行并合并相邻段', () => {
    const ranges = parseUnicodeRanges('a { color: red; }\n  unicode-range:\n    U+4E00, U+4E01-4E05, U+4E06, U+20??;\n  font-display: optional;')
    expect(ranges).toEqual([
      [0x2000, 0x20ff],
      [0x4e00, 0x4e06],
    ])
    expect(() => parseUnicodeRanges('font-display: optional;')).toThrow(/unicode-range/)
  })

  it('codepointsToIntervals / formatUnicodeRangeDeclaration / replaceUnicodeRangeDeclaration 往返一致', () => {
    const intervals = codepointsToIntervals([0x20, 0x21, 0x22, 0x30, 0x5143])
    expect(intervals).toEqual([
      [0x20, 0x22],
      [0x30, 0x30],
      [0x5143, 0x5143],
    ])
    const decl = formatUnicodeRangeDeclaration(intervals, 2)
    const next = replaceUnicodeRangeDeclaration('unicode-range: U+0020; color: red;', decl)
    expect(parseUnicodeRanges(next)).toEqual(intervals)
    expect(next.endsWith('color: red;')).toBe(true)
  })

  it('replaceFontSubsetComment 替换注释并写入可被校验脚本读取的精确统计行，且不吃掉前文其他 CSS', () => {
    const css =
      '/* unrelated header comment */\n@import "tailwindcss";\n\n:root { --brand: #123456; }\n\n/* old Maple Mono comment */\n@font-face {\n  font-family: "Maple Mono CN";\n}\n'
    const next = replaceFontSubsetComment(css, { subsetCodepointCount: 600, byteLength: 123456, upstreamCodepointCount: 6800 })
    expect(next).toContain('当前子集：600 码点，woff2 123,456 字节')
    expect(next).toContain('@font-face {\n  font-family: "Maple Mono CN";')
    expect(next).toContain('/* unrelated header comment */\n@import "tailwindcss";\n\n:root { --brand: #123456; }')
    expect(next).not.toContain('old Maple Mono comment')
  })

  it('buildSubsetCharacterSet 对扩展 A 与兼容汉字也只保留用到的汉字', () => {
    const orig = new Set([0x3400, 0x3401, 0xf900, 0x4e00])
    const plan = buildSubsetCharacterSet({ origCodepoints: orig, siteText: '㐀' })
    expect(plan.codepoints).toContain(0x3400)
    expect(plan.codepoints).not.toContain(0x3401)
    expect(plan.codepoints).not.toContain(0xf900)
    expect(plan.codepoints).not.toContain(0x4e00)
  })

  it('buildSubsetCharacterSet 保留上游非汉字字形、裁剪未用汉字并报告上游缺失生僻字', () => {
    const orig = new Set([0x20, 0x41, 0x0d, 0x4e00, 0x4e09, 0x5143, 0x3001, 0xff0c])
    const plan = buildSubsetCharacterSet({ origCodepoints: orig, siteText: '三😀龥' })
    expect(plan.missingUpstreamCjk).toEqual([0x9fa5])
    expect(plan.cjkKept).toEqual([0x4e09])
    expect(plan.codepoints).toContain(0x20) // ASCII
    expect(plan.codepoints).toContain(0x41)
    expect(plan.codepoints).toContain(0x3001) // 顿号属于非汉字标点，原样保留
    expect(plan.codepoints).not.toContain(0x0d)
    expect(plan.codepoints).not.toContain(0x4e00) // 未用到的汉字被裁掉
  })
})

describe('verifyFontSubset 对真实字体/CSS 的正负向检查', () => {
  it('当前仓库字体与 CSS 在匹配用字下通过检查', () => {
    // 先读真实 cmap 里随便挑一个汉字放进测试 HTML，验证正向路径确实工作
    const font = fontkit.create(readFileSync(REAL_FONT))
    const sampleCp = font.characterSet.find((cp) => isCjkCodepoint(cp))
    const out = makeTempOut(`<html><body>${String.fromCodePoint(sampleCp)}</body></html>`)
    try {
      const res = verifyFontSubset({ outDir: out, cssPath: REAL_CSS, fontPath: REAL_FONT })
      expect(res.errors).toEqual([])
      expect(res.ok).toBe(true)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })

  it('故意放入字体里不存在的汉字时 fail 并给出汉字与 U+ 码位', () => {
    const font = fontkit.create(readFileSync(REAL_FONT))
    const fontSet = new Set(font.characterSet)
    let absentCp = 0x9fa5
    while (fontSet.has(absentCp)) absentCp--
    const out = makeTempOut(`<html><body>缺字${String.fromCodePoint(absentCp)}</body></html>`)
    try {
      const res = verifyFontSubset({ outDir: out, cssPath: REAL_CSS, fontPath: REAL_FONT })
      expect(res.ok).toBe(false)
      expect(res.errors.some((e) => e.includes(absentCp.toString(16).toUpperCase()) && e.includes(String.fromCodePoint(absentCp)))).toBe(true)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })

  it('unicode-range 被人为改掉一字导致与 cmap 不一致时 fail', () => {
    const css = readFileSync(REAL_CSS, 'utf8')
    const intervals = parseUnicodeRanges(css)
    // 把首区间起点改大 1（假设首区间是区间不是单点；若不是就改尾区间 end+1 找一个单点拆）
    const firstRangeIdx = intervals.findIndex(([s, e]) => e > s)
    if (firstRangeIdx >= 0) intervals[firstRangeIdx] = [intervals[firstRangeIdx][0] + 1, intervals[firstRangeIdx][1]]
    const tampered = css.replace(/unicode-range\s*:\s*[\s\S]*?;/, () => formatUnicodeRangeDeclaration(intervals, 7))
    const tmpDir = mkdtempSync(join(tmpdir(), 'tsa-font-css-tamper-'))
    const tmpCss = join(tmpDir, 'globals.css')
    writeFileSync(tmpCss, tampered, 'utf8')
    const out = makeTempOut('<html><body>test</body></html>')
    try {
      const res = verifyFontSubset({ outDir: out, cssPath: tmpCss, fontPath: REAL_FONT })
      expect(res.ok).toBe(false)
      expect(res.errors.join('\n')).toMatch(/多出了|未被/)
    } finally {
      rmSync(out, { recursive: true, force: true })
      rmSync(tmpDir, { recursive: true, force: true })
    }
  })
})
