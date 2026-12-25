#!/usr/bin/env node
/**
 * 字体子集零漂移校验（docs build 内置门禁，CI 与 EdgeOne 部署自动执行）。
 *
 * 校验三件事：
 * 1. out 构建产物里出现的全部汉字都包含在 woff2 实际 cmap（characterSet）中；
 * 2. out 构建产物里的全部汉字都在 `apps/docs/app/globals.css` 的 `unicode-range` 放行区间内；
 * 3. `unicode-range` 区间展开集合与 woff2 cmap 码点集合**完全相等**（双向无漂移），且 `@font-face` 注释里的
 *    子集码点数 / woff2 字节数与实际文件一致。
 *
 * 用法：
 *   node scripts/verify-font-subset.mjs [--out <dir>] [--css <path>] [--font <path>]
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as fontkit from 'fontkit'
import {
  collectSiteTextFromOut,
  expandIntervalsToSet,
  extractCjkCodepoints,
  formatCodepoint,
  intervalSetHas,
  parseUnicodeRanges,
} from './lib/font-subset.mjs'

const ROOT = resolve(import.meta.dirname, '..')

export function verifyFontSubset({
  outDir = join(ROOT, 'apps/docs/out'),
  cssPath = join(ROOT, 'apps/docs/app/globals.css'),
  fontPath = join(ROOT, 'apps/docs/public/fonts/maple-mono-cn-regular.woff2'),
} = {}) {
  const errors = []
  if (!existsSync(outDir)) {
    return { ok: false, errors: [`未找到构建产物目录 ${outDir}，请先运行 pnpm -C apps/docs exec next build（或完整 build）生成 out`] }
  }
  const { files, text } = collectSiteTextFromOut(outDir)
  const htmlCount = files.filter((f) => /\.html$/i.test(f)).length
  if (htmlCount === 0) {
    return { ok: false, errors: [`构建产物目录 ${outDir} 中没有任何 .html 文件（共扫到 ${files.length} 个文件），无法确认文案覆盖`] }
  }

  if (!existsSync(fontPath)) return { ok: false, errors: [`字体文件不存在: ${fontPath}`] }
  if (!existsSync(cssPath)) return { ok: false, errors: [`样式文件不存在: ${cssPath}`] }

  const fontBuf = readFileSync(fontPath)
  const font = fontkit.create(fontBuf)
  const fontCps = new Set(font.characterSet)
  const cssText = readFileSync(cssPath, 'utf8')

  let intervals
  try {
    intervals = parseUnicodeRanges(cssText)
  } catch (error) {
    return { ok: false, errors: [`解析 unicode-range 失败: ${error.message}`] }
  }
  const rangeCps = expandIntervalsToSet(intervals)

  const usedCjk = extractCjkCodepoints(text)
  const missingInFont = usedCjk.filter((cp) => !fontCps.has(cp))
  const missingInRange = usedCjk.filter((cp) => !intervalSetHas(intervals, cp))

  // 双向核对区间集合与 cmap 集合是否完全相等
  const inRangeNotFont = [...rangeCps].filter((cp) => !fontCps.has(cp)).sort((a, b) => a - b)
  const inFontNotRange = [...fontCps].filter((cp) => !rangeCps.has(cp)).sort((a, b) => a - b)

  const fmtList = (cps) =>
    cps
      .slice(0, 40)
      .map((cp) => `${String.fromCodePoint(cp)} (${formatCodepoint(cp)})`)
      .join('、') + (cps.length > 40 ? ` ……共 ${cps.length} 个` : '')

  if (missingInFont.length > 0) {
    errors.push(`woff2 cmap 缺少站点用到的 ${missingInFont.length} 个汉字：${fmtList(missingInFont)}`)
  }
  if (missingInRange.length > 0) {
    errors.push(`CSS unicode-range 未放行站点用到的 ${missingInRange.length} 个汉字：${fmtList(missingInRange)}`)
  }
  if (inRangeNotFont.length > 0) {
    errors.push(`unicode-range 多出了 ${inRangeNotFont.length} 个不在 woff2 cmap 中的码点（已回退但区间声明失配）：${fmtList(inRangeNotFont)}`)
  }
  if (inFontNotRange.length > 0) {
    errors.push(`woff2 有 ${inFontNotRange.length} 个码点未被 unicode-range 覆盖：${fmtList(inFontNotRange)}`)
  }

  const statMatch = /当前子集：(\d+) 码点，woff2 ([\d,]+) 字节/.exec(cssText)
  if (!statMatch) {
    errors.push('globals.css 字体注释中缺少标准统计行「当前子集：N 码点，woff2 X 字节」，请运行 pnpm font:subset 重写注释')
  } else {
    const declaredCps = Number(statMatch[1])
    const declaredBytes = Number(statMatch[2].replace(/,/g, ''))
    if (declaredCps !== fontCps.size) {
      errors.push(`注释声明码点数 ${declaredCps} 与 woff2 实际 characterSet 码点数 ${fontCps.size} 不一致`)
    }
    if (declaredBytes !== fontBuf.length) {
      errors.push(`注释声明字节数 ${declaredBytes} 与 woff2 实际字节数 ${fontBuf.length} 不一致`)
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      htmlCount,
      scannedFiles: files.length,
      usedCjkCount: usedCjk.length,
      fontCodepointCount: fontCps.size,
      rangeIntervals: intervals.length,
      fontBytes: fontBuf.length,
    },
  }
}

function parseArgs(argv) {
  const opts = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--out') opts.outDir = resolve(argv[++i])
    else if (arg === '--css') opts.cssPath = resolve(argv[++i])
    else if (arg === '--font') opts.fontPath = resolve(argv[++i])
    else throw new Error(`未知参数: ${arg}`)
  }
  return opts
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const result = verifyFontSubset(parseArgs(process.argv.slice(2)))
  if (!result.ok) {
    console.error('[font-subset] FAIL 字体子集与站点用字 / unicode-range 不一致：')
    for (const err of result.errors) console.error(`  x ${err}`)
    console.error('\n修复方式：')
    console.error('  1. 先保证 apps/docs/out 已包含最新页面与代码块文案：pnpm -C apps/docs exec next build')
    console.error('     （若直接跑完整 build，即使末尾字体验证报错，next build 生成的 out 也已是最新）')
    console.error('  2. 重新裁剪字体并同步 unicode-range：pnpm font:subset')
    console.error('  3. 重新完整构建复验：pnpm -C apps/docs build')
    process.exit(1)
  }
  const s = result.summary
  console.log(
    `[font-subset] PASS 扫描 ${s.htmlCount} 个 HTML（共 ${s.scannedFiles} 个文本产物），站点汉字 ${s.usedCjkCount} 个全部覆盖；` +
      `子集 ${s.fontCodepointCount} 码点 / ${s.rangeIntervals} 区间 / ${s.fontBytes} 字节，cmap、unicode-range、注释统计三方一致。`,
  )
}
