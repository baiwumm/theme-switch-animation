import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import * as fontkit from 'fontkit'
import {
  buildFontFileName,
  buildFontFileNameForBytes,
  buildSubsetCharacterSet,
  codepointsToIntervals,
  extractCjkCodepoints,
  extractFontSubsetUrl,
  formatUnicodeRangeDeclaration,
  isCjkCodepoint,
  isManagedSubsetFontFileName,
  parseUnicodeRanges,
  replaceFontSubsetComment,
  replaceFontSubsetUrl,
  replaceUnicodeRangeDeclaration,
  sha256HexOfBytes,
} from './font-subset.mjs'
import { buildFontSubset, loadBaselineFontBuffer } from '../build-font-subset.mjs'
import { verifyFontSubset } from '../verify-font-subset.mjs'

const ROOT = resolve(import.meta.dirname, '../..')
const REAL_CSS = join(ROOT, 'apps/docs/app/globals.css')
const REAL_CSS_TEXT = readFileSync(REAL_CSS, 'utf8')
const REAL_PARSED_URL = extractFontSubsetUrl(REAL_CSS_TEXT)
const REAL_FONT = join(ROOT, 'apps/docs/public/fonts', REAL_PARSED_URL.fileName)
const REAL_FONT_BUF = readFileSync(REAL_FONT)

/**
 * 构造带完整 out 字体与 CSS 引用的临时产物目录（供 checkOutFont=true 的完整门禁测试）。
 * 只创建普通目录与文件，不含任何 symlink，可安全递归清理。
 */
function makeTempOut(html, { fontFileName = REAL_PARSED_URL.fileName, fontUrl = REAL_PARSED_URL.url, fontBuf = REAL_FONT_BUF } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tsa-font-subset-test-'))
  mkdirSync(join(dir, '_next/static/chunks'), { recursive: true })
  mkdirSync(join(dir, 'fonts'), { recursive: true })
  writeFileSync(join(dir, 'index.html'), html, 'utf8')
  writeFileSync(join(dir, '_next/static/chunks/app.js'), 'export default "按钮"', 'utf8')
  writeFileSync(join(dir, 'fonts', fontFileName), fontBuf)
  writeFileSync(join(dir, '_next/static/chunks/app.css'), `@font-face{src:url("${fontUrl}");}`, 'utf8')
  return dir
}

/**
 * 用真实仓库 CSS + 字体构造隔离的 public / out / css 沙箱（源 CSS 里的 unicode-range、统计行与真实字体完全匹配）。
 */
