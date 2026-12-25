#!/usr/bin/env node
/**
 * 重裁 Maple Mono CN 子集字体并同步 `apps/docs/app/globals.css` 的 `unicode-range` 与统计注释。
 *
 * 上游原字体（1,772,496 字节、完整字形）不额外落进仓库或本地缓存：直接按 git blob SHA 从本仓库
 * git 对象库读取（历史提交 4c34eda^ = 2e4ba92 中的字体二进制），并用 SHA-256 锁死基线字节。
 * 浅克隆本地缺该历史 blob 时自动 `git fetch --depth=1 origin <commit>` 拉取这一个历史提交（仅重裁时需要）。
 *
 * 用法：
 *   1. 先让 apps/docs/out 包含最新构建文本：pnpm -C apps/docs exec next build
 *   2. 执行重裁：pnpm font:subset
 *   3. 完整重建并跑覆盖门禁：pnpm -C apps/docs build
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { Buffer } from 'node:buffer'
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import * as fontkit from 'fontkit'
import subsetFont from 'subset-font'
import {
  buildSubsetCharacterSet,
  collectSiteTextFromOut,
  codepointsToIntervals,
  formatCodepoint,
  formatUnicodeRangeDeclaration,
  replaceFontSubsetComment,
  replaceUnicodeRangeDeclaration,
} from './lib/font-subset.mjs'
import { verifyFontSubset } from './verify-font-subset.mjs'

const ROOT = resolve(import.meta.dirname, '..')

export const BASELINE_FONT = {
  commit: '2e4ba92cc43589fdb850abbe4491e5673c7557e1',
  blobSha: '41fafd653053161890c56c27125b9188ea8a2530',
  pathInRepo: 'apps/docs/public/fonts/maple-mono-cn-regular.woff2',
  sha256: '1c268d91c659776eb16cf2530c63f0f3feb1ea6d597a603041c2722fb01cfbd1',
  bytes: 1772496,
}

export function loadBaselineFontBuffer({ sourcePath, root = ROOT } = {}) {
  let buf
  if (sourcePath) {
    buf = readFileSync(resolve(sourcePath))
  } else {
    try {
      buf = execFileSync('git', ['cat-file', 'blob', BASELINE_FONT.blobSha], {
        cwd: root,
        encoding: 'buffer',
        maxBuffer: 20 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch {
      console.log(`[font-subset] 本地对象库无基线 blob ${BASELINE_FONT.blobSha}（浅克隆？），拉取历史提交 ${BASELINE_FONT.commit}...`)
      execFileSync('git', ['fetch', '--depth=1', 'origin', BASELINE_FONT.commit], { cwd: root, stdio: 'inherit' })
      buf = execFileSync('git', ['show', `${BASELINE_FONT.commit}:${BASELINE_FONT.pathInRepo}`], {
        cwd: root,
        encoding: 'buffer',
        maxBuffer: 20 * 1024 * 1024,
      })
    }
  }
  const digest = createHash('sha256').update(buf).digest('hex')
  if (digest !== BASELINE_FONT.sha256 || buf.length !== BASELINE_FONT.bytes) {
    throw new Error(
      `上游基线字体校验失败：SHA-256=${digest}（期望 ${BASELINE_FONT.sha256}），字节数=${buf.length}（期望 ${BASELINE_FONT.bytes}）。已中止，防止裁剪到错误基线。`,
    )
  }
  return buf
}

export async function buildFontSubset({
  outDir = join(ROOT, 'apps/docs/out'),
  cssPath = join(ROOT, 'apps/docs/app/globals.css'),
  fontPath = join(ROOT, 'apps/docs/public/fonts/maple-mono-cn-regular.woff2'),
  sourcePath,
} = {}) {
  const { files, text } = collectSiteTextFromOut(outDir)
  if (!existsSync(outDir) || files.filter((f) => /\.html$/i.test(f)).length === 0) {
    throw new Error(`构建产物目录 ${outDir} 不存在或没有 .html，请先运行 pnpm -C apps/docs exec next build 生成 out`)
  }

  const sourceBuf = loadBaselineFontBuffer({ sourcePath })
  const orig = fontkit.create(sourceBuf)
  const origCps = new Set(orig.characterSet)
  const plan = buildSubsetCharacterSet({ origCodepoints: origCps, siteText: text })

  if (plan.missingUpstreamCjk.length > 0) {
    const detail = plan.missingUpstreamCjk.map((cp) => `${String.fromCodePoint(cp)} (${formatCodepoint(cp)})`).join('、')
    throw new Error(
      `以下汉字不在上游 Maple Mono CN 完整字体（${origCps.size} 码点）中，重裁无法凭空造字：${detail}\n` +
        '请修改文案避开上游未收录的生僻字（unicode-range 未声明的字符浏览器会直接用系统字体渲染），或升级上游字体基线并同步 BASELINE_FONT。',
    )
  }

  const subsetBuf = Buffer.from(await subsetFont(sourceBuf, plan.chars, { targetFormat: 'woff2' }))
  const subsetFontObj = fontkit.create(subsetBuf)
  const cps = [...subsetFontObj.characterSet].sort((a, b) => a - b)
  const cpsSet = new Set(cps)
  const stillMissing = plan.cjkUsed.filter((cp) => !cpsSet.has(cp))
  if (stillMissing.length > 0) {
    throw new Error(`子集裁剪后仍丢字：${stillMissing.map((cp) => formatCodepoint(cp)).join(', ')}`)
  }
  const asciiExpected = []
  for (let c = 0x30; c <= 0x39; c++) asciiExpected.push(c)
  for (let c = 0x41; c <= 0x5a; c++) asciiExpected.push(c)
  for (let c = 0x61; c <= 0x7a; c++) asciiExpected.push(c)
  const missingAscii = asciiExpected.filter((cp) => !cpsSet.has(cp))
  if (missingAscii.length > 0) {
    throw new Error(`子集裁剪后丢失基本拉丁字母/数字：${missingAscii.map((cp) => formatCodepoint(cp)).join(', ')}`)
  }

  const intervals = codepointsToIntervals(cps)
  const declaration = formatUnicodeRangeDeclaration(intervals, 7)
  let nextCss = replaceUnicodeRangeDeclaration(readFileSync(cssPath, 'utf8'), declaration)
  nextCss = replaceFontSubsetComment(nextCss, {
    subsetCodepointCount: cps.length,
    byteLength: subsetBuf.length,
    upstreamCodepointCount: origCps.size,
    upstreamBytes: sourceBuf.length,
  })

  // 原子写（临时文件 + rename），避免中途异常留下半截字体或半截 CSS
  const fontTmp = `${fontPath}.tmp-${process.pid}`
  const cssTmp = `${cssPath}.tmp-${process.pid}`
  writeFileSync(fontTmp, subsetBuf)
  writeFileSync(cssTmp, nextCss, 'utf8')
  renameSync(fontTmp, fontPath)
  renameSync(cssTmp, cssPath)

  // 写完立即在同一进程内复核（同时确认 out 里是否有刚更新的 CSS 引用不影响源 css 校验）
  const verification = verifyFontSubset({ outDir, cssPath, fontPath })
  if (!verification.ok) {
    throw new Error(`重裁后自检未通过：\n${verification.errors.map((e) => `  - ${e}`).join('\n')}`)
  }

  return {
    beforeBytes: sourceBuf.length,
    afterBytes: subsetBuf.length,
    glyphCount: subsetFontObj.numGlyphs,
    codepointCount: cps.length,
    intervalCount: intervals.length,
    usedCjkCount: plan.cjkUsed.length,
    outTextFiles: files.length,
    verificationSummary: verification.summary,
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isMain) {
  const argv = process.argv.slice(2)
  const opts = {}
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--source') opts.sourcePath = argv[++i]
    else if (argv[i] === '--out') opts.outDir = resolve(argv[++i])
    else if (argv[i] === '--css') opts.cssPath = resolve(argv[++i])
    else if (argv[i] === '--font') opts.fontPath = resolve(argv[++i])
    else {
      console.error(`未知参数: ${argv[i]}`)
      process.exit(2)
    }
  }
  try {
    const result = await buildFontSubset(opts)
    console.log(
      `[font-subset] 重裁完成：${result.beforeBytes.toLocaleString('en-US')} → ${result.afterBytes.toLocaleString('en-US')} 字节，` +
        `${result.codepointCount} 码点 / ${result.intervalCount} 个 unicode-range 区间 / 站点汉字 ${result.usedCjkCount} 个全部覆盖。`,
    )
    console.log('[font-subset] 注意：若 out 内已内联了旧 CSS hash，请再跑一次 pnpm -C apps/docs build 让产物与 public 字体同步。')
  } catch (error) {
    console.error(`[font-subset] 重裁失败：${error.message}`)
    process.exit(1)
  }
}
