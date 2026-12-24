import { describe, expect, it } from 'vitest'

import { distinctCount, meanLum, monotonic } from './frame-metrics.mjs'

// 这三个函数原先内联在 `scripts/verify-engine.mjs`，P1-03 抽到 lib/ 后必须有单测兜住口径，
// 否则回归只会在"引擎矩阵全量跑"时才暴露（十几分钟一次，本地很少跑）。
describe('frame-metrics（verify-engine 判定口径的单一来源）', () => {
  it('meanLum 按 7 像素步长取样（与抽取前完全一致）', () => {
    const lum = new Array(14).fill(0)
    lum[0] = 70
    lum[7] = 70
    expect(meanLum({ lum })).toBe(70)
    // 只采样下标 0 与 7：其它位置的亮度不参与计算
    lum[1] = 255
    expect(meanLum({ lum })).toBe(70)
  })

  it('distinctCount 按 step 四舍五入分桶', () => {
    expect(distinctCount([0, 0.4, 0.6, 10], 1)).toBe(3)
    expect(distinctCount([0, 1, 2], 2)).toBe(2)
  })

  it('monotonic 只统计超出 tol 的逆向步，容差内抖动不计', () => {
    expect(monotonic([0, 10, 20, 30], 'up', 0)).toBe(0)
    expect(monotonic([0, 10, 9.5, 20], 'up', 1)).toBe(0)
    expect(monotonic([0, 10, 5, 20], 'up', 1)).toBe(1)
    expect(monotonic([30, 20, 10, 0], 'down', 0)).toBe(0)
    expect(monotonic([30, 20, 25, 0], 'down', 1)).toBe(1)
  })
})