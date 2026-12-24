import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  BLADE_COUNT_DEFAULT,
  CELL_SIZE_DEFAULT,
  MAX_ANIMATION_DURATION,
  MAX_BLADE_COUNT,
  MAX_CELL_SIZE,
  MAX_SLAT_WIDTH,
  MAX_WAVE_WIDTH,
  MIN_BLADE_COUNT,
  MIN_CELL_SIZE,
  MIN_SLAT_WIDTH,
  MIN_WAVE_WIDTH,
  REVEAL_VAR,
  SLAT_WIDTH_DEFAULT,
  SWEEP_VAR,
  THEME_ANIMATION_DEFAULTS,
  THEME_ANIMATION_STYLE_ID,
  THEME_STORAGE_KEY,
  WAVE_WIDTH_DEFAULT,
  ThemeAnimationDirection,
  ThemeAnimationType,
  resolveAnimationOptions,
} from './types'

beforeEach(() => {
  vi.stubGlobal('CSS', {
    supports: (_property: string, value: string) => !/[{};]/.test(value),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ThemeAnimationType', () => {
  it('提供且仅提供 15 种动画类型（2 基础 + 6 形状 + 条带格子涟漪双门 + 角度族；四向擦除已并入 direction，REVERT 已并入 reverse）', () => {
    expect(ThemeAnimationType).toEqual({
      CIRCLE: 'circle',
      CIRCLE_BLUR: 'circle-blur',
      SQUARE: 'square',
      DIAMOND: 'diamond',
      RECTANGLE: 'rectangle',
      HEXAGON: 'hexagon',
      TRIANGLE: 'triangle',
      STAR: 'star',
      BLINDS: 'blinds',
      SCAN: 'scan',
      QR_GRID: 'qr-grid',
      RIPPLE: 'ripple',
      CLOCK_SWEEP: 'clock-sweep',
      FAN: 'fan',
      CURTAIN: 'curtain',
    })
    expect(new Set(Object.values(ThemeAnimationType)).size).toBe(15)
  })
})

describe('SWEEP_VAR', () => {
  it('角度族与 px 族是两个不同的注册属性名（@property 的 syntax 一经注册不可改）', () => {
    expect(SWEEP_VAR).toBe('--theme-switch-sweep')
    expect(SWEEP_VAR).not.toBe(REVEAL_VAR)
  })
})

describe('ThemeAnimationDirection', () => {
  it('方向值域为字面量（四向擦除类型已移除，direction 是唯一入口）', () => {
    expect(ThemeAnimationDirection).toEqual({ LTR: 'ltr', RTL: 'rtl', TTB: 'ttb', BTT: 'btt' })
  })
})

describe('resolveAnimationOptions', () => {
  it('animationType 只接受注册类型，非法字符串静默回落 circle', () => {
    expect(resolveAnimationOptions({ animationType: ThemeAnimationType.CURTAIN }).animationType).toBe('curtain')
    expect(resolveAnimationOptions({ animationType: 'x}body{display:none' as ThemeAnimationType }).animationType).toBe('circle')
    expect(resolveAnimationOptions({ animationType: 1 as unknown as ThemeAnimationType }).animationType).toBe('circle')
  })

  it('easing 经 CSS.supports 校验，非法字符串静默回落 ease-in-out', () => {
    expect(resolveAnimationOptions({ easing: 'linear(0, 0.25, 1)' }).easing).toBe('linear(0, 0.25, 1)')
    expect(resolveAnimationOptions({ easing: 'x}body{display:none' }).easing).toBe('ease-in-out')
  })

  it('SSR / Node 无 CSS.supports 时 easing 保守回落默认', () => {
    vi.stubGlobal('CSS', undefined)
    expect(resolveAnimationOptions({ easing: 'linear' }).easing).toBe('ease-in-out')
  })

  it('reverse 只认 true / false / "auto" 三个字面量，其余静默回落 false', () => {
    expect(resolveAnimationOptions({ reverse: true }).reverse).toBe(true)
    expect(resolveAnimationOptions({ reverse: false }).reverse).toBe(false)
    expect(resolveAnimationOptions({ reverse: 'auto' }).reverse).toBe('auto')
    expect(resolveAnimationOptions({}).reverse).toBe(false)
    // 大小写与近义值不能被当成 true——否则 'AUTO' 会静默变成"总是反向"
    expect(resolveAnimationOptions({ reverse: 'AUTO' as 'auto' }).reverse).toBe(false)
    expect(resolveAnimationOptions({ reverse: 'yes' as 'auto' }).reverse).toBe(false)
    expect(resolveAnimationOptions({ reverse: 1 as unknown as true }).reverse).toBe(false)
    expect(resolveAnimationOptions({ reverse: null as unknown as true }).reverse).toBe(false)
    expect(resolveAnimationOptions({ reverse: undefined }).reverse).toBe(false)
  })

  it('缺省时全部回落到默认值', () => {
    expect(resolveAnimationOptions()).toEqual({
      animationType: 'circle',
      darkClassName: 'dark',
      duration: 750,
      easing: 'ease-in-out',
      blurAmount: 2,
      direction: 'ltr',
      slatWidth: 72,
      cellSize: 64,
      cellShape: 'square',
      waveWidth: 18,
      bladeCount: 8,
      reverse: false,
    })
    expect(resolveAnimationOptions()).toEqual(THEME_ANIMATION_DEFAULTS)
  })

  it('逐项覆盖，undefined 视为未提供', () => {
    expect(
      resolveAnimationOptions({
        animationType: ThemeAnimationType.BLINDS,
        duration: 600,
        easing: 'linear(0, 0.25, 1)',
        darkClassName: undefined,
        blurAmount: 3,
        direction: ThemeAnimationDirection.BTT,
        slatWidth: 100,
        cellSize: 96,
        cellShape: 'dot',
        waveWidth: 40,
        bladeCount: 12,
        reverse: 'auto',
      }),
    ).toEqual({
      animationType: 'blinds',
      darkClassName: 'dark',
      duration: 600,
      easing: 'linear(0, 0.25, 1)',
      blurAmount: 3,
      direction: 'btt',
      slatWidth: 100,
      cellSize: 96,
      cellShape: 'dot',
      waveWidth: 40,
      bladeCount: 12,
      reverse: 'auto',
    })
  })

  it('duration 非法值（负数 / NaN / 无穷）回落默认 750，0 有效', () => {
    for (const duration of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(resolveAnimationOptions({ duration }).duration).toBe(750)
    }
    expect(resolveAnimationOptions({ duration: 0 }).duration).toBe(0)
  })

  it('duration 超过 MAX_ANIMATION_DURATION 截断到上限（避免 setTimeout 32 位溢出，审计 P1-04-3）', () => {
    expect(MAX_ANIMATION_DURATION).toBe(60_000)
    expect(resolveAnimationOptions({ duration: 2_147_483_648 }).duration).toBe(MAX_ANIMATION_DURATION)
    expect(resolveAnimationOptions({ duration: 60_000 }).duration).toBe(MAX_ANIMATION_DURATION)
    // 上限内原样保留
    expect(resolveAnimationOptions({ duration: 1_200 }).duration).toBe(1_200)
  })

  it('darkClassName 必须是单个 class token，含空白 / 空串回落 dark（审计 P1-04-2）', () => {
    for (const darkClassName of ['', ' ', 'theme dark', ' dark', 'dark\tx']) {
      expect(resolveAnimationOptions({ darkClassName }).darkClassName).toBe('dark')
    }
    expect(resolveAnimationOptions({ darkClassName: 'theme-dark' }).darkClassName).toBe('theme-dark')
  })

  it('blurAmount 非法值（0 / 负数 / NaN / 无穷）回落默认 2', () => {
    for (const blurAmount of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(resolveAnimationOptions({ blurAmount }).blurAmount).toBe(2)
    }
  })

  it('direction 非法值静默回落默认 ltr（JS 侧无类型约束）', () => {
    for (const direction of ['up', '', 'diagonal', 123, null] as unknown as ThemeAnimationDirection[]) {
      expect(resolveAnimationOptions({ direction }).direction).toBe('ltr')
    }
  })

  it('slatWidth 越界 / NaN / 无穷回落默认，区间边界值有效', () => {
    for (const slatWidth of [0, 15, 201, -72, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(resolveAnimationOptions({ slatWidth }).slatWidth).toBe(SLAT_WIDTH_DEFAULT)
    }
    expect(resolveAnimationOptions({ slatWidth: MIN_SLAT_WIDTH }).slatWidth).toBe(MIN_SLAT_WIDTH)
    expect(resolveAnimationOptions({ slatWidth: MAX_SLAT_WIDTH }).slatWidth).toBe(MAX_SLAT_WIDTH)
  })

  it('cellSize 越界 / NaN / 无穷回落默认，区间边界值有效', () => {
    for (const cellSize of [0, 15, 201, -64, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(resolveAnimationOptions({ cellSize }).cellSize).toBe(CELL_SIZE_DEFAULT)
    }
    expect(resolveAnimationOptions({ cellSize: MIN_CELL_SIZE }).cellSize).toBe(MIN_CELL_SIZE)
    expect(resolveAnimationOptions({ cellSize: MAX_CELL_SIZE }).cellSize).toBe(MAX_CELL_SIZE)
  })

  it('cellShape 只认 "square" / "dot" 两个字面量，非法值静默回落 "square"', () => {
    expect(resolveAnimationOptions({ cellShape: 'dot' }).cellShape).toBe('dot')
    expect(resolveAnimationOptions({ cellShape: 'square' }).cellShape).toBe('square')
    expect(resolveAnimationOptions({}).cellShape).toBe('square')
    // 近义串不能被猜——'round' / 'DOT' 一律回落
    expect(resolveAnimationOptions({ cellShape: 'round' as 'dot' }).cellShape).toBe('square')
    expect(resolveAnimationOptions({ cellShape: 'DOT' as 'dot' }).cellShape).toBe('square')
    expect(resolveAnimationOptions({ cellShape: 1 as unknown as 'dot' }).cellShape).toBe('square')
    expect(resolveAnimationOptions({ cellShape: undefined }).cellShape).toBe('square')
  })

  it('waveWidth 越界 / NaN / 无穷回落默认，区间边界值有效', () => {
    for (const waveWidth of [0, 7, 61, -18, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(resolveAnimationOptions({ waveWidth }).waveWidth).toBe(WAVE_WIDTH_DEFAULT)
    }
    expect(resolveAnimationOptions({ waveWidth: MIN_WAVE_WIDTH }).waveWidth).toBe(MIN_WAVE_WIDTH)
    expect(resolveAnimationOptions({ waveWidth: MAX_WAVE_WIDTH }).waveWidth).toBe(MAX_WAVE_WIDTH)
  })

  it('bladeCount 越界 / 非整数 / NaN / 无穷回落默认 8，区间边界值有效', () => {
    // 非整数会让 360 / bladeCount 不整除，末帧扇叶接缝永不闭合，故一并拒绝
    for (const bladeCount of [0, 3, 17, 7.5, -8, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(resolveAnimationOptions({ bladeCount }).bladeCount).toBe(BLADE_COUNT_DEFAULT)
    }
    expect(resolveAnimationOptions({ bladeCount: MIN_BLADE_COUNT }).bladeCount).toBe(MIN_BLADE_COUNT)
    expect(resolveAnimationOptions({ bladeCount: MAX_BLADE_COUNT }).bladeCount).toBe(MAX_BLADE_COUNT)
  })

  it('忽略受控模式字段，只返回十二个动画参数', () => {
    const resolved = resolveAnimationOptions({ isDark: true, onChange: () => {} })
    expect(Object.keys(resolved).sort()).toEqual([
      'animationType',
      'bladeCount',
      'blurAmount',
      'cellShape',
      'cellSize',
      'darkClassName',
      'direction',
      'duration',
      'easing',
      'reverse',
      'slatWidth',
      'waveWidth',
    ])
  })
})

describe('常量', () => {
  it('localStorage key 与 style id 与需求一致', () => {
    expect(THEME_STORAGE_KEY).toBe('theme-switch-animation')
    expect(THEME_ANIMATION_STYLE_ID).toBe('theme-switch-animation')
  })
})
