#!/usr/bin/env node
/**
 * 字体子集零漂移校验（docs build 内置门禁，CI 与 EdgeOne 部署自动执行）。
 *
 * 校验四件事：
 * 1. out 构建产物里出现的全部汉字都包含在 woff2 实际 cmap（characterSet）中；
 * 2. out 构建产物里的全部汉字都在 `apps/docs/app/globals.css` 的 `unicode-range` 放行区间内；
 * 3. `unicode-range` 区间展开集合与 woff2 cmap 码点集合**完全相等**（双向无漂移），且 `@font-face` 注释里的
 *    子集码点数 / woff2 字节数与实际文件一致；
 * 4. 文件名内容哈希与缓存安全（checkOutFont=true 完整门禁时同时核对 out 产物）：
 *    - 字体由 CSS `src: url(...)` 反推（未显式传 `--font` 时），文件名必须是 `maple-mono-cn-regular.<SHA-256 前 12 位>.woff2`
 *      且与实际字体字节 SHA-256 前 12 位一致（拒绝无哈希旧文件名，防止新 unicode-range 配浏览器旧缓存 cmap）；
 *    - `out/fonts/` 含该哈希文件且字节与源字体一致、没有残留的旧哈希或未哈希同族字体文件；
 *    - `out` 内构建后的 `.css` 确实引用该哈希 URL（防止只重裁字体却拿旧 CSS 构建产物去部署）。
 *
 * 用法：
 *   node scripts/verify-font-subset.mjs [--out <dir>] [--css <path>] [--public-dir <dir>] [--font <path>]
 * 说明：--font 显式覆盖时也会核对其文件名必须与 CSS src url 的文件名一致。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as fontkit from 'fontkit'
import {
  buildFontFileName,
  collectSiteTextFromOut,
  expandIntervalsToSet,
  extractCjkCodepoints,
  extractFontSubsetUrl,
  formatCodepoint,
  intervalSetHas,
  isManagedSubsetFontFileName,
  listFilesRecursive,
  parseUnicodeRanges,
  sha256HexOfBytes,
} from './lib/font-subset.mjs'

const ROOT = resolve(import.meta.dirname, '..')

export function verifyFontSubset({
  outDir = join(ROOT, 'apps/docs/out'),
  cssPath = join(ROOT, 'apps/docs/app/globals.css'),
  publicDir = join(ROOT, 'apps/docs/public'),
  fontPath,
  checkOutFont = true,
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

  if (!existsSync(cssPath)) return { ok: false, errors: [`样式文件不存在: ${cssPath}`] }

  const cssText = readFileSync(cssPath, 'utf8')
  let parsedFontUrl
  try {
    parsedFontUrl = extractFontSubsetUrl(cssText)
  } catch (error) {
    return { ok: false, errors: [`解析 CSS 字体 src url 失败: ${error.message}`] }
  }

  const hasExplicitFontPath = fontPath !== undefined && fontPath !== null
  const resolvedFontPath = hasExplicitFontPath ? resolve(fontPath) : join(publicDir, 'fonts', parsedFontUrl.fileName)
  if (hasExplicitFontPath && basename(resolvedFontPath) !== parsedFontUrl.fileName) {
    errors.push(
      `CSS src 引用的字体文件名（${parsedFontUrl.fileName}）与 --font 指定文件名（${basename(resolvedFontPath)}）不一致`,
    )
  }

  if (!existsSync(resolvedFontPath)) {
    return {
      ok: false,
      errors: [...errors, `字体文件不存在: ${resolvedFontPath}（由 CSS src url ${parsedFontUrl.url} 推导；请确认已重裁或完整构建）`],
    }
  }

  const fontBuf = readFileSync(resolvedFontPath)
  let font
  try {
    font = fontkit.create(fontBuf)
  } catch (error) {
    return { ok: false, errors: [...errors, `字体文件无法解析为字体二进制: ${resolvedFontPath}（${error.message}）`] }
  }
  const fontCps = new Set(font.characterSet)
  const fontSha256 = sha256HexOfBytes(fontBuf)
  const expectedFileName = buildFontFileName(fontSha256)

  if (parsedFontUrl.fileName !== expectedFileName || basename(resolvedFontPath) !== expectedFileName) {
    errors.push(
      `字体文件名未按内容哈希命名或与实际内容不一致：当前为 ${parsedFontUrl.fileName}，` +
        `按内容 SHA-256（${fontSha256.slice(0, 16)}…）应为 ${expectedFileName}。` +
        '请运行 pnpm font:subset 生成带内容哈希的文件名并同步 globals.css',
    )
  }

  let intervals
  try {
    intervals = parseUnicodeRanges(cssText)
  } catch (error) {
    return { ok: false, errors: [...errors, `解析 unicode-range 失败: ${error.message}`] }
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

  if (checkOutFont) {
    const outFontsDir = join(outDir, 'fonts')
    const outFontPath = join(outFontsDir, parsedFontUrl.fileName)
    if (!existsSync(outFontPath)) {
      errors.push(
        `out/fonts 中缺少字体文件 ${parsedFontUrl.fileName}（out 未同步最新 public 字体，请重新执行 next build / pnpm -C apps/docs build）`,
      )
    } else {
      const outFontBuf = readFileSync(outFontPath)
      if (!outFontBuf.equals(fontBuf)) {
        errors.push(`out/fonts/${parsedFontUrl.fileName} 字节与源字体不一致（out 里是旧拷贝，请重新构建 apps/docs）`)
      }
    }

    // 防止 public 删了旧文件但 out 里残留未哈希/旧哈希副本一起被部署
    const staleOutFonts = existsSync(outFontsDir)
      ? readdirSync(outFontsDir).filter((name) => isManagedSubsetFontFileName(name) && name !== parsedFontUrl.fileName)
      : []
    if (staleOutFonts.length > 0) {
      errors.push(`out/fonts 中残留旧哈希或未哈希的子集字体文件：${staleOutFonts.join('、')}（请完整重新构建清空 out）`)
    }

    // 防止只跑了 font:subset 却拿旧 CSS 构建产物部署（旧 CSS 仍指向旧 URL）
    const outCssFiles = listFilesRecursive(outDir, (_full, name) => name.endsWith('.css'))
    const referencedInOutCss = outCssFiles.some((file) => readFileSync(file, 'utf8').includes(parsedFontUrl.url))
    if (!referencedInOutCss) {
      errors.push(
        `out 的构建 CSS（共 ${outCssFiles.length} 个）中未找到对 ${parsedFontUrl.url} 的引用` +
          '（out 是旧 CSS 构建产物，请重新执行 apps/docs 的完整 build）',
      )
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
      fontFileName: basename(resolvedFontPath),
      fontSha256,
    },
  }
}

function parseArgs(argv) {
  const opts = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--out') opts.outDir = resolve(argv[++i])
    else if (arg === '--css') opts.cssPath = resolve(argv[++i])
    else if (arg === '--public-dir') opts.publicDir = resolve(argv[++i])
    else if (arg === '--font') opts.fontPath = resolve(argv[++i])
    else throw new Error(`未知参数: ${arg}`)
  }
  return opts
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const result = verifyFontSubset(parseArgs(process.argv.slice(2)))
  if (!result.ok) {
    console.error('[font-subset] FAIL 字体子集与站点用字 / unicode-range / 内容哈希文件名不一致：')
    for (const err of result.errors) console.error(`  x ${err}`)
    console.error('\n修复方式：')
    console.error('  1. 若刚改过文档文案或刚重裁过字体，先刷新 out 构建产物：pnpm -C apps/docs exec next build')
    console.error('  2. 若提示缺字、区间失配或文件名哈希不符：pnpm font:subset（自动写带内容哈希的文件名并清理旧字体）')
    console.error('  3. 重新完整构建并跑内置门禁：pnpm -C apps/docs build')
    process.exit(1)
  }
  const s = result.summary
  console.log(
    `[font-subset] PASS 字体 ${s.fontFileName}：扫描 ${s.htmlCount} 个 HTML（共 ${s.scannedFiles} 个文本产物），` +
      `站点汉字 ${s.usedCjkCount} 个全部覆盖；子集 ${s.fontCodepointCount} 码点 / ${s.rangeIntervals} 区间 / ${s.fontBytes} 字节，` +
      '文件名内容哈希、cmap、unicode-range、注释统计与 out 产物全部一致。',
  )
}
