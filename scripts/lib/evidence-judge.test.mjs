import { describe, expect, it } from 'vitest'

import { judgeBlurCoverage, judgeReverseTerminalCoverage } from './evidence-judge.mjs'

// P1-03 把“末帧是否真的全实心”的判定从浏览器脚本里拆出来，就是为了让这些分寸有单测：
// 判据一旦被改宽松（例如把 === 1 换成 >= 0.99），真实的像素证据也会跟着假绿。
const opaque = { minAlpha: 1, meanAlpha: 1 }
const judge = (over = {}) =>
  judgeBlurCoverage({
    animated: true,
    endStats: opaque,
    settledStats: opaque,
    outcome: 'ok',
    pageErrors: [],
    ...over,
  })

describe('judgeBlurCoverage（CIRCLE_BLUR 末帧覆盖判据）', () => {
  it('t=1 与结算后都整屏 minAlpha === 1 → 通过', () => {
    const v = judge()
    expect(v.pass).toBe(true)
    expect(v.reasons).toEqual([])
  })

  it('末帧存在任何残留（minAlpha 0.9999 也算）→ 失败', () => {
    const v = judge({ endStats: { minAlpha: 0.9999, meanAlpha: 1 } })
    expect(v.pass).toBe(false)
    expect(v.reasons.join('；')).toContain('t=1 整屏 minAlpha')
  })

  it('t=1 截图缺失 / 转场未动画 / outcome 非 ok / pageerror 任一出现 → 失败', () => {
    for (const over of [
      { endStats: null },
      { animated: false },
      { outcome: 'skipped' },
      { pageErrors: ['boom'] },
    ]) {
      expect(judge(over).pass).toBe(false)
    }
  })

  it('结算后仍透明（动画结束旧层没被替换掉）→ 失败', () => {
    const v = judge({ settledStats: { minAlpha: 0.5, meanAlpha: 0.5 } })
    expect(v.pass).toBe(false)
    expect(v.reasons.join('；')).toContain('结算后整屏 minAlpha')
  })

  it('提供首帧证据时，旧层必须整屏可见（minAlpha === 0）', () => {
    expect(judge({ startStats: { minAlpha: 0, meanAlpha: 0 } }).pass).toBe(true)
    const v = judge({ startStats: { minAlpha: 1, meanAlpha: 1 } })
    expect(v.pass).toBe(false)
    expect(v.reasons.join('；')).toContain('首帧整屏 minAlpha')
  })

  it('reverse 专用判定强制要求首帧证据，不能静默跳过', () => {
    const input = {
      animated: true,
      startStats: { minAlpha: 0, meanAlpha: 0 },
      endStats: { minAlpha: 1, meanAlpha: 1 },
      settledStats: { minAlpha: 1, meanAlpha: 1 },
      outcome: 'ok',
    }
    expect(judgeReverseTerminalCoverage(input).pass).toBe(true)
    expect(() => judgeReverseTerminalCoverage({ ...input, startStats: undefined })).toThrow('reverse 取证必须提供首帧统计')
  })
})
