/**
 * 逐帧亮度判据（`verify-engine.mjs` 的取样统计）。抽成独立模块是为了能用纯数据回归，
 * 不必启动浏览器——审计 P1-03 要求证据脚本的判据本身也有单测，判据写错时不能也绿。
 */

/**
 * 每 7 个像素取一个样本求均值。7 是质数，与常见网格周期（8 / 16 / 32）错开，
 * 避免整行整列欠采样把周期性条纹平均掉。
 */
export function meanLum(frame) {
  let s = 0
  for (let i = 0; i < frame.lum.length; i += 7) s += frame.lum[i]
  return s / Math.ceil(frame.lum.length / 7)
}

/** 按 step 量化后数不同档位。`step = 1` 即“整数亮度有几档”，用来区分逐帧推进与离散翻转。 */
export function distinctCount(arr, step) {
  return new Set(arr.map((v) => Math.round(v / step))).size
}

/**
 * 返回相邻样本里“逆向超出 tol”的次数，0 即单调。返回次数而不是布尔，
 * 是为了把违规步数与容差一起写进报告，便于判断是噪声还是真反转。
 */
export function monotonic(arr, dir, tol) {
  let bad = 0
  for (let i = 1; i < arr.length; i++) {
    if (dir === 'up' && arr[i] < arr[i - 1] - tol) bad++
    if (dir === 'down' && arr[i] > arr[i - 1] + tol) bad++
  }
  return bad
}