import { describe, expect, it } from 'vitest'

import { analyzeTerminalFrame, buildReverseTerminalCases, REVERSE_TERMINAL_TYPES } from './reverse-terminal-scenario.mjs'

const image = (width, height, bpp, pixel) => {
  const rgb = new Uint8Array(width * height * bpp)
  for (let i = 0; i < width * height; i++) {
    rgb[i * bpp] = pixel
    rgb[i * bpp + 1] = pixel
    rgb[i * bpp + 2] = pixel
    if (bpp === 4) rgb[i * bpp + 3] = 255
  }
  return { width, height, bpp, rgb }
}

describe('reverse 终帧取证场景', () => {
  it('覆盖 11 类 reverse 与对应正向，并补 CIRCLE / DIAMOND 的视口和触发点极值', () => {
    const cases = buildReverseTerminalCases()
    expect(REVERSE_TERMINAL_TYPES).toHaveLength(11)
    expect(cases).toHaveLength(26)
    expect(new Set(cases.map((c) => c.name)).size).toBe(cases.length)
    for (const type of REVERSE_TERMINAL_TYPES) {
      expect(cases.some((c) => c.animationType === type.value && c.reverse)).toBe(true)
      expect(cases.some((c) => c.animationType === type.value && !c.reverse)).toBe(true)
    }
  })

  it('旧白新黑：纯新色 minAlpha=1，任一旧色像素都会严格扣分', () => {
    expect(analyzeTerminalFrame(image(2, 2, 3, 0), false).minAlpha).toBe(1)
    const img = image(2, 2, 3, 0)
    img.rgb[(1 * 2 + 1) * 3] = 255
    img.rgb[(1 * 2 + 1) * 3 + 1] = 255
    img.rgb[(1 * 2 + 1) * 3 + 2] = 255
    const stats = analyzeTerminalFrame(img, false)
    expect(stats.minAlpha).toBe(0)
    expect(stats.maxOldResidual).toBe(255)
    expect(stats.worstPixel).toEqual({ x: 1, y: 1 })
  })

  it('旧黑新白：纯新色 minAlpha=1，方向反转不改变严格判据', () => {
    expect(analyzeTerminalFrame(image(2, 2, 4, 255), true).minAlpha).toBe(1)
    const img = image(2, 2, 4, 255)
    img.rgb[0] = 0
    img.rgb[1] = 0
    img.rgb[2] = 0
    const stats = analyzeTerminalFrame(img, true)
    expect(stats.minAlpha).toBe(0)
    expect(stats.worstPixel).toEqual({ x: 0, y: 0 })
    expect(stats.cornersOldResidual.topLeft).toBe(255)
  })

  it('非灰度异常像素也必须失败，不能只检查红色通道', () => {
    const oldWhiteNewBlack = image(1, 1, 3, 0)
    oldWhiteNewBlack.rgb.set([0, 255, 255])
    expect(analyzeTerminalFrame(oldWhiteNewBlack, false)).toMatchObject({
      minAlpha: 0,
      maxOldResidual: 255,
    })

    const oldBlackNewWhite = image(1, 1, 3, 255)
    oldBlackNewWhite.rgb.set([255, 0, 0])
    expect(analyzeTerminalFrame(oldBlackNewWhite, true)).toMatchObject({
      minAlpha: 0,
      maxOldResidual: 255,
    })
  })

  it('图像缓冲不完整时拒绝伪造通过', () => {
    expect(() => analyzeTerminalFrame({ width: 2, height: 2, bpp: 3, rgb: new Uint8Array(3) }, false)).toThrow()
    expect(() => analyzeTerminalFrame({ width: 2, height: 2, rgb: new Uint8Array(12) }, false)).toThrow()
    expect(() => analyzeTerminalFrame({ width: 2, height: 2, bpp: 2, rgb: new Uint8Array(8) }, false)).toThrow()
    expect(() => analyzeTerminalFrame({ width: 2, height: 2, bpp: 3, rgb: new Array(12) }, false)).toThrow()
    expect(() => analyzeTerminalFrame({ width: 2, height: 2, bpp: 3, rgb: new Uint8Array(13) }, false)).toThrow()
  })
})