function makeFontSandbox({ fontFileName = REAL_PARSED_URL.fileName, fontUrl = `/fonts/${REAL_PARSED_URL.fileName}` } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tsa-font-verify-sb-'))
  const publicDir = join(dir, 'public')
  const fontsDir = join(publicDir, 'fonts')
  const outDir = join(dir, 'out')
  mkdirSync(fontsDir, { recursive: true })
  mkdirSync(join(outDir, 'fonts'), { recursive: true })
  mkdirSync(join(outDir, '_next/static/chunks'), { recursive: true })

  const cssPath = join(dir, 'globals.css')
  writeFileSync(cssPath, REAL_CSS_TEXT.replace(`url("${REAL_PARSED_URL.url}")`, () => `url("${fontUrl}")`), 'utf8')
  writeFileSync(join(fontsDir, fontFileName), REAL_FONT_BUF)

  const font = fontkit.create(REAL_FONT_BUF)
  const cps = font.characterSet.filter((cp) => isCjkCodepoint(cp)).slice(0, 2)
  const sampleText = String.fromCodePoint(...cps)
  writeFileSync(join(outDir, 'index.html'), `<html><body>${sampleText}</body></html>`, 'utf8')
  writeFileSync(join(outDir, 'fonts', fontFileName), REAL_FONT_BUF)
  writeFileSync(join(outDir, '_next/static/chunks/app.css'), `@font-face{src:url("${fontUrl}");}`, 'utf8')

  return { dir, publicDir, fontsDir, outDir, cssPath, fontFileName, fontUrl, clean: () => rmSync(dir, { recursive: true, force: true }) }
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

  it('replaceFontSubsetComment 替换注释并写入精确统计行与哈希缓存说明，且不吃掉前文其他 CSS', () => {
    const css =
      '/* unrelated header comment */\n@import "tailwindcss";\n\n:root { --brand: #123456; }\n\n/* old Maple Mono comment */\n@font-face {\n  font-family: "Maple Mono CN";\n}\n'
    const next = replaceFontSubsetComment(css, { subsetCodepointCount: 600, byteLength: 123456, upstreamCodepointCount: 6800 })
    expect(next).toContain('当前子集：600 码点，woff2 123,456 字节')
    expect(next).toContain('maple-mono-cn-regular.<hash>.woff2')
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

  it('sha256HexOfBytes / buildFontFileName / buildFontFileNameForBytes 生成 12 位哈希文件名并拒绝非法输入', () => {
    const sha = sha256HexOfBytes(Buffer.from('abc', 'utf8'))
    expect(sha).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    expect(buildFontFileName(sha)).toBe('maple-mono-cn-regular.ba7816bf8f01.woff2')
    expect(buildFontFileNameForBytes(Buffer.from('abc', 'utf8'))).toBe('maple-mono-cn-regular.ba7816bf8f01.woff2')
    expect(() => buildFontFileName('abc')).toThrow(/SHA-256/)
    expect(() => buildFontFileName(sha.toUpperCase())).toThrow(/SHA-256/)
  })

  it('isManagedSubsetFontFileName 只匹配受管子集字体文件名，不误伤 OFL.txt 或其他字体', () => {
    expect(isManagedSubsetFontFileName('maple-mono-cn-regular.woff2')).toBe(true)
    expect(isManagedSubsetFontFileName('maple-mono-cn-regular.ffe9996d1a19.woff2')).toBe(true)
    for (const bad of ['OFL.txt', 'other-font.woff2', 'maple-mono-cn-regular.XXXX.woff2', 'evil.maple-mono-cn-regular.woff2']) {
      expect(isManagedSubsetFontFileName(bad)).toBe(false)
    }
  })

  it('extractFontSubsetUrl 兼容未哈希/哈希、单双引号/无引号与空白，连续调用不受 g lastIndex 影响，并拒绝缺失或多 URL', () => {
    expect(extractFontSubsetUrl('src: url( "/fonts/maple-mono-cn-regular.woff2" )')).toEqual({
      url: '/fonts/maple-mono-cn-regular.woff2',
      fileName: 'maple-mono-cn-regular.woff2',
    })
    const hashedCss = "src: url('/fonts/maple-mono-cn-regular.ffe9996d1a19.woff2') format('woff2');"
    for (let i = 0; i < 3; i++) {
      expect(extractFontSubsetUrl(hashedCss).fileName).toBe('maple-mono-cn-regular.ffe9996d1a19.woff2')
    }
    expect(extractFontSubsetUrl('src: url(/fonts/maple-mono-cn-regular.ffe9996d1a19.woff2);').fileName).toBe(
      'maple-mono-cn-regular.ffe9996d1a19.woff2',
    )
    expect(() => extractFontSubsetUrl('body { color: red; }')).toThrow(/未找到/)
    expect(() =>
      extractFontSubsetUrl(
        'a{src:url("/fonts/maple-mono-cn-regular.woff2")} b{src:url("/fonts/maple-mono-cn-regular.ffe9996d1a19.woff2")}',
      ),
    ).toThrow(/多个不同/)
  })

  it('replaceFontSubsetUrl 支持旧未哈希与已哈希输入且幂等，只改受管字体 url，并拒绝非哈希目标或匹配数异常', () => {
    const legacy = 'src: url("/fonts/maple-mono-cn-regular.woff2") format("woff2"); background: url("/images/bg.svg");'
    const targetUrl = '/fonts/maple-mono-cn-regular.ffe9996d1a19.woff2'
    const once = replaceFontSubsetUrl(legacy, targetUrl)
    expect(once).toBe(`src: url("${targetUrl}") format("woff2"); background: url("/images/bg.svg");`)
    expect(replaceFontSubsetUrl(once, targetUrl)).toBe(once) // 幂等

    expect(() => replaceFontSubsetUrl(legacy, '/fonts/maple-mono-cn-regular.woff2')).toThrow(/非内容哈希/)
    expect(() => replaceFontSubsetUrl(legacy, '/other/maple-mono-cn-regular.ffe9996d1a19.woff2')).toThrow(/非内容哈希/)
    expect(() => replaceFontSubsetUrl('body{}', targetUrl)).toThrow(/匹配到 0 处/)
    expect(() => replaceFontSubsetUrl(`${legacy} src2: url("${targetUrl}");`, targetUrl)).toThrow(/匹配到 2 处/)
  })
})

describe('buildFontSubset 内容哈希输出与旧文件清理（隔离临时沙箱）', () => {
  it(
    '产出带内容哈希的文件名、自动清理未哈希与旧哈希旧字体且保留 OFL.txt，二次运行幂等',
    async () => {
      const dir = mkdtempSync(join(tmpdir(), 'tsa-build-font-subset-'))
      try {
        const outDir = join(dir, 'out')
        const fontDir = join(dir, 'public', 'fonts')
        mkdirSync(outDir, { recursive: true })
        mkdirSync(fontDir, { recursive: true })
        writeFileSync(join(outDir, 'index.html'), '<html><body>测试三按钮主题切换</body></html>', 'utf8')

        const cssPath = join(dir, 'globals.css')
        writeFileSync(cssPath, REAL_CSS_TEXT, 'utf8')

        // 预置一个旧未哈希文件、一个旧哈希文件，以及必须保留的 OFL.txt / 其他字体
        writeFileSync(join(fontDir, 'maple-mono-cn-regular.woff2'), Buffer.from('legacy-dummy'))
        writeFileSync(join(fontDir, 'maple-mono-cn-regular.000000000000.woff2'), Buffer.from('old-hash-dummy'))
        writeFileSync(join(fontDir, 'OFL.txt'), 'OFL license text', 'utf8')
        writeFileSync(join(fontDir, 'other-font.woff2'), Buffer.from('other-font'), 'utf8')

        const sourcePath = join(dir, 'baseline.woff2')
        writeFileSync(sourcePath, loadBaselineFontBuffer())

        const first = await buildFontSubset({ outDir, cssPath, fontDir, sourcePath })
        expect(first.fontFileName).toMatch(/^maple-mono-cn-regular\.[0-9a-f]{12}\.woff2$/)
        expect(first.fontFileName).toBe(buildFontFileNameForBytes(readFileSync(join(fontDir, first.fontFileName))))
        expect(first.removedOldFontFiles).toEqual([
          'maple-mono-cn-regular.000000000000.woff2',
          'maple-mono-cn-regular.woff2',
        ])
        expect(existsSync(join(fontDir, 'maple-mono-cn-regular.woff2'))).toBe(false)
        expect(existsSync(join(fontDir, 'maple-mono-cn-regular.000000000000.woff2'))).toBe(false)
        expect(existsSync(join(fontDir, 'OFL.txt'))).toBe(true)
        expect(existsSync(join(fontDir, 'other-font.woff2'))).toBe(true)
        expect(extractFontSubsetUrl(readFileSync(cssPath, 'utf8')).url).toBe(first.fontPublicUrl)

        const cssBytesAfterFirst = readFileSync(cssPath, 'utf8')
        const second = await buildFontSubset({ outDir, cssPath, fontDir, sourcePath })
        expect(second.fontFileName).toBe(first.fontFileName)
        expect(second.removedOldFontFiles).toEqual([])
        expect(readFileSync(cssPath, 'utf8')).toBe(cssBytesAfterFirst)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    },
    60000,
  )
})

describe('verifyFontSubset 对真实字体/CSS 的正负向检查', () => {
  it('当前仓库字体与 CSS 在匹配用字下通过完整检查（含 out 字体与 CSS 引用，默认由 CSS url 推导字体路径）', () => {
    const font = fontkit.create(REAL_FONT_BUF)
    const sampleCp = font.characterSet.find((cp) => isCjkCodepoint(cp))
    const out = makeTempOut(`<html><body>${String.fromCodePoint(sampleCp)}</body></html>`)
    try {
      const res = verifyFontSubset({ outDir: out, cssPath: REAL_CSS })
      expect(res.errors).toEqual([])
      expect(res.ok).toBe(true)
      expect(res.summary.fontFileName).toBe(REAL_PARSED_URL.fileName)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })

  it('故意放入字体里不存在的汉字时 fail 并给出汉字与 U+ 码位', () => {
    const font = fontkit.create(REAL_FONT_BUF)
    const fontSet = new Set(font.characterSet)
    let absentCp = 0x9fa5
    while (fontSet.has(absentCp)) absentCp--
    const out = makeTempOut(`<html><body>缺字${String.fromCodePoint(absentCp)}</body></html>`)
    try {
      const res = verifyFontSubset({ outDir: out, cssPath: REAL_CSS })
      expect(res.ok).toBe(false)
      expect(res.errors.some((e) => e.includes(absentCp.toString(16).toUpperCase()) && e.includes(String.fromCodePoint(absentCp)))).toBe(true)
    } finally {
      rmSync(out, { recursive: true, force: true })
    }
  })

  it('unicode-range 被人为改掉一字导致与 cmap 不一致时 fail', () => {
    const intervals = parseUnicodeRanges(REAL_CSS_TEXT)
    const firstRangeIdx = intervals.findIndex(([s, e]) => e > s)
    if (firstRangeIdx >= 0) intervals[firstRangeIdx] = [intervals[firstRangeIdx][0] + 1, intervals[firstRangeIdx][1]]
    const tampered = REAL_CSS_TEXT.replace(/unicode-range\s*:\s*[\s\S]*?;/, () => formatUnicodeRangeDeclaration(intervals, 7))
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

  it('负向：旧的未哈希文件名 + 旧未哈希 URL 即使 cmap/range/out 全匹配也一律 fail', () => {
    const sb = makeFontSandbox({
      fontFileName: 'maple-mono-cn-regular.woff2',
      fontUrl: '/fonts/maple-mono-cn-regular.woff2',
    })
    try {
      const res = verifyFontSubset({ outDir: sb.outDir, cssPath: sb.cssPath, publicDir: sb.publicDir })
      expect(res.ok).toBe(false)
      expect(res.errors.join('\n')).toMatch(/字体文件名未按内容哈希命名/)
      expect(res.errors.join('\n')).toContain(REAL_PARSED_URL.fileName)
    } finally {
      sb.clean()
    }
  })

  it('负向：文件名带了 12 位哈希但与实际字体字节 SHA-256 不符时 fail', () => {
    const fakeName = 'maple-mono-cn-regular.000000000000.woff2'
    const sb = makeFontSandbox({ fontFileName: fakeName, fontUrl: `/fonts/${fakeName}` })
    try {
      const res = verifyFontSubset({ outDir: sb.outDir, cssPath: sb.cssPath, publicDir: sb.publicDir })
      expect(res.ok).toBe(false)
      expect(res.errors.join('\n')).toMatch(/字体文件名未按内容哈希命名或与实际内容不一致/)
    } finally {
      sb.clean()
    }
  })

  it('负向：out/fonts 残留未哈希或旧哈希子集字体时 fail（防止部署目录带旧字体）', () => {
    const sb = makeFontSandbox()
    try {
      writeFileSync(join(sb.outDir, 'fonts', 'maple-mono-cn-regular.woff2'), REAL_FONT_BUF)
      writeFileSync(join(sb.outDir, 'fonts', 'maple-mono-cn-regular.111111111111.woff2'), REAL_FONT_BUF)
      const res = verifyFontSubset({ outDir: sb.outDir, cssPath: sb.cssPath, publicDir: sb.publicDir })
      expect(res.ok).toBe(false)
      expect(res.errors.join('\n')).toMatch(/out\/fonts 中残留旧哈希或未哈希的子集字体文件/)
      expect(res.errors.join('\n')).toContain('maple-mono-cn-regular.woff2')
    } finally {
      sb.clean()
    }
  })

  it('负向：out 的构建 CSS 仍是旧 URL 未引用新哈希 URL 时 fail', () => {
    const sb = makeFontSandbox()
    try {
      writeFileSync(join(sb.outDir, '_next/static/chunks/app.css'), '@font-face{src:url("/fonts/maple-mono-cn-regular.woff2");}', 'utf8')
      const res = verifyFontSubset({ outDir: sb.outDir, cssPath: sb.cssPath, publicDir: sb.publicDir })
      expect(res.ok).toBe(false)
      expect(res.errors.join('\n')).toContain(`未找到对 ${sb.fontUrl} 的引用`)
    } finally {
      sb.clean()
    }
  })

  it('负向：out/fonts 内字体字节与源字体不一致或缺失时 fail', () => {
    const sb1 = makeFontSandbox()
    try {
      writeFileSync(join(sb1.outDir, 'fonts', sb1.fontFileName), Buffer.concat([REAL_FONT_BUF, Buffer.from([0])]))
      const res1 = verifyFontSubset({ outDir: sb1.outDir, cssPath: sb1.cssPath, publicDir: sb1.publicDir })
      expect(res1.ok).toBe(false)
      expect(res1.errors.join('\n')).toMatch(/out\/fonts\/.*字节与源字体不一致/)
    } finally {
      sb1.clean()
    }

    const sb2 = makeFontSandbox()
    try {
      rmSync(join(sb2.outDir, 'fonts', sb2.fontFileName))
      const res2 = verifyFontSubset({ outDir: sb2.outDir, cssPath: sb2.cssPath, publicDir: sb2.publicDir })
      expect(res2.ok).toBe(false)
      expect(res2.errors.join('\n')).toMatch(/out\/fonts 中缺少字体文件/)
    } finally {
      sb2.clean()
    }
  })

  it('负向：显式 --font 覆盖的文件名与 CSS url 文件名不一致时 fail', () => {
    const sb = makeFontSandbox()
    try {
      const otherPath = join(sb.fontsDir, 'renamed-other.woff2')
      writeFileSync(otherPath, REAL_FONT_BUF)
      const res = verifyFontSubset({ outDir: sb.outDir, cssPath: sb.cssPath, publicDir: sb.publicDir, fontPath: otherPath })
      expect(res.ok).toBe(false)
      expect(res.errors.join('\n')).toMatch(/--font 指定文件名/)
    } finally {
      sb.clean()
    }
  })
})
