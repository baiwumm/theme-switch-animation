/**
 * 证据脚本的判定层：只吃观测数据、不碰浏览器。
 *
 * 真实取值由 `verify-blur-coverage.mjs` 采集，单测（本目录 `*.test.mjs`）用构造数据回归。
 * 拆出来的理由：判据里“=== 1 而不是 >= 0.99”这类分寸最容易在重构中被顺手放宽，
 * 而它正是 P0-01 的验收标准——判据自己写错时，浏览器证据不能也绿。
 */

/**
 * CIRCLE_BLUR 末帧覆盖（审计 P0-01）。
 *
 * 要求同时成立：
 * - 转场真的动画了（`animated` 为 true 且捕获到 mask 动画）；
 * - t=1 末帧与转场结算后都必须整屏 `minAlpha === 1`（像素精确等于纯新色），
 *   四角只差一点点也算残留——“边缘略重”不是标准；
 * - 转场 `outcome === 'ok'`，且全程无 pageerror。
 */
export function judgeBlurCoverage({ animated, startStats, endStats, settledStats, outcome, pageErrors = [] }) {
  const reasons = []
  if (!animated) reasons.push('转场未动画（animated=false）')
  if (startStats && startStats.minAlpha !== 0) reasons.push(`首帧整屏 minAlpha=${startStats.minAlpha}，应为 0`)
  if (!endStats) reasons.push('t=1 末帧截图缺失（未捕获到 mask 动画）')
  else if (endStats.minAlpha !== 1) reasons.push(`t=1 整屏 minAlpha=${endStats.minAlpha}，应为 1`)
  if (outcome !== 'ok') reasons.push(`转场结果 ${outcome}，应为 ok`)
  if (pageErrors.length) reasons.push(`pageerror ${pageErrors.length} 条`)
  if (!settledStats) reasons.push('结算后截图缺失')
  else if (settledStats.minAlpha !== 1) reasons.push(`结算后整屏 minAlpha=${settledStats.minAlpha}，应为 1`)
  return { pass: reasons.length === 0, reasons }
}

/** reverse 取证把首帧旧层全可见也列为硬门禁；漏传证据必须报错，不能静默跳过。 */
export function judgeReverseTerminalCoverage(input) {
  if (!input?.startStats) throw new TypeError('reverse 取证必须提供首帧统计')
  return judgeBlurCoverage(input)
}
